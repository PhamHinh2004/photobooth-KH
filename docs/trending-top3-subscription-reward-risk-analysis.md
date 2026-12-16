# Phân tích Rủi ro & Điểm chặn Kỹ thuật: Tính năng Tặng gói `PLUS_7D` cho Bài viết Top 3 Thịnh hành

> **Tài liệu đối chiếu:** [`trending-top3-subscription-reward-spec.md`](trending-top3-subscription-reward-spec.md) vs. mã nguồn hiện hành tại Backend (`Back-end/photobooth-backend`) và Frontend (`Front-end/photobooth-frontend`).  
> **Trạng thái khuyến nghị:** **Chưa nên triển khai code** cho tới khi Product & Engineering chốt các quyết định ở Mục 4.

---

## 1. Tóm tắt điều hành (Executive Summary)

Ý tưởng tặng gói thành viên `PLUS_7D` cho chủ bài viết lần đầu đạt Top 1–3 bảng **Đang thịnh hành** là hợp lý về mặt tăng trưởng nội dung, nhưng nếu triển khai dựa trên nền tảng codebase và bản đặc tả hiện tại sẽ phát sinh **rủi ro nghiêm trọng về bảo mật (trục lợi gói miễn phí), thất thoát doanh thu nâng cấp gói (Proration), sai lệch dữ liệu xếp hạng và xung đột ràng buộc Database**.

Hiện trạng hệ thống đang tồn tại sự chênh lệch lớn giữa 2 phần:
1. **Hệ thống Subscription (mua trả phí):** Đã được bảo vệ chặt chẽ bằng Redis Lock, DB Transaction (`pessimistic_write`), partial unique index (1 gói `active`/tài khoản) và cron hết hạn.
2. **Hệ thống Trending (`posts`):** Chưa có lớp chống spam/gian lận tương tác tương xứng, vẫn còn endpoint test mở công khai cho user thường, và cơ chế xếp hạng/phát sự kiện thực tế khác với tài liệu đặc tả cũ.

---

## 2. Ma trận Tổng hợp Rủi ro

| Mã | Nhóm | Mức độ | Tóm tắt rủi ro | Bên cần xử lý |
|---|---|---|---|---|
| **R-01** | Bảo mật / Gian lận | 🔴 **CRITICAL** | Endpoint `simulate-trending` mở cho mọi user đăng nhập, tự đẩy bài lên Top 1–3 lấy `PLUS_7D` miễn phí | Backend |
| **R-02** | Bảo mật / Gian lận | 🟠 **HIGH** | Spam view (`GET /posts/:id`), spam `apply-frame` (`+5` điểm/request không cần chụp thật) và `GET /posts/sync-ranks` không có auth guard | Backend |
| **R-03** | Nghiệp vụ / Chất lượng | 🟠 **HIGH** | Bảng xếp hạng không có ngưỡng điểm tối thiểu (`score > 0` là vào Top), 1 lượt xem (`0.1` điểm) vẫn có thể ăn Top 3 khi ít bài | Product + Backend |
| **R-04** | Kiến trúc / Dữ liệu | 🟠 **HIGH** | Spec tham chiếu sai tên cột (`trend_rank`) và thuật toán cũ (cửa sổ 7 ngày) so với code đang chạy (`trending_rank`, lifetime + decay) | Product + Backend |
| **R-05** | Logic kích hoạt thưởng | 🟠 **HIGH** | Bắt sự kiện `post.trending` sẽ bỏ sót bài leo từ Top 4–10 lên Top 1–3 (`post.rank_increased`) và bài được đôn hạng do ẩn/gỡ bài khác | Backend |
| **R-06** | Tài chính / Billing | 🟠 **HIGH** | Gói thưởng `PLUS_7D` (giá gốc 19.000đ) nếu đi qua luồng Proration hiện tại sẽ bị quy thành **tiền khấu trừ thật** khi user nâng cấp lên Pro | Product + Backend |
| **R-07** | Database / Vòng đời | 🟠 **HIGH** | Unique index `uq_account_single_active_sub` xung đột với đề xuất "cộng nối Plus sau khi hết gói Pro" vì chưa có trạng thái `QUEUED` & scheduler chuyển tiếp | Product + Backend |
| **R-08** | Vòng đời / Thống kê | 🟡 **MEDIUM** | Cộng thưởng vào gói Plus trả phí dễ làm reset nhầm cờ hủy gia hạn (`cancel_at_period_end`), và Admin Analytics gộp chung thưởng miễn phí với gói trả tiền | Backend |
| **R-09** | UX / Truyền thông | 🟡 **MEDIUM** | UI `PostAnalyticsPage` hiện đang thông báo cứng **"Ghim vinh danh 7 ngày"** cho cả Top 10, dễ gây hiểu nhầm cho nhóm Top 4–10 | Product + Frontend |
| **R-10** | Realtime / Cache | 🟡 **MEDIUM** | FE thiếu enum `SUBSCRIPTION_*` trong `NotificationType`, thiếu bản dịch EN, và cache gói `localStorage` 5 phút không tự làm mới khi nhận thưởng nền | Frontend |
| **R-11** | Design System | 🟡 **MEDIUM** | Màu Top 1/Top 3 (`amber`/`orange`) trùng màu gói **Pro VIP**, dễ gây nhầm với gói **Plus** (`fuchsia`/`purple`); nhiều badge đang hardcode hex | Frontend / Design |
| **R-12** | Vận hành / Tài liệu | 🟢 **LOW** | Chưa có kế hoạch SQL migration khi `DB_SYNCHRONIZE=false`; tồn tại 2 bản spec trùng nhau tại root & `docs/` với link gãy ở root | Backend / DevOps |

---

## 3. Chi tiết các Rủi ro & Bằng chứng từ Codebase

### Nhóm 1: Bảo mật & Nguy cơ trục lợi gói thưởng (`Abuse & Anti-Fraud`)

#### R-01 [CRITICAL] — Lỗ hổng tự kích hoạt Trending qua API test (`simulate-trending`)
- **Hiện trạng:** Endpoint `POST /posts/:id/simulate-trending` (`Back-end/photobooth-backend/src/modules/posts/posts.controller.ts:234-242`) chỉ gắn `JwtAuthGuard`, không giới hạn quyền Admin hay môi trường phát triển.
- **Tác động:** Bất kỳ tài khoản khách hàng nào cũng có thể đăng 1 bài viết rồi gọi API `simulateTrending` (`posts.service.ts:1111-1141`) để hệ thống tự set `likes_count >= 128`, `comments_count >= 34`, `saves_count >= 45`, `shares_count >= 28`, `use_frame_count >= 62`, `views_count >= 350`, chạy lại `recalculateAllRanks()` và phát event `post.trending` — **tự đưa bài lên Top 1–3 và nhận gói `PLUS_7D` miễn phí không giới hạn**.
- **Khuyến nghị:** Khóa hoặc gỡ `simulate-trending` khỏi production; chỉ cho phép Role `ADMIN` trên môi trường test/staging và tuyệt đối không cho phép kết quả từ hàm giả lập kích hoạt cấp entitlement thưởng.

#### R-02 [HIGH] — Dễ dàng spam điểm tương tác & ép tính lại hạng công khai
- **Hiện trạng:**
  - `GET /posts/:id` (`posts.service.ts:648-674`): Tăng `views_count` vô điều kiện mỗi lần gọi API (không cần đăng nhập, không khử trùng lặp theo tài khoản/phiên) và kích hoạt `updatePostTrendingScore()`.
  - `POST /posts/:id/apply-frame` (`posts.controller.ts:298-304`, `posts.service.ts:854-872`): Chỉ chặn chủ bài viết tự gọi, chưa kiểm tra xem người gọi có thực sự tạo lượt chụp/ảnh mới từ frame đó hay chưa. Một tài khoản phụ có thể gọi lặp endpoint này để cộng `+5.0` điểm mỗi request.
  - `GET /posts/sync-ranks` (`posts.controller.ts:46-50`): Không có guard xác thực, cho phép người ngoài kích hoạt `recalculateAllRanks()` quét toàn bảng `posts`.
- **Tác động:** Kẻ xấu có thể dùng 1 tài khoản phụ spam `apply-frame` hoặc F5 view để đẩy bài chính vào Top 3 nhận `PLUS_7D` với chi phí bằng 0, đồng thời có nguy cơ gây tải nặng lên DB nếu spam `sync-ranks`.
- **Khuyến nghị:** Bảo vệ `sync-ranks` bằng Admin guard; áp dụng rate-limit + dedupe cho view/`apply-frame` (hoặc chỉ tính `use_frame_count` khi backend xác nhận tạo session/photo mới dùng frame nguồn, đúng tinh thần `docs/trending-review-posts-spec.md`).

#### R-03 [HIGH] — Không có ngưỡng điểm tối thiểu để nhận thưởng Top 3
- **Hiện trạng:** `recalculateAllRanks()` (`posts.service.ts:54-60`) chỉ lọc `trending_score > 0` và `new_rank <= 10`.
- **Tác động:** Trong thời điểm ít bài viết mới có tương tác (hoặc môi trường mới launch / sau khi bài Top cũ bị ẩn hoặc giảm mạnh do `timeDecay`), một bài viết vừa đăng chỉ có **1 lượt xem (`0.1` điểm)** vẫn có thể xếp `trending_rank = 1..3`. Spec hiện mới chặn chiều *"đạt điểm nhưng chưa vào Top 3"*, chưa chặn chiều *"vào Top 3 với điểm gần bằng 0"*.
- **Khuyến nghị:** Chốt thêm ngưỡng tối thiểu đi kèm điều kiện Top 3 (ví dụ: `trending_score >= X`, tối thiểu N tài khoản tương tác khác nhau) mới đủ điều kiện phát thưởng.

---

### Nhóm 2: Sai lệch Mô hình Dữ liệu & Điểm kích hoạt Thưởng

#### R-04 [HIGH] — Spec không khớp với cơ chế xếp hạng thực tế đang chạy
- **Hiện trạng:**
  - Spec ghi cột là `trend_rank` và tham chiếu [`trending-review-posts-spec.md`](trending-review-posts-spec.md) (mô tả cửa sổ trượt 7 ngày, `trend_score >= 30`, tối thiểu 10 tài khoản và 2 loại tín hiệu).
  - Thực tế trong codebase (`post.entity.ts:69-76`, `posts.service.ts:70-85`), các cột đang là `trending_rank`, `trending_score`, `is_trending`, tính trên **tổng tương tác từ lúc đăng (lifetime)** chia cho `Math.pow(ageInDays + 1, 1.2)`.
- **Tác động:** Nếu dev triển khai dựa trên mô tả trong spec cũ mà không đối chiếu codebase hiện hành sẽ viết sai tên cột, sai API hoặc xung đột công thức tính rank đang chạy trên production.
- **Khuyến nghị:** Chuẩn hóa đặc tả theo đúng schema thực tế (`trending_rank`, `trending_score`, `is_trending`), làm rõ tính năng thưởng Top 3 chạy trên bảng xếp hạng hiện hành hay phải chờ refactor thuật toán cửa sổ 7 ngày trước.

#### R-05 [HIGH] — Sót thưởng & không nhất quán nếu dựa vào EventEmitter hiện tại
- **Hiện trạng:**
  - `updatePostTrendingScore()` (`posts.service.ts:126-157`) chỉ emit `post.trending` khi bài **lần đầu lọt Top 10** (`!prevTrending && currTrending`). Khi bài leo từ `#6` lên `#3`, hệ thống emit `post.rank_increased`, **không** emit `post.trending`.
  - Nhiều luồng gọi `recalculateAllRanks()` trực tiếp nhưng **không emit bất kỳ event rank nào**: khởi động server (`onModuleInit:36`), cập nhật kiểm duyệt (`onPostModerationUpdated:178`), xem thống kê (`getPostAnalyticsForAdmin:391`, `getPostAnalytics:1010`), admin đổi trạng thái (`updateStatus:633`), user ẩn/hiện bài (`toggleHide:712,733`), sửa bài (`update:763`).
- **Tác động:** Nếu một bài đang đứng `#4` được đôn lên `#3` vì bài Top 2 bị ẩn/từ chối kiểm duyệt, hoặc leo từ `#5` lên `#3` sau 1 bình luận, listener chỉ nghe `post.trending` sẽ **bỏ sót hoàn toàn phần thưởng** của chủ bài.
- **Khuyến nghị:** Tách hàm xét thưởng chạy đồng bộ/giao dịch hoặc theo hậu kiểm ngay sau mỗi lần `recalculateAllRanks()` dựa trên dữ liệu DB (`trending_rank IN (1, 2, 3)` + điều kiện hợp lệ + bảng lưu vết `unique(post_id)`), không chỉ dựa vào event `post.trending`.

---

### Nhóm 3: Rủi ro Kiến trúc Database, Subscription Lifecycle & Tài chính

#### R-06 [HIGH] — Thất thoát doanh thu qua cơ chế Proration khi nâng cấp lên Pro
- **Hiện trạng:** Gói `PLUS_7D` được cấu hình `price: 19000` (`subscriptions.service.ts:134`). Hàm `computeSubscriptionQuote()` (`subscriptions.service.ts:355-378`) tính tiền khấu trừ (`prorated_credit`) cho người dùng nâng cấp từ Plus lên Pro bằng công thức `oldPlanPrice * (remainingMs / totalOldCycleMs)`.
- **Tác động:**
  - Nếu người dùng được tặng `PLUS_7D` miễn phí rồi bấm nâng cấp `PRO_30D`, hệ thống hiện tại sẽ **giảm trừ tối đa 19.000đ tiền thật** vào đơn thanh toán Pro.
  - Nghiêm trọng hơn, nếu thưởng 7 ngày được cộng nối trực tiếp vào `current_period_end` của một gói `PLUS_30D` (`49.000đ`) hoặc gói dài hạn trước đó mà không tách nguồn thời hạn, `remainingMs` tăng lên có thể làm sai lệch số tiền khấu trừ.
- **Khuyến nghị:** Bổ sung trường phân biệt nguồn cấp (vd: `grant_type = 'PAID' | 'TRENDING_REWARD'` hoặc lưu tách phần `reward_days`) để `computeSubscriptionQuote()` **không tính `prorated_credit` cho phần thời hạn được tặng miễn phí**.

#### R-07 [HIGH] — Xung đột với ràng buộc 1 gói Active (`uq_account_single_active_sub`) khi user đang dùng Pro
- **Hiện trạng:**
  - Bảng `user_subscription` có partial unique index `uq_account_single_active_sub` (`user-subscription.entity.ts:25-28`) ép mỗi `account_id` chỉ có **tối đa 1 bản ghi `status = 'active'`**.
  - `SubscriptionStatus` (`user-subscription.entity.ts:15-22`) hiện chỉ có `pending_payment | active | superseded | expired | cancelled`.
  - Spec Mục 6 đề xuất *"không ghi đè Pro, cộng dồn thưởng Plus sau"*, nhưng chưa có thiết kế lưu chờ.
- **Tác động:**
  - Không thể tạo thêm 1 bản ghi `PLUS_7D` ở trạng thái `active` song song với `PRO` (lỗi duplicate key DB).
  - Nếu chuyển gói Pro sang `superseded` để bật `PLUS_7D`, user bị **hạ cấp quyền lợi Pro ngay lập tức**.
  - Nếu cộng thẳng +7 ngày vào `current_period_end` của gói Pro đang chạy, user vô tình được tặng miễn phí **7 ngày PRO VIP** thay vì `PLUS_7D`.
- **Khuyến nghị:** Product cần chọn 1 trong 3 phương án rõ ràng:
  1. Thêm trạng thái `QUEUED` (lưu chờ) vào `SubscriptionStatus` + nâng cấp `SubscriptionsSchedulerService` và `findActiveSubscription()` để tự kích hoạt `PLUS_7D` ngay khi gói `PRO` hết hạn.
  2. Cộng dồn vào gói `PLUS` nếu đang ở `FREE`/`PLUS`, còn nếu đang dùng `PRO` thì tặng voucher/quà khác hoặc thông báo không áp dụng cộng nối xuống hạng thấp.
  3. Quy đổi rõ ràng (chỉ khuyến nghị nếu Product chấp nhận chi phí tặng thêm ngày Pro).

#### R-08 [MEDIUM] — Xung đột cờ `cancel_at_period_end`, `expiring_notified` & Sai lệch Admin Analytics
- **Hiện trạng:**
  - Khi gia hạn (`fulfillSubscriptionPayment` tại `subscriptions.service.ts:972-974`), code hiện reset `cancel_at_period_end = false` và `expiring_notified = false`.
  - `getAdminSubscriptionAnalytics()` (`subscriptions.service.ts:1151-1197`) đếm tất cả bản ghi `status = 'active'` vào `active_counts`.
- **Tác động:** Khi cộng nối 7 ngày thưởng vào gói Plus đang chạy, nếu reset `cancel_at_period_end = false` sẽ làm mất trạng thái "đã bấm hủy gia hạn" của khách; còn nếu quên reset `expiring_notified = false` khi hạn mới được kéo dài qua mốc 3 ngày thì user sẽ không nhận được email/thông báo nhắc sắp hết hạn cho chu kỳ mới. Đồng thời số liệu Admin sẽ bị phình to nếu không tách riêng user trả tiền vs user nhận thưởng.
- **Khuyến nghị:** Giữ nguyên `cancel_at_period_end` khi cộng thưởng vào gói hiện hữu, chỉ reset `expiring_notified = false` nếu `newPeriodEnd - now > 3 days`, và tách chỉ số `paid_active` vs `reward_active` trên dashboard Admin.

---

### Nhóm 4: Rủi ro Frontend, Realtime, Cache & Design System

#### R-09 [MEDIUM] — Xung đột thông điệp "Đặc quyền 7 ngày" đang hiển thị sẵn trên `PostAnalyticsPage`
- **Hiện trạng:** `PostAnalyticsPage.tsx:598-624` và `social-profile.vi.json:298-303` đang hiển thị cứng cho **mọi bài lọt Top 10**:
  - *"Bài đăng của bạn đã kích hoạt tính năng Ghim Vinh Danh Top 10 Toàn Hệ Thống trong 7 ngày tới!"*
  - *"Quyền lợi: Giữ vinh danh Top 10 trong 7 ngày tới"*
  - *"Thời lượng đặc cách: Còn 06 ngày 18 giờ"* (chuỗi tĩnh hardcoded).
- **Tác động:** Khi triển khai cơ chế tặng gói `PLUS_7D` chỉ cho **Top 3**, người dùng ở hạng **Top 4–10** vẫn thấy thông báo "kích hoạt quyền lợi trong 7 ngày tới" trên trang Analytics, dễ phát sinh khiếu nại nhầm tưởng bị thiếu quà; còn user Top 3 sẽ thấy hai khái niệm "7 ngày" chồng chéo nhau.
- **Khuyến nghị:** Sửa lại copy ở `PostAnalyticsPage.tsx` để phân biệt rạch ròi: Top 4–10 chỉ có huy hiệu xếp hạng trên feed, còn Top 1–3 mới kích hoạt gói thành viên `PLUS_7D` (hiển thị đúng ngày hết hạn thật từ DB thay vì chuỗi tĩnh `06 ngày 18 giờ`).

#### R-10 [MEDIUM] — Lệch hợp đồng Notification & Độ trễ Cache 5 phút phía Client
- **Hiện trạng:**
  - Backend phát sự kiện WebSocket tên `notification:new` (`notifications.gateway.ts:65`) và dùng các `NotificationType` như `SUBSCRIPTION_ACTIVATED`, `POST_RANK_INCREASED`, `POST_RANK_DECREASED`, `POST_VIEW_MILESTONE` (`notification.entity.ts:24-45`).
  - Frontend `NotificationType` (`Front-end/photobooth-frontend/src/types/notification.types.ts:1-29`) chưa khai báo các enum này nên icon thông báo rơi về mặc định (hình loa `Megaphone` tại `NotificationButton.tsx:160-165`), và `notification-i18n.ts:173-189` chưa có mẫu dịch tiếng Anh cho thông báo thưởng từ bài Top 3.
  - `useAccountCacheStore` (`account-cache.store.ts:98-106`, `account-cache.config.ts:17`) lưu `subscriptionOverview` trong `localStorage` với **TTL 5 phút**.
- **Tác động:** Khi user vừa đạt Top 3 và được cấp `PLUS_7D` ở backend, giao diện ở `PublicLayout`, `ProfilePage` và `SubscriptionPlansPage` vẫn có thể hiển thị hạng `FREE` trong tối đa 5 phút nếu không có cơ chế làm mới cache từ WebSocket.
- **Khuyến nghị:** Đồng bộ `NotificationType` + `notification-i18n.ts` ở FE; thêm logic trong `useNotificationStore` (`notification.store.ts:167`) tự động gọi `useAccountCacheStore.getState().invalidateSubscription()` ngay khi nhận thông báo thưởng `PLUS_7D`.

#### R-11 [MEDIUM] — Xung đột hệ thống Design System (Màu sắc Rank vs. Tier)
- **Hiện trạng:**
  - `PostCard.tsx:67-92` đang hardcode hex/gradient cho Top 1 (Vàng `#f59e0b`/`#fbbf24`), Top 2 (Bạc), Top 3 (Đồng).
  - `SubscriptionPlansPage.tsx:218-243` và `PublicLayout.tsx:219-226` quy ước màu Vàng/Cam (`amber-400 -> orange-500`) cho **PRO VIP**, còn **PLUS** dùng tông Tím/Hồng (`fuchsia-600 -> purple-600`).
  - Admin Console dùng bộ biến `--adm-*` (`admin-telemetry.css`) hỗ trợ theme `darkroom`, nhưng một số trang mới (`TrendingPostsPage.tsx:14`) vẫn còn hardcode màu nền sáng.
- **Tác động:** Nếu badge/banner thông báo nhận thưởng `PLUS_7D` dùng màu Vàng/Cam của Top 1–3, người dùng dễ hiểu nhầm phần thưởng là gói **Pro VIP**.
- **Khuyến nghị:** Tách rõ 2 lớp semantic token: nhóm màu **Rank (`gold`/`silver`/`bronze`)** chỉ dùng cho thứ hạng bài viết, còn toàn bộ badge/thẻ quyền lợi `PLUS_7D` (trong `NotificationButton`, `ProfilePage`, `SubscriptionPlansPage`) phải dùng nhất quán hệ màu **Plus (`fuchsia`/`purple`)**, số liệu thời hạn dùng `tabular-nums` (`font-mono`), và tương thích chế độ `darkroom` nếu hiển thị ở Admin.

---

### Nhóm 5: Rủi ro Vận hành & Quản lý Tài liệu

#### R-12 [LOW] — Thiếu Migration SQL & Trùng lặp file đặc tả
- **Hiện trạng:**
  - Cấu hình `DB_SYNCHRONIZE` chỉ bật qua biến môi trường (`database.config.ts:9`); các tính năng trước đây đều có file SQL migration trong `Back-end/photobooth-backend/src/database/migrations/`. Spec mới chưa liệt kê hạng mục viết script migration cho bảng/cột thưởng mới.
  - Hiện tồn tại 2 bản sao giống hệt nhau: `trending-top3-subscription-reward-spec.md` (untracked ở root, link ở dòng 88 tới `trending-review-posts-spec.md` bị gãy) và `docs/trending-top3-subscription-reward-spec.md` (tracked trong git).
- **Khuyến nghị:** Xóa bản dư ở thư mục gốc, giữ 1 nguồn chuẩn tại `docs/trending-top3-subscription-reward-spec.md` và bổ sung yêu cầu tạo SQL migration vào tiêu chí hoàn thành.

---

## 4. Danh sách Quyết định cần Partner & Product Chốt trước khi Code

Ngoài 5 câu hỏi tại Mục 9 của spec gốc, cần chốt dứt điểm **7 điểm quyết định** sau:

1. **Điều kiện tối thiểu để bài Top 3 được thưởng:** Ngoài `trending_rank IN (1, 2, 3)`, có yêu cầu ngưỡng điểm tối thiểu (ví dụ `trending_score >= 30`) và số tài khoản tương tác tối thiểu hay không? *(Khuyến nghị: Bắt buộc có ngưỡng tối thiểu để tránh 1 view ăn thưởng).*
2. **Chính sách chống spam tương tác:** Có triển khai dedupe `views_count` và bắt buộc `apply-frame` đi kèm session/photo thật trước khi bật thưởng Top 3 không, hay chấp nhận tạm thời trên bộ đếm hiện có? *(Khuyến nghị: Chặn spam `apply-frame` và khóa `simulate-trending` trước khi phát hành).*
3. **Trường hợp user đang có gói `PRO`:** Chọn phương án nào để tương thích với `uq_account_single_active_sub`:
   - *Phương án A (khuyến nghị theo spec):* Thêm trạng thái `QUEUED`, lưu chờ `PLUS_7D` và tự động kích hoạt khi gói Pro hết hạn.
   - *Phương án B:* Không cấp thưởng Plus khi user đang dùng Pro (hoặc chỉ tặng khi đang `FREE`/`PLUS`).
4. **Giới hạn thưởng nhiều bài trên cùng 1 tài khoản:** 1 user có 3 bài cùng lọt Top 3 trong 1 tuần có được cộng dồn thành 21 ngày liên tiếp không, hay có trần giới hạn (ví dụ tối đa 1 lần/tuần hoặc tối đa 30 ngày cộng dồn)?
5. **Chính sách Proration:** Xác nhận gói thưởng `PLUS_7D` **không được quy đổi thành tiền khấu trừ (`prorated_credit = 0`)** khi user nâng cấp lên Pro.
6. **Quy tắc "Mỗi bài chỉ nhận 1 lần":** Nếu bài đạt Top 3 rồi rớt hạng (hoặc bị chủ bài tự ẩn rồi mở lại) sau đó lên Top 3 lại thì chắc chắn **không** thưởng lần 2 (ràng buộc `UNIQUE(post_id)` ở bảng thưởng).
7. **Tác động lên `PostAnalyticsPage` hiện tại:** Xác nhận sửa copy "Ghim Vinh Danh 7 ngày" cho Top 4–10 để tránh xung đột truyền thông với gói `PLUS_7D` của Top 3.

---

## 5. Lộ trình Triển khai Đề xuất (An toàn theo Thứ tự)

1. **Bước 1 — Chốt Spec & Thiết kế DB (Product + Backend):** Chốt 7 câu hỏi ở Mục 4, cập nhật lại `docs/trending-top3-subscription-reward-spec.md` theo đúng cột `trending_rank`, viết thiết kế bảng `post_trending_rewards` (có `UNIQUE(post_id)`) + cột `grant_source` trên `user_subscription` + SQL migration.
2. **Bước 2 — Gia cố & Khóa Lỗ hổng Trending (Backend):** Gắn guard/tắt `simulate-trending`, bảo vệ `sync-ranks`, bổ sung ngưỡng tối thiểu & chặn spam `apply-frame`.
3. **Bước 3 — Implement Luồng Cấp thưởng & Proration Guard (Backend):** Tích hợp xét thưởng idempotent sau `recalculateAllRanks()`, bảo vệ `computeSubscriptionQuote()` không chiết khấu từ thời hạn thưởng, xử lý case `QUEUED` (nếu chọn) và bắn notification.
4. **Bước 4 — Đồng bộ Frontend & Design System:** Cập nhật `NotificationType`, `notification-i18n.ts`, auto-invalidate `useAccountCacheStore` qua socket, sửa copy `PostAnalyticsPage`, và hiển thị trạng thái thưởng trên `ProfilePage` / `SubscriptionPlansPage` theo đúng hệ màu Plus.
5. **Bước 5 — Kiểm thử E2E & Concurrency:** Bổ sung unit/integration test cho: race condition khi tính lại hạng đồng thời, bài đôn hạng do moderation/hide, rớt Top 3 không mất gói, leo từ `#5` lên `#3`, nâng cấp Pro không ăn `prorated_credit` từ quà tặng.
