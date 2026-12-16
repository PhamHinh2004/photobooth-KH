# Phân Tích Khóa Luận Tốt Nghiệp & Đề Xuất Chỉnh Sửa Tài Liệu + Mô Hình UML (KH BOOTH)

- **Tài liệu được phân tích:** `docs/.XML_File/049_DuongTheKhanh_PhamVanHinh_KLTN_Final.docx`
- **Thư mục sơ đồ nguồn đã cập nhật:** `docs/.XML_File/*.drawio` (30 sơ đồ hoàn chỉnh: 4 Use Case, 10 Activity, 10 Sequence, 2 State Machine, 1 Kiến trúc tổng thể, 2 ERD, 1 Sơ đồ điều hướng)
- **Nguồn đối chiếu:** Mã nguồn thực tế Backend (`Back-end/photobooth-backend/src/modules/*`) và Frontend (`Front-end/photobooth-frontend/src/*`).

---

## 1. Tổng quan đánh giá tài liệu và mô hình hiện tại

Báo cáo KLTN có bố cục học thuật tương đối tốt và bám sát kiến trúc thực tế ở nhiều phần (đặc biệt tách bạch rõ ranh giới xử lý ảnh phía Client và AI phía Backend, có danh mục quy tắc nghiệp vụ `BR-01..BR-11` và đã vẽ chuẩn UML BCE cho `UC-01 Sequence`). Tuy nhiên, khi rà soát chéo toàn bộ nội dung Word với 24 file `.drawio` và mã nguồn thực tế, tồn tại **nhiều lỗi nghiêm trọng ảnh hưởng trực tiếp tới điểm bảo vệ trước hội đồng**:

| Mức độ | Nhóm vấn đề phát hiện | Số lượng / Phạm vi |
|---|---|---|
| **P0 — Bắt buộc sửa** | Thiếu hoàn toàn bảng đặc tả cho `UC-07`, `UC-08`, `UC-09`, `UC-10` (chỉ có dòng tiêu đề bảng) | 4 bảng (`Bảng 3-12` .. `Bảng 3-15`) |
| **P0 — Bắt buộc sửa** | Mục **5.2 Hạn chế của đồ án** còn nguyên câu hướng dẫn mẫu chưa viết | Mục 5.2 (Chương 5) |
| **P0 — Bắt buộc sửa** | Còn sót dòng giữ chỗ `[CHÈN HÌNH 3-13 TẠI ĐÂY]` và `[CHÈN HÌNH 3-14 TẠI ĐÂY]` | Mục 3.5 Mô hình trạng thái |
| **P0 — Bắt buộc sửa** | Mâu thuẫn nghiêm trọng cổng thanh toán **MoMo** (Chương 1) vs **SePay / ZaloPay** (Chương 2, 3, 4) | 4 vị trí ở Chương 1 |
| **P0 — Bắt buộc sửa** | **Toàn bộ số trích dẫn `[1]`–`[13]`** ở Lời mở đầu, Chương 1 và Chương 2 bị lệch so với danh mục Tài liệu tham khảo | 12 vị trí trích dẫn |
| **P0 — Bắt buộc sửa** | Bảng 3-1 lặp 2 dòng `Quản trị viên` với nội dung mâu thuẫn; thiếu tác nhân ngoài `Google Drive API` | Bảng 3-1 (Chương 3) |
| **P0 — Bắt buộc sửa** | Bảng 3-18 copy-paste nhầm quan hệ của `Report` thành quan hệ `Post–Comment`; thiếu các thực thể mới | Bảng 3-18 (Chương 3) |
| **P1 — Quan trọng** | 23/24 sơ đồ `.drawio` cũ còn sơ sài, sai ranh giới hệ thống ngoài (`MediaPipe/ImgLy`), sai API endpoint thực tế, thiếu `alt`/`opt`/`loop` và thiếu luồng OTP/hoàn tiền/proration | Đã vẽ lại 23 file `.drawio` + giữ chuẩn `UC-01 Sequence` |
| **P1 — Quan trọng** | Bảng 3-2 (Yêu cầu chức năng), Bảng 3-4 (Phân quyền), Bảng 3-19 (Trạng thái Booking) thiếu Subscription, Google Drive và 2 trạng thái `in_progress`, `expired` | Chương 3 |
| **P2 — Trình bày** | Trùng số thứ tự `Hình 3-5`, `3-6`, `3-7`; caption `Hình 3-19/3-20`, `3-21/3-22`, `3-23/3-24` dính liền cùng dòng; lệch tham chiếu `Bảng 3-12`; lỗi chính tả `"cộng động"`, `"Sepay"`, `"E…."` | Chương 3, 4, Phụ lục |

---

## 2. Danh sách chi tiết các điểm cần sửa trong file `.docx` (sẵn sàng copy-paste)

### 2.1. Sửa mâu thuẫn cổng thanh toán MoMo ↔ SePay / ZaloPay (Chương 1)

Trong Chương 2, Chương 3 (`BR-04`: *"MoMo không thuộc phạm vi hệ thống"*) và Chương 4 đều khẳng định hệ thống dùng **SePay** (mặc định) và hỗ trợ **ZaloPay**, nhưng Chương 1 vẫn còn giữ nội dung cũ nói hệ thống chỉ dùng **MoMo**:

1. **Mục 1.2 Mục tiêu đề tài (dòng 33):**
   - *Hiện tại:* `"Booking được thanh toán qua Sepay..."`
   - *Sửa thành:* `"Booking và gói thuê bao được thanh toán trực tuyến qua SePay (hỗ trợ mở rộng ZaloPay theo cấu hình); khách hàng xem, hủy và theo dõi đơn theo trạng thái."`
2. **Mục 1.3 Phạm vi đề tài — Phạm vi chức năng (dòng 40):**
   - *Hiện tại:* `"...gửi yêu cầu đặt lịch, thanh toán MoMo, theo dõi hoặc hủy đơn..."`
   - *Sửa thành:* `"...gửi yêu cầu đặt lịch, thanh toán trực tuyến qua mã QR (SePay mặc định, hỗ trợ ZaloPay theo cấu hình), theo dõi hoặc hủy đơn..."`
3. **Mục 1.3 Phạm vi đề tài — Công nghệ sử dụng (dòng 41):**
   - *Hiện tại:* `"Thanh toán booking dùng cổng MoMo, cho phép khách hàng trả bằng Ví MoMo trên nhiều nền tảng, trong đó có website trên máy tính [4]."`
   - *Sửa thành:* `"Thanh toán booking và gói thuê bao dùng cổng SePay (VietQR tự động qua webhook) [13], đồng thời hỗ trợ chuyển đổi sang ZaloPay theo cấu hình backend."`
4. **Mục 1.3 Phạm vi đề tài — Giới hạn của đề tài (dòng 45):**
   - *Hiện tại:* `"Thanh toán chỉ hỗ trợ MoMo; các phương thức khác nằm ngoài phạm vi."`
   - *Sửa thành:* `"Thanh toán trực tuyến mặc định qua chuyển khoản VietQR (SePay) và hỗ trợ ZaloPay theo cấu hình; các phương thức khác như thẻ tín dụng quốc tế, Ví MoMo hoặc VNPay nằm ngoài phạm vi triển khai hiện tại."`
5. **Mục 1.4 Mô tả yêu cầu — Khách hàng (dòng 61):**
   - *Hiện tại:* `"...thanh toán qua MoMo, xem, hủy và theo dõi trạng thái đơn của mình."`
   - *Sửa thành:* `"...thanh toán qua SePay (VietQR), xem, hủy và theo dõi trạng thái đơn của mình."`

---

### 2.2. Sửa toàn bộ số trích dẫn Tài liệu tham khảo bị lệch (Lời mở đầu, Chương 1, Chương 2)

Do danh mục **Tài liệu tham khảo** đã được sắp xếp lại theo thứ tự bảng chữ cái `[1]`–`[19]` (thêm `[1] Ant Design`, `[13] SePay`, xóa MoMo), hầu hết các số `[N]` trong bài đang trỏ sai nguồn:

| Vị trí trong báo cáo | Nội dung đang trích dẫn | Số hiện tại (SAI) | Nguồn bị trỏ nhầm | **Số cần sửa (ĐÚNG)** |
|---|---|---:|---|---:|
| Lời mở đầu (đoạn 1) | Simple Booth | `[7]` | Neon | **`[14]`** |
| Lời mở đầu (đoạn 1) | BeautyPlus | `[1]` | Ant Design | **`[2]`** |
| Lời mở đầu (đoạn 2) | PhotoXinhh | `[6]` | LiveKit | **`[9]`** |
| Lời mở đầu (đoạn 2) | KenT Photobooth | `[2]` | BeautyPlus | **`[5]`** |
| Chương 1 — Mục 1.3 (Công nghệ) | NestJS | `[5]` | KenT Photobooth | **`[8]`** |
| Chương 1 — Mục 1.3 (Công nghệ) | LiveKit | `[3]` | Cloudflare R2 | **`[6]`** |
| Chương 1 — Mục 1.3 (Công nghệ) | MoMo *(đổi thành SePay)* | `[4]` | Google AI | **`[13]`** |
| Chương 2 — Mục 2.1.2 | React | `[12]` | Redis | **`[11]`** |
| Chương 2 — Mục 2.1.4 | NestJS | `[9]` | PhotoXinhh | **`[8]`** |
| Chương 2 — Mục 2.2.1 | PostgreSQL | `[11]` | React | **`[10]`** |
| Chương 2 — Mục 2.2.1 | Neon | `[8]` | NestJS | **`[7]`** |
| Chương 2 — Mục 2.2.3 | Redis | `[13]` | SePay | **`[12]`** |
| Chương 2 — Mục 2.2.4 | Cloudflare R2 | `[2]` | BeautyPlus | **`[3]`** |
| Chương 2 — Mục 2.1.1 / 2.1.3 / 2.2.2 / 2.3.1 / 2.3.2 | TypeScript `[17]`, Vite `[18]`, TypeORM `[16]`, Socket.IO `[15]`, WebRTC `[19]`, LiveKit `[6]` | Đúng | — | Giữ nguyên |

> [!TIP]
> Kiểm tra thêm mốc thời gian trên trang bìa (`THÁNG 8 NĂM 2026`), Phụ lục A (`01/08/2026 – 14/11/2026`) và tháng truy cập trong Tài liệu tham khảo (`08-2026`, `09-2026`, `10-2026`): trang bìa đang ghi **Tháng 8/2026** trong khi Phụ lục A kết thúc **14/11/2026** và TLTK trích dẫn tới **10/2026** → nên thống nhất trang bìa thành **THÁNG 11 NĂM 2026** (hoặc đúng tháng nộp thực tế).

---

### 2.3. Sửa Bảng 3-1 (Tác nhân), Bảng 3-2 (Yêu cầu chức năng), Bảng 3-4 (Phân quyền)

1. **Bảng 3-1 (Các tác nhân của hệ thống):**
   - **Xóa dòng 3 bị trùng:** Hiện có 2 dòng cùng tên `Quản trị viên`; dòng thứ nhất ghi *"không có quyền hoàn tiền và các chức năng quản trị khác"* (tàn dư từ vai trò `Nhân viên` cũ đã bỏ). Chỉ giữ đúng 3 tác nhân người dùng: **Khách truy cập**, **Khách hàng**, **Quản trị viên**.
   - **Bổ sung tác nhân hệ thống ngoài `Google Drive API`:** Hiện Bảng 3-1 chưa liệt kê `Google Drive API` dù đã có `UC-09` (Xuất ảnh/video/gif lên Google Drive).
2. **Bảng 3-2 (Yêu cầu chức năng) & Bảng 3-4 (Phân quyền):**
   - Hiện Bảng 3-2 có 9 nhóm chức năng nhưng **chưa có nhóm Subscription (`SB`)** và **chưa có yêu cầu xuất Google Drive (`CA-05` / `GD-01`)**, dù Chương 3 đã có `UC-08`, `UC-09` và Chương 4 có `Hình 4-8 Giao diện quản lý gói thuê bao`.
   - Đề xuất bổ sung:
     - `CA-05`: Xuất ảnh, video và GIF của phiên chụp (phòng nhóm / booking) lên Google Drive, quản lý chế độ chia sẻ và gia hạn lưu trữ *(Khách hàng / Quản trị viên)*.
     - `SB-01`: Xem danh sách gói thuê bao (`Free`, `Plus`, `Pro`), đăng ký / nâng cấp gói kèm tính khấu trừ (proration) và thanh toán qua SePay/ZaloPay *(Khách hàng)*.
     - `SB-02`: Hủy gia hạn / khôi phục gói thuê bao; mở khóa Frame theo hạng thành viên (`required_tier`) *(Khách hàng / Hệ thống)*.
     - `SB-03`: Quản lý danh sách gói thuê bao và xem thống kê phân tích thuê bao *(Quản trị viên)*.
   - Sửa dòng `"Trò chuyện với AI ChatBox"` trong **Bảng 3-4**: đánh dấu `✓` cho cả **Khách truy cập** (chế độ không lưu lịch sử phiên) để thống nhất với điều kiện trước của `UC-01` (*"endpoint dùng xác thực JWT tùy chọn"*).

---

### 2.4. Bổ sung 4 bảng đặc tả bị thiếu (UC-07, UC-08, UC-09, UC-10) và nâng cấp UC-02..UC-06

Trong file `.docx`, các tiêu đề `Bảng 3-12`, `Bảng 3-13`, `Bảng 3-14`, `Bảng 3-15` hiện **không có nội dung bảng bên dưới**. Dưới đây là 4 bảng đặc tả đầy đủ (đã đối chiếu 100% với mã nguồn) để chèn thẳng vào Word:

#### Bảng 3-12: Đặc tả UC-07 – Đăng bài viết và tương tác trên cộng đồng

| Mục | Nội dung |
|---|---|
| **Tác nhân** | Khách hàng (tác giả / người xem); Khách truy cập (chỉ xem bảng tin công khai). |
| **Mô tả** | Khách hàng xem bảng tin cộng đồng và BXH Trending Top 3, đăng bài viết từ ảnh kết quả chụp, tương tác (thích, bình luận, đánh giá sao, lưu vào bộ sưu tập, chia sẻ lại/repost), nhận cập nhật thời gian thực và báo cáo nội dung vi phạm. |
| **Điều kiện trước** | Người xem bảng tin có thể là khách truy cập hoặc khách hàng; để đăng bài, tương tác hoặc báo cáo vi phạm phải đăng nhập với JWT hợp lệ. |
| **Luồng chính** | 1. Người dùng mở bảng tin cộng đồng hoặc BXH Trending (`GET /posts`).<br>2. Để đăng bài mới: khách hàng chọn ảnh đã chụp, nhập chú thích (caption), chấm sao đánh giá Frame và gửi `POST /posts`; backend lưu bài viết và cập nhật điểm đánh giá trung bình của Frame.<br>3. Để tương tác: khách hàng thực hiện thích (`POST /posts/:id/like`), bình luận (`POST /comments`), lưu vào bộ sưu tập (`POST /posts/:id/save`) hoặc chia sẻ lại (`POST /posts/:id/repost`).<br>4. Backend cập nhật dữ liệu vào PostgreSQL, phát sự kiện đồng bộ qua `SocialGateway` (`/social`) và gửi thông báo thời gian thực qua `NotificationsGateway` (`/notifications`) tới tác giả bài viết.<br>5. Giao diện cập nhật tức thì danh sách bài viết, bộ đếm tương tác và chuông thông báo. |
| **Luồng thay thế / lỗi** | 2a. Chưa đăng nhập hoặc dữ liệu bài viết không hợp lệ: backend trả mã `401`/`400`, giao diện yêu cầu đăng nhập hoặc nhập lại.<br>3a. Khách hàng báo cáo bài viết hoặc bình luận vi phạm (`POST /content-reports`): hệ thống lưu bản ghi `ContentReport` ở trạng thái `OPEN` đưa vào hàng đợi kiểm duyệt của quản trị viên.<br>4a. Mất kết nối WebSocket: giao diện vẫn cập nhật theo phản hồi REST API và tự động kết nối lại kênh phòng bài viết (`join:post`). |
| **Điều kiện sau** | Bài viết, lượt tương tác, bộ sưu tập lưu trữ hoặc báo cáo vi phạm được lưu bền vững trong PostgreSQL; tác giả nhận thông báo tương tác tương ứng. |

#### Bảng 3-13: Đặc tả UC-08 – Đăng ký gói Subscription và thanh toán

| Mục | Nội dung |
|---|---|
| **Tác nhân** | Khách hàng (chính); Cổng thanh toán (SePay mặc định, ZaloPay theo cấu hình). |
| **Mô tả** | Khách hàng xem các gói thành viên (`Free`, `Plus`, `Pro`), xem trước chi phí nâng cấp (có tính khấu trừ proration nếu đang dùng gói trả phí), thanh toán qua mã QR và kích hoạt quyền lợi mở khóa khung ảnh theo hạng thành viên. |
| **Điều kiện trước** | Khách hàng đã đăng nhập; hệ thống đã khởi tạo danh sách gói thuê bao đang hoạt động (`subscription_plans`). |
| **Luồng chính** | 1. Khách hàng mở trang gói dịch vụ; frontend tải danh sách gói (`GET /subscriptions/plans`) và gói hiện tại (`GET /subscriptions/me`).<br>2. Khách hàng chọn gói muốn đăng ký/nâng cấp; frontend gọi `POST /subscriptions/preview-checkout` để hiển thị giá và mức khấu trừ (nếu đổi gói).<br>3. Khách hàng xác nhận thanh toán; frontend gọi `POST /subscriptions/checkout`; backend tạo giao dịch ở trạng thái `PENDING`, sinh mã đơn (`orderCode`) và mã VietQR / đường dẫn thanh toán.<br>4. Giao diện hiển thị mã QR kèm đếm ngược và kiểm tra định kỳ `GET /subscriptions/orders/:id`.<br>5. Khách hàng chuyển khoản; nhà cung cấp gửi webhook xác nhận tới backend (`POST /bookings/payment/sepay-webhook`).<br>6. Backend khóa phân tán trên Redis theo `orderCode`, xác thực giao dịch, gọi `fulfillSubscriptionPayment` để kích hoạt `UserSubscription`, phát sự kiện `subscription.activated` và mở khóa các Frame thuộc hạng gói tương ứng. |
| **Luồng thay thế / lỗi** | 5a. Không nhận được webhook trong thời hạn thanh toán hoặc giao dịch sai số tiền/chữ ký: backend ghi log cảnh báo, không kích hoạt gói; đơn hết hạn được chuyển sang `CANCELLED`.<br>6a. Webhook bị gửi lặp: cơ chế khóa Redis (`RedisLockService`) và kiểm tra trạng thái đơn ngăn kích hoạt trùng lặp.<br>6b. Sau khi kích hoạt, khách hàng có thể hủy gia hạn cuối kỳ (`POST /subscriptions/cancel`) hoặc khôi phục (`POST /subscriptions/resume`). |
| **Điều kiện sau** | Tài khoản khách hàng có gói `UserSubscription` ở trạng thái `ACTIVE` với thời hạn rõ ràng và được sử dụng các Frame tương ứng với `required_tier`. |

#### Bảng 3-14: Đặc tả UC-09 – Xuất ảnh/video/gif phiên chụp lên Google Drive

| Mục | Nội dung |
|---|---|
| **Tác nhân** | Khách hàng (chủ phòng nhóm / chủ đơn booking); Google Drive API (hệ thống ngoài). |
| **Mô tả** | Khách hàng yêu cầu xuất toàn bộ ảnh, video và GIF của phiên chụp (phòng nhóm hoặc booking sự kiện) lên thư mục Google Drive để lưu trữ và chia sẻ nhanh bằng liên kết/QR; hệ thống cũng hỗ trợ kích hoạt tự động khi media của phiên sẵn sàng. |
| **Điều kiện trước** | Khách hàng đã đăng nhập và có quyền quản lý phiên nguồn (`room` hoặc `booking`); phiên đã có tệp ảnh/video/GIF lưu trên Cloudflare R2; Google Drive API đã được cấu hình. |
| **Luồng chính** | 1. Khách hàng mở album kết quả của phòng chụp hoặc booking và nhấn **Xuất lên Google Drive** kèm chế độ chia sẻ (`anyone_with_link` hoặc `restricted`).<br>2. Frontend gửi `POST /drive-exports` với `sourceType` (`room` \| `booking`), `sourceId` và `shareMode`.<br>3. Backend kiểm tra quyền truy cập (`assertCanManageSource`), khởi tạo bản ghi `DriveExport` ở trạng thái `PENDING` cùng danh sách tệp (`drive_export_items`) và trả về `HTTP 202 Accepted` để xử lý bất đồng bộ.<br>4. Tác vụ nền đảm bảo thư mục gốc, tạo thư mục riêng trên Google Drive, lần lượt tải buffer tệp từ Cloudflare R2 và tải lên Google Drive API.<br>5. Sau khi hoàn tất toàn bộ tệp, backend áp dụng quyền chia sẻ (`applySharing`), cập nhật trạng thái `COMPLETED`, lưu `folderUrl` và thời hạn lưu trữ (`expiresAt`), đồng thời gửi thông báo cho khách hàng.<br>6. Frontend kiểm tra `GET /drive-exports/by-source/:type/:id` và hiển thị liên kết/QR truy cập thư mục Google Drive. |
| **Luồng thay thế / lỗi** | 3a. Không đủ quyền hoặc nguồn không hợp lệ/chưa có tệp media: backend trả `403 Forbidden` hoặc `400 Bad Request`.<br>4a. Lỗi kết nối Google Drive hoặc tải lỗi một phần tệp: backend cập nhật `PARTIAL` hoặc `FAILED` kèm thông báo lỗi; khách hàng có thể gọi `POST /drive-exports/:id/retry` để xuất lại các mục lỗi.<br>6a. Khách hàng có thể đổi chế độ chia sẻ (`PATCH /drive-exports/:id/share-mode`) hoặc gia hạn thời gian lưu trữ (`PATCH /drive-exports/:id/extend`); tác vụ dọn dẹp (`POST /internal/drive-cleanup`) tự động xóa thư mục quá hạn. |
| **Điều kiện sau** | Thư mục Google Drive chứa đầy đủ tệp media của phiên chụp được tạo, phân quyền đúng `shareMode` và lưu lịch sử xuất trong PostgreSQL. |

#### Bảng 3-15: Đặc tả UC-10 – Kiểm duyệt nội dung và xem thống kê Dashboard (Quản trị viên)

| Mục | Nội dung |
|---|---|
| **Tác nhân** | Quản trị viên (Admin). |
| **Mô tả** | Quản trị viên xem thống kê tổng quan hệ thống (người dùng, khách hàng, booking, doanh thu, frame, thuê bao, bài viết thịnh hành) trên Dashboard và xử lý hàng đợi báo cáo vi phạm đối với bài viết/bình luận cộng đồng. |
| **Điều kiện trước** | Người dùng đã đăng nhập với JWT hợp lệ và có vai trò `Role.ADMIN` (được kiểm tra bởi `JwtAuthGuard` và `RolesGuard`). |
| **Luồng chính** | 1. Quản trị viên mở cổng quản trị (Admin Portal).<br>2. **Luồng Dashboard:** Frontend gọi song song các API tổng hợp số liệu (`GET /admin/accounts/metrics`, `/admin/customers/metrics`, `/bookings/admin/stats`, `/frames/admin/stats`, `/subscriptions/admin/analytics`, `/admin/reviews/metrics`); backend truy vấn PostgreSQL và trả số liệu tổng hợp để hiển thị KPI, biểu đồ Recharts và cho phép xuất báo cáo CSV.<br>3. **Luồng Kiểm duyệt:** Quản trị viên mở hàng đợi báo cáo (`GET /admin/moderation/queue`), chọn một mục để xem chi tiết bài viết, bình luận liên quan (`GET /admin/moderation/posts/:postId/comments`) và bằng chứng báo cáo (`GET /admin/moderation/posts/:postId/evidence`).<br>4. Quản trị viên đưa ra quyết định xử lý (`PATCH /admin/moderation/:targetType/:targetId`): ẩn/xóa nội dung vi phạm hoặc bỏ qua báo cáo.<br>5. Backend cập nhật trạng thái bài viết/bình luận, đóng các `ContentReport` tương ứng (`RESOLVED`/`DISMISSED`), ghi nhật ký kiểm duyệt và gửi thông báo tới tác giả nếu nội dung bị ẩn/xóa. |
| **Luồng thay thế / lỗi** | 1a. Không có JWT hợp lệ hoặc vai trò không phải `ADMIN`: backend từ chối với `401 Unauthorized` / `403 Forbidden`.<br>4a. Báo cáo hoặc đối tượng kiểm duyệt không còn tồn tại: backend trả `404 Not Found` và giao diện tải lại hàng đợi mới nhất. |
| **Điều kiện sau** | Quản trị viên nắm được số liệu vận hành mới nhất; trạng thái bài viết/bình luận vi phạm và báo cáo được cập nhật nhất quán kèm thông báo cho tác giả. |

> [!NOTE]
> **Gợi ý bổ sung nhanh cho 2 bảng đặc tả cũ:**
> - **Bảng 3-11 (`UC-06`):** Bổ sung rõ bước gửi & xác thực mã **OTP qua Email** khi đăng ký (`POST /auth/register` → `POST /auth/verify-registration-otp`) và nhánh quên mật khẩu OTP để khớp với `TK-01` và mục 4.2.2 Kiểm thử chức năng.
> - **Bảng 3-7 (`UC-02`):** Bổ sung bước lọc Frame theo **Type Style**, kiểm tra khóa hạng thành viên (`is_locked` / `required_tier`) và tùy chọn lưu video/GIF (`POST /recordings`, `POST /gifs`).

---

### 2.5. Sửa Bảng 3-18 (Thực thể chính) & Mục 3.5 (Mô hình trạng thái còn sót Placeholder)

1. **Bảng 3-18 (Mô tả các thực thể chính):**
   - **Sửa lỗi copy-paste dòng `Report`:**
     - *Hiện tại:* `Quan hệ chính: Mỗi Post có thể có nhiều Comment; mỗi Comment thuộc một Post thông qua post_id (quan hệ 1–N).` *(SAI)*
     - *Sửa thành:* `Quan hệ chính: N–1 User (người báo cáo); liên kết theo target_type và target_id tới Post hoặc Comment bị báo cáo; N–1 User (quản trị viên xử lý).`
   - **Bổ sung 4 dòng thực thể quan trọng còn thiếu** (để khớp với UC-06, UC-08, UC-09, UC-10):
     - `RegistrationOtp / PasswordReset`: Mã OTP xác thực đăng ký và đặt lại mật khẩu có thời hạn.
     - `SubscriptionPlan / UserSubscription`: Cấu hình gói thuê bao (`Free`, `Plus`, `Pro`) và đăng ký thuê bao đang hoạt động của khách hàng (`1–N`).
     - `DriveExport / DriveExportItem`: Phiên xuất album Google Drive (`room` / `booking`), `folder_url`, `share_mode`, hạn lưu trữ và danh sách tệp đã tải lên (`1–N`).
     - `BookingFrame / BookingAddon / Addon`: Liên kết nhiều khung ảnh và dịch vụ bổ sung của từng đơn booking.
2. **Mục 3.5.1 & 3.5.2 (Xóa placeholder và bổ sung đủ trạng thái):**
   - Xóa nguyên văn dòng giữ chỗ `[CHÈN HÌNH 3-13 TẠI ĐÂY] ...` (dòng 219) và `[CHÈN HÌNH 3-14 TẠI ĐÂY] ...` (dòng 225) sau khi chèn 2 ảnh biểu đồ trạng thái tương ứng.
   - Cập nhật **Bảng 3-19 (Trạng thái booking)** bổ sung đầy đủ 2 trạng thái có trong code và ngay đoạn văn phía trên nhưng bị thiếu trong bảng:
     - `in_progress` (**Đang diễn ra sự kiện**): từ `confirmed` → `in_progress` → `completed` (quản trị viên cập nhật).
     - `expired` (**Hết hạn giữ chỗ**): từ `pending_payment` → `expired` (Scheduler tự động quét sau 15 phút không nhận webhook; Payment chuyển `cancelled`).

---

### 2.6. Hoàn thiện Mục 5.2 (Hạn chế của đồ án), Phụ lục và lỗi đánh số / chính tả

1. **Mục 5.2 Hạn chế của đồ án (dòng 291 — hiện đang để chữ hướng dẫn mẫu `"Trình bày những hạn chế, công việc chưa hoàn tất trong đồ án"`):**
   Đề xuất thay bằng đoạn sau:
   > Mặc dù hệ thống KH BOOTH đã hoàn thiện đầy đủ các phân hệ cốt lõi theo mục tiêu đặt ra, đồ án vẫn còn một số hạn chế nhất định cần tiếp tục cải thiện:
   > - **Hiệu năng xử lý ảnh trên thiết bị cấu hình thấp:** Các tác vụ tách nền tạo sticker (`@imgly/background-removal`) và làm đẹp da (`MediaPipe`) chạy hoàn toàn trên trình duyệt nên tốc độ phản hồi phụ thuộc vào CPU/GPU và trình duyệt của thiết bị người dùng; báo cáo chưa thực hiện benchmark định lượng độ chính xác và độ trễ trên nhiều dòng máy.
   > - **Khả năng chịu lỗi khi khởi động lại máy chủ trong phiên chụp nhóm:** Tiến trình đếm ngược và điều phối lượt chụp nhóm đang lưu trong bộ nhớ tiến trình backend (in-memory), đồng thời Socket.IO không phát lại các sự kiện đã bỏ lỡ nếu kết nối gián đoạn kéo dài.
   > - **Phạm vi cổng thanh toán và cấu hình thử nghiệm:** Hệ thống hiện tập trung vào thanh toán VietQR qua SePay (và cấu hình dự phòng ZaloPay), chưa hỗ trợ trực tiếp thẻ quốc tế hoặc ví điện tử khác; môi trường thử nghiệm vẫn cần kiểm soát chặt biến môi trường `SEPAY_BOOKING_AMOUNT_OVERRIDE` trước khi vận hành thực tế.
   > - **Độ phủ kiểm thử tải và ứng dụng di động:** Hệ thống mới tập trung kiểm thử đơn vị (Jest) và kiểm thử chức năng thủ công, chưa có bộ kiểm thử tải (Load/Stress Test) cho số lượng phòng chụp đồng thời lớn và chưa đóng gói thành ứng dụng di động native.

2. **Lỗi đánh số Hình & Bảng trong Chương 3 (rất dễ bị trừ điểm trình bày):**
   - Trong Word, `Hình 3-1..3-4` dùng trường tự động `SEQ hình`, nhưng `Hình 3-5..3-27` lại bị **gõ tay bằng chữ thường**, dẫn tới 3 hình cuối Chương 3 (Trạng thái Booking, Trạng thái Phòng nhóm, Sơ đồ điều hướng) tiếp tục dùng `SEQ hình` bị **đánh lại số `Hình 3-5`, `Hình 3-6`, `Hình 3-7`** (trùng với UC-01 và UC-02!).
   - **Cách sửa trong Word:** Chuyển toàn bộ caption Hình Chương 3 sang cùng một kiểu đánh số liên tục `Hình 3-1` → `Hình 3-30`, tách riêng từng dòng cho các cặp đang bị dính liền:
     - `Hình 3-19` và `Hình 3-20` (đang dính thành 1 dòng `...thanh toánHình 3-20...`)
     - `Hình 3-21` và `Hình 3-22` (đang dính thành 1 dòng `...Google DriveHình 3-22...`)
     - `Hình 3-23` và `Hình 3-24` (đang dính thành 1 dòng `...(Quản trị viên)Hình 3-24...`)
     - Sửa lỗi thiếu khoảng trắng ở `Hình 3-14 Sơ đồ Sequence UC-05 –Đặt booking` → `– Đặt booking`.
   - Sửa tham chiếu sai trong đoạn văn mục **Ranh giới xử lý giữa backend và client** (dòng 201): `"được trình bày ở Bảng 3-12"` → cập nhật thành **`Bảng 3-17`** (sau khi đã chèn đủ 4 bảng đặc tả UC-07..UC-10).
   - Sau khi sửa xong, nhấn `Ctrl + A` rồi nhấn **`F9`** để Word tự động cập nhật lại **Mục lục**, **Danh mục Hình ảnh** và **Danh mục Bảng biểu**.

3. **Lỗi chính tả & Phụ lục:**
   - Mục **4.1.4** (dòng 252): `"Hiện thực cộng động và Chatbox"` → **`"Hiện thực cộng đồng và ChatBox"`**.
   - `Hình 4-4` (dòng 258): `"Giao diện Chatbox AI"` → **`"Giao diện ChatBox AI"`** (thống nhất chữ `B` hoa toàn bài).
   - Thống nhất viết **`SePay`** (sửa các chỗ viết `"Sepay"` ở Chương 1 & Chương 2).
   - **Phụ lục D (`Kiểm tra đạo văn`):** Chèn ảnh chụp/báo cáo kết quả kiểm tra đạo văn thực tế của trường.
   - **Phụ lục E (dòng 332):** Xóa dòng chữ mẫu **`"E…."`**.

---

### 2.7. Đề xuất sửa đổi chi tiết phần Use Case & Activity trong file Word (Mục 3.2 & 3.3)

Để phần diễn giải trong file Word khớp **100%** với 4 biểu đồ Use Case và 10 sơ đồ Activity Swimlane mới vẽ (tránh tình trạng hội đồng hỏi *"sơ đồ vẽ một đằng, văn bản giải thích một nẻo"*), cần cập nhật cụ thể các đoạn sau:

#### A. Đề xuất sửa phần thuyết minh 4 Biểu đồ Use Case (Mục 3.2.1 & 3.2.2)

1. **Mục 3.2.1 — Biểu đồ Use Case tổng quát (`Hình 3-1`):**
   - *Bổ sung đoạn diễn giải ngắn ngay trước `Hình 3-1`:*
     > Biểu đồ Use Case tổng quát (Hình 3-1) mô tả 3 tác nhân người dùng (`Khách truy cập`, `Khách hàng`, `Quản trị viên`) và 5 hệ thống ngoài thực tế (`Google / Facebook OAuth 2.0`, `LiveKit WebRTC`, `Google Drive API`, `Nhà cung cấp AI LLM`, `Cổng thanh toán SePay / ZaloPay`). Các thư viện xử lý ảnh phía trình duyệt (`MediaPipe`, `@imgly/background-removal`, phân tích pixel nhận diện slot) chạy bên trong ứng dụng Client theo quy tắc `BR-10`, do đó không được mô hình hóa là tác nhân hệ thống ngoài.
2. **Mục 3.2.2 — Đoạn giải thích `Hình 3-2` (Phân hệ chụp ảnh, hậu kỳ và cộng đồng):**
   - *Hiện tại (còn thiếu Chủ phòng, Video/GIF, Google Drive và Báo cáo vi phạm):* `"Phân hệ chụp ảnh, hậu kỳ và cộng đồng (Hình 3-2): các chức năng làm đẹp da, tách nền/thay nền là mở rộng (extend) của luồng chụp và chỉnh sửa ảnh; sticker/icon dựa trên kết quả tách nền; chủ phòng hoàn tất kết quả là mở rộng của chụp nhóm."`
   - *Đề xuất sửa thành:*
     > Phân hệ chụp ảnh, hậu kỳ và cộng đồng (Hình 3-2) làm rõ kế thừa vai trò `Chủ phòng (Host)` từ `Khách hàng (Customer)` cùng các quan hệ `«include»`/`«extend»`: luồng chụp ảnh đơn và tạo phòng chụp nhóm đều bao gồm (`«include»`) bước chọn bố cục & lọc Frame theo `Type Style`; các chức năng làm đẹp da (`MediaPipe`), tách nền/thay nền (`@imgly Web Worker`), quay Video/tạo GIF, xuất kết quả lên `Google Drive` và đăng bài lên cộng đồng đều là mở rộng (`«extend»`) của luồng hậu kỳ & lưu kết quả; riêng tạo sticker/icon bao gồm (`«include»`) kết quả tách nền. Ở luồng chụp nhóm (`LiveKit`), chỉnh sửa chung & hoàn tất kết quả là mở rộng của chụp nhóm đồng bộ; ở luồng cộng đồng, nhận thông báo realtime mở rộng từ các tương tác bài viết, đồng thời hỗ trợ báo cáo nội dung vi phạm (`content_reports`).
3. **Mục 3.2.2 — Đoạn giải thích `Hình 3-3` (Phân hệ AI ChatBox, booking và thanh toán):**
   - *Hiện tại (chưa nhắc gói thuê bao Subscription và hoàn tiền ở cả 2 phía):* `"Phân hệ AI ChatBox, booking và thanh toán (Hình 3-3): nhận gợi ý và yêu cầu chuyển admin là mở rộng của trò chuyện với ChatBox; thanh toán booking là bước bắt buộc sau khi gửi yêu cầu đặt lịch; quản trị viên cùng cập nhật trạng thái booking và hoàn tiền."`
   - *Đề xuất sửa thành:*
     > Phân hệ AI ChatBox, đặt lịch, gói thuê bao và thanh toán (Hình 3-3) có sự tham gia của 3 tác nhân người dùng (`Khách truy cập`, `Khách hàng`, `Quản trị viên`) và 2 hệ thống ngoài (`Nhà cung cấp AI LLM`, `SePay / ZaloPay`): nhận gợi ý tư thế/frame/caption và yêu cầu chuyển hỗ trợ sang quản trị viên là phần mở rộng (`«extend»`) của trò chuyện AI ChatBox; cả luồng đặt lịch sự kiện (`Booking`) lẫn đăng ký/nâng cấp gói thuê bao (`Subscription`) đều bao gồm (`«include»`) bước thanh toán trực tuyến qua QR & xác thực Webhook; việc tạo yêu cầu hoàn tiền mở rộng từ hành động hủy đơn đã thanh toán của khách hàng, và quản trị viên là người tiếp nhận phiên chat handoff, cập nhật tiến độ sự kiện và duyệt/từ chối hoàn tiền.
4. **Mục 3.2.2 — Đoạn giải thích `Hình 3-4` (Phân hệ quản trị):**
   - *Hiện tại (quá ngắn, chỉ nhắc Import Frame):* `"Phân hệ quản trị (Hình 3-4) gồm các chức năng chỉ dành cho quản trị viên. Import frame và nhận diện slot tự động là phần mở rộng của quản lý frame."`
   - *Đề xuất sửa thành:*
     > Phân hệ quản trị (Hình 3-4) nhóm các chức năng dành riêng cho `Quản trị viên` (bảo vệ bởi `JwtAuthGuard` và `RolesGuard`) thành 4 cụm: (1) Quản trị tài khoản, khách hàng và xuất dữ liệu CSV (`«extend»`); (2) Quản trị tài nguyên Photobooth gồm Frame, Type Style, Addons và gói Subscription, trong đó Import Frame & nhận diện slot tự động phía client là mở rộng (`«extend»`) của quản lý Frame; (3) Vận hành Booking, màn hình Booth sự kiện, duyệt hoàn tiền (`«extend»` của quản lý Booking) và tiếp nhận Chat Handoff; (4) Kiểm duyệt nội dung vi phạm, thống kê Dashboard, gửi thông báo Broadcast và dọn dẹp thư mục hết hạn trên `Google Drive API`.

#### B. Đề xuất sửa đồng bộ phần Activity & Đặc tả luồng cho từng UC (`UC-01` .. `UC-10`)

Khi thay 10 ảnh sơ đồ Activity Swimlane mới vào Word (`Hình 3-5`, `3-7`, `3-9`, `3-11`, `3-13`, `3-15`, `3-17`, `3-19`, `3-21`, `3-23`), cần bổ sung/chỉnh lại các chi tiết tương ứng trong bảng đặc tả để khớp chặt giữa sơ đồ Activity và bảng chữ:

| UC | Bảng trong Word | Điểm cần bổ sung / sửa lại trong bảng đặc tả để khớp Sơ đồ Activity mới |
|---|---|---|
| **UC-01** | `Bảng 3-6` | Ghi rõ nhánh **Khách truy cập (không lưu DB)** vs **Khách hàng (JWT lưu `chat_sessions`/`chat_messages`)**; nêu rõ chuỗi dự phòng 4 tầng `Groq → Gemini → OpenRouter → Local Expert Engine` và nhánh chờ khi không có Admin trực tuyến (`WAITING_ADMIN`). |
| **UC-02** | `Bảng 3-7` | Bổ sung bước **lọc Frame theo `Type Style`**, kiểm tra **khóa hạng gói (`required_tier` / `is_locked`)**, bổ sung nhánh lỗi `0 khuôn mặt` (MediaPipe), lỗi Web Worker tách nền (`@imgly`), tùy chọn lưu **Video/GIF**, và cơ chế thử lại khi upload Cloudflare R2 thất bại. |
| **UC-03** | `Bảng 3-8` | Bổ sung nhánh không nhận diện được slot tự động (chọn Preset hoặc vẽ Mask thủ công trên trình duyệt), bổ sung bước **kiểm tra độ trong suốt alpha tại tâm slot bằng `sharp`** ở Backend và tự động sinh **thumbnail WebP 480px** lưu R2. |
| **UC-04** | `Bảng 3-9` | Bổ sung rõ phân làn `Host` vs `Member`; thêm nhánh **mã phòng sai / quá hạn `lobby_expires_at` (`EXPIRED`)**, nhánh **lỗi cấp token/kết nối LiveKit**, vòng lặp đồng bộ từng slot (`COUNTDOWN ↔ CAPTURING`, lưu ảnh tạm trên Redis) và bước **Chỉnh sửa cộng tác (`Shared Edit`)** trước khi Host chốt lưu `COMPLETED`. |
| **UC-05** | `Bảng 3-10` | Bổ sung bước kiểm tra lịch trống (`check-availability`) và tính giá (`calculate-price`) trước khi tạo đơn; nêu rõ **giữ chỗ 15 phút** + `BookingScheduler` tự động chuyển `EXPIRED`/`CANCELLED`; bổ sung xác thực Webhook kèm khóa phân tán `RedisLockService`, và nhánh hủy đơn đã trả sinh `Refund (PENDING)` chờ Admin duyệt/từ chối. |
| **UC-06** | `Bảng 3-11` | **Bắt buộc bổ sung nhánh Đăng ký tài khoản mới bằng Email + mã OTP 6 số** (`POST /auth/register` → `MailService` → `POST /auth/verify-registration-otp`, cho phép gửi lại OTP khi hết hạn), bổ sung kiểm tra `isActive = false` (HTTP `401`), và nhánh Quên mật khẩu OTP. |
| **UC-07** | `Bảng 3-12` *(mới)* | Dùng bảng đã soạn sẵn ở Mục 2.4, đảm bảo thể hiện đủ 3 nhánh song hành như trong Activity: Đăng bài viết (kèm validate), Tương tác realtime (`/social` + `/notifications`), và Báo cáo vi phạm (`POST /content-reports`). |
| **UC-08** | `Bảng 3-13` *(mới)* | Dùng bảng đã soạn sẵn ở Mục 2.4, nhấn mạnh bước xem trước khấu trừ (`preview-checkout` — proration), polling `GET /subscriptions/orders/:id`, Webhook + `RedisLockService` và nhánh Hủy gia hạn / Khôi phục. |
| **UC-09** | `Bảng 3-14` *(mới)* | Dùng bảng đã soạn sẵn ở Mục 2.4, nhấn mạnh kiểm tra quyền (`403/400`), phản hồi bất đồng bộ `HTTP 202 Accepted`, vòng lặp tải tệp từ R2 sang Drive, áp dụng `shareMode` và nhánh `PARTIAL/FAILED` cho phép `retry`. |
| **UC-10** | `Bảng 3-15` *(mới)* | Dùng bảng đã soạn sẵn ở Mục 2.4, nhấn mạnh bước chặn quyền `Role.ADMIN` (`401/403`), tách rõ 2 nhánh hoạt động trên Admin Portal: **Xem Dashboard + Xuất CSV** và **Kiểm duyệt hàng đợi báo cáo + gửi thông báo cho tác giả**. |

---

## 3. Tổng hợp 30 sơ đồ đã phân tích và vẽ lại hoàn chỉnh (`docs/.XML_File/`)

Toàn bộ **30/30 file `.drawio`** trong `docs/.XML_File/` đã được rà soát, chuẩn hóa XML đơn tầng (khử sạch lỗi escape kép), đồng bộ URL API theo Backend thực tế và kiểm chứng tự động **0 lỗi XML, 0 nhánh cụt, 0 chồng chéo hình học**.

### 3.1. 4 Biểu đồ Use Case (Chuẩn UML 2.5, ranh giới hệ thống chính xác)

| File `.drawio` | Hình trong KLTN | Vấn đề ở bản cũ | Nâng cấp ở bản mới |
|---|---|---|---|
| `khbooth-usecase-tong-quat.drawio` | Hình 3-1 | Đặt nhầm `MediaPipe/ImgLy` thành tác nhân hệ thống ngoài (trái `BR-10`); thiếu `LiveKit`, thiếu `Chat Handoff` & `Duyệt hoàn tiền` ở Admin | Loại bỏ `MediaPipe/ImgLy` khỏi external actors (kèm ghi chú ranh giới `BR-10`), bổ sung đủ 5 hệ thống ngoài thực tế (`OAuth`, `LiveKit`, `Google Drive`, `AI LLM`, `SePay/ZaloPay`), 5 phân hệ đầy đủ và chú giải UML |
| `khbooth-usecase-3-2-chup-anh-hau-ky-cong-dong.drawio` | Hình 3-2 | Đặt `MediaPipe/ImgLy` ngoài hệ thống; thiếu tác nhân `Chủ phòng (Host)` kế thừa `Khách hàng`, thiếu `Báo cáo vi phạm` và quan hệ `include`/`extend` chi tiết | Thêm kế thừa `Host → Customer`, giữ đúng 2 hệ thống ngoài (`LiveKit`, `Google Drive`), bổ sung đủ 11 quan hệ `«include»`/`«extend»` khớp văn bản mục 3.2.2 |
| `khbooth-usecase-3-3-ai-booking-thanh-toan.drawio` | Hình 3-3 | Thiếu hoàn toàn tác nhân `Quản trị viên`, thiếu `Yêu cầu chuyển Admin`, `Gợi ý Pose/Frame/Caption`, `Duyệt hoàn tiền`, trái với chính mô tả mục 3.2.2 | Bổ sung đủ 3 tác nhân (`Guest`, `Customer`, `Admin`), đầy đủ luồng Handoff, Hoàn tiền, Booking, Subscription và 7 quan hệ `«include»`/`«extend»` |
| `khbooth-usecase-3-4-quan-tri.drawio` | Hình 3-4 | Đặt nhầm `AI Nhận diện Frame` làm hệ thống ngoài; thiếu `Duyệt hoàn tiền`, `Chat Handoff`, `Broadcast`, `Xuất CSV`, `Quản lý Drive` | Gỡ bỏ external actor sai, bổ sung `Google Drive API` cho dọn dẹp thư mục và đủ 4 nhóm chức năng quản trị theo `Bảng 3-2` |

### 3.2. 10 Sơ đồ Activity (Chuẩn UML Swimlane, đủ nhánh lỗi / timeout / retry)

| UC | File `.drawio` | Bản cũ (số nhánh quyết định) | Bản mới (Swimlanes / Quyết định) | Điểm nâng cấp chính |
|---|---|---:|---:|---|
| **UC-01** | `uc01-activity-chatbox.drawio` | 2 quyết định | **5 lanes / 5 quyết định** | Bổ sung nhánh Guest vs Đăng nhập JWT, chuỗi dự phòng `Groq → Gemini → OpenRouter → Local Expert Engine`, Admin online/offline |
| **UC-02** | `uc02-activity-chup-sua-anh.drawio` | 3 quyết định | **4 lanes / 6 quyết định** | Bổ sung lọc Type Style, kiểm tra khóa hạng gói (`is_locked`), từ chối camera, lỗi 0 khuôn mặt / lỗi Web Worker tách nền, retry upload R2 |
| **UC-03** | `uc03-activity-import-frame.drawio` | 3 quyết định | **4 lanes / 5 quyết định** | Bổ sung nhánh không phát hiện slot (Preset/Mask thủ công), kiểm tra `sharp` alpha tâm slot ở backend, sinh thumbnail WebP 480px, giữ dữ liệu khi lỗi |
| **UC-04** | `uc04-activity-chup-nhom.drawio` | 1 quyết định | **5 lanes / 5 quyết định** | Tách làn `Host`, `Member`, `Backend/Socket/Redis`, `LiveKit`, `R2/DB`; bổ sung lỗi mã phòng, lỗi LiveKit, hết hạn Lobby (`EXPIRED`), vòng lặp chụp từng slot |
| **UC-05** | `uc05-activity-booking-payment.drawio` | 2 quyết định | **4 lanes / 5 quyết định** | Đủ check lịch trống, giữ chỗ 15p + Scheduler `EXPIRED`/`CANCELLED`, xác thực chữ ký/số tiền Webhook (Redis lock), hủy đơn → Refund → Admin duyệt |
| **UC-06** | `uc06-activity-auth-oauth.drawio` | 2 quyết định | **4 lanes / 5 quyết định** | Bổ sung đầy đủ nhánh **Đăng ký Email + OTP** (gửi lại OTP khi sai/hết hạn), kiểm tra `isActive=false`, hủy OAuth |
| **UC-07** | `uc07-activity-social-post.drawio` | 1 quyết định | **4 lanes / 3 quyết định** | Tách rõ 3 luồng Đăng bài (kèm validate), Tương tác realtime (`/social` + `/notifications`), và Báo cáo vi phạm (`content-reports`) |
| **UC-08** | `uc08-activity-subscription.drawio` | 1 quyết định | **4 lanes / 4 quyết định** | Bổ sung `preview-checkout` (proration), xác nhận thanh toán, polling `orders/:id`, xác thực Webhook + Redis lock, nhánh Hủy gia hạn / Khôi phục |
| **UC-09** | `uc09-activity-drive-export.drawio` | 1 quyết định | **4 lanes / 3 quyết định** | Bổ sung kiểm tra quyền (`403/400`), xử lý bất đồng bộ `HTTP 202`, tải từ R2 lên Drive, áp dụng `shareMode`, xử lý `PARTIAL/FAILED` + `retry` |
| **UC-10** | `uc10-activity-moderation-dashboard.drawio` | 1 quyết định | **4 lanes / 4 quyết định** | Bổ sung kiểm tra `Role.ADMIN` (`401/403`), nhánh Dashboard (tổng hợp đa module + xuất CSV) và nhánh Kiểm duyệt (xem evidence, Ẩn/Xóa/Bỏ qua + thông báo tác giả) |

### 3.3. 10 Sơ đồ Sequence (Chuẩn UML BCE — Boundary / Control / Entity)

Tất cả 9 sơ đồ `uc02`–`uc10` đã được nâng cấp lên cùng chuẩn **UML BCE** chuyên sâu như `uc01-sequence-chatbox.drawio` (gồm ký hiệu `Actor`, `Boundary`, `Control`, `Entity`, `Activation Bar`, `alt`/`opt`/`loop`, API endpoint thật và thanh chú giải):

| UC | File `.drawio` | Bản cũ (lỗi chính) | Bản mới (UML BCE) |
|---|---|---|---|
| **UC-01** | `uc01-sequence-chatbox.drawio` | Đã đạt chuẩn UML BCE (41.4 KB, 11 lifelines, 4 fragments, 40 messages) | Giữ nguyên làm chuẩn mẫu cho 9 UC còn lại |
| **UC-02** | `uc02-sequence-chup-sua-anh.drawio` | Quá sơ lược, thiếu lọc Type Style, thiếu tier check và lỗi client/upload | **7 lifelines BCE, 4 fragments (`alt`/`opt`)**, đủ `GET /type-styles`, `GET /frames/aspect-ratio/:ratio`, MediaPipe/ImgLy client, `POST /photos` → R2 |
| **UC-03** | `uc03-sequence-import-frame.drawio` | Không có `alt`, thiếu kiểm tra `sharp` và thumbnail WebP | **7 lifelines BCE, 2 fragments (`alt`)**, đủ `SlotDetectorClient`, `FrameValidator (sharp)`, R2 thumbnail 480px, `POST /frames` |
| **UC-04** | `uc04-sequence-chup-nhom.drawio` | Không có `alt`/`loop`, thiếu LiveKit token, `room:time_sync`, Shared Edit | **8 lifelines BCE, 2 fragments (`alt`/`loop`)**, đủ `POST /rooms`, `/join`, `/livekit-token`, `/start-countdown`, vòng lặp `/captures` → Redis, `/shared-edit/finalize` → R2 |
| **UC-05** | `uc05-sequence-booking-payment.drawio` | Thiếu `check-availability`, `calculate-price`, `RedisLockService`, luồng Refund | **7 lifelines BCE, 3 fragments (`alt`)**, đủ báo giá, kiểm tra trống, Webhook + Redis lock, Scheduler 15p, hủy đơn & Admin duyệt Refund |
| **UC-06** | `uc06-sequence-auth-oauth.drawio` | Thiếu hoàn toàn luồng OTP đăng ký, thiếu kiểm tra `isActive` và hủy OAuth | **6 lifelines BCE, 3 fragments (`alt` lồng nhau)** cho Đăng ký OTP (`MailService`), Đăng nhập bcrypt/`isActive`, và OAuth 2.0 callback |
| **UC-07** | `uc07-sequence-social-post.drawio` | 0 fragment `alt`/`opt`, chạy thẳng 1 mạch | **6 lifelines BCE, 1 fragment `alt` 3 nhánh** (Đăng bài, Tương tác realtime `/social` + `/notifications`, Báo cáo `POST /content-reports`) |
| **UC-08** | `uc08-sequence-subscription.drawio` | Sai endpoint (`POST /subscriptions/subscribe` không tồn tại), 0 fragment | **6 lifelines BCE, 2 fragments (`alt`/`opt`)**, dùng đúng `preview-checkout`, `checkout`, `orders/:id`, `sepay-webhook` + Redis lock, `cancel`/`resume` |
| **UC-09** | `uc09-sequence-drive-export.drawio` | Sai payload (`sessionResultId`), thiếu R2, thiếu HTTP 202 async & retry | **6 lifelines BCE, 4 fragments (`alt`/`loop`/`opt`)**, dùng đúng `sourceType: room\|booking`, `202 Accepted`, vòng lặp R2 → Drive API, `share-mode`, `extend`, `retry` |
| **UC-10** | `uc10-sequence-moderation-dashboard.drawio` | Sai cả 2 endpoint (`/admin/dashboard-stats`, `/moderation/reports/:id`), 0 fragment | **7 lifelines BCE, 3 fragments (`alt`/`opt`)**, dùng đúng `RolesGuard`, nhóm API metrics thật, `/admin/moderation/queue`, `/evidence`, `PATCH /admin/moderation/:targetType/:targetId` |

### 3.4. 2 Biểu đồ Trạng thái (Chuẩn UML 2.5 State Machine — Bổ sung cho Mục 3.5)

Vẽ mới hoàn toàn để thay thế 2 dòng placeholder `[CHÈN HÌNH 3-13 TẠI ĐÂY]` và `[CHÈN HÌNH 3-14 TẠI ĐÂY]` trong khóa luận, bám sát toàn bộ enum và chuyển đổi trạng thái thực tế trong Backend:

| Vị trí trong KLTN | File `.drawio` | Thực thể / Enum đối chiếu | Nội dung chính |
|---|---|---|---|
| **Mục 3.5.1** *(thay `[CHÈN HÌNH 3-13 TẠI ĐÂY]`)* | `khbooth-state-3-13-booking-payment.drawio` | `BookingStatus`, `PaymentStatus`, `RefundStatus` (`bookings.service.ts`, `bookings-scheduler.service.ts`) | Đủ 6 trạng thái `PENDING_PAYMENT` → `CONFIRMED` → `IN_PROGRESS` → `COMPLETED`, nhánh hết hạn 15 phút (`EXPIRED`), nhánh hủy trước thanh toán (`CANCELLED`), và phân vùng lồng **Xử lý Hoàn tiền** (`Refund: PENDING` → `PROCESSED` / `REJECTED`) kèm ghi chú đồng bộ `PaymentStatus` & `RedisLockService` |
| **Mục 3.5.2** *(thay `[CHÈN HÌNH 3-14 TẠI ĐÂY]`)* | `khbooth-state-3-14-phong-chup-nhom.drawio` | `RoomStatus`, `ParticipantStatus`, `SharedDocumentStatus` (`rooms.service.ts`, `room.gateway.ts`) | Đủ 3 giai đoạn: Lobby (`SETUP` → `WAITING`), vòng lặp chụp đồng bộ (`COUNTDOWN ↔ CAPTURING` qua Socket.IO/LiveKit/Redis), hậu kỳ cộng tác (`SharedDocumentStatus.EDITING` → `COMPLETED` + ghi chú trung thực cho `POST_PRODUCTION` trong enum), và nhánh hết hạn phòng (`EXPIRED` thay cho `CLOSED`) |

### 3.5. 4 Sơ đồ Kiến trúc, ERD & Điều hướng đã vẽ lại hoàn chỉnh

| Vị trí trong KLTN | File `.drawio` | Vấn đề ở bản cũ | Nâng cấp ở bản mới |
|---|---|---|---|
| **Mục 3.3 — Kiến trúc tổng thể** | `khbooth-kien-truc-tong-the-3-5.drawio` | Thiếu `Mail Server (SMTP)`, thiếu `ZaloPay`, gộp chung `Google/Facebook OAuth` với `Google Drive API` thành 1 ô gây hiểu nhầm | Tách rõ 4 tầng (`Client SPA & AI BR-10`, `NestJS Modular Monolith + Gateways + Jobs`, `PostgreSQL/Redis/R2`, và **6 dịch vụ ngoài độc lập** gồm `LiveKit`, `Google/FB OAuth`, `AI LLM Failover`, `SePay/ZaloPay`, `Google Drive API v3`, `Mail SMTP`) kèm giao thức rõ ràng |
| **Mục 3.4 — ERD 1 (Tài khoản, Media, Phòng nhóm, Cộng đồng)** | `khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio` | `Report` gắn cứng `post_id`; thiếu `customers`, `registration_otps/password_resets`, `recordings/gifs`, `session_results`, `room_shared_documents`, `notification`; thiếu nối `Photo → Room` | Vẽ chuẩn **Crow's Foot** khớp 100% TypeORM entities: `accounts 1–1 customers`, `type_style 1–N frame`, `photo/recordings/gifs → session_results → posts`, `room 1–1 room_shared_documents`, `content_reports` đa hình (`target_type` + `target_id`), và `notification` |
| **Mục 3.4 — ERD 2 (ChatBox, Booking, Subscription, Thanh toán, Drive)** | `khbooth-erd-3-12-chat-booking-thanh-toan.drawio` | **Mâu thuẫn trực tiếp Mục 3.4.1:** gộp `frame_id` & `service_info` vào `Booking`; thiếu `booking_frame`, `booking_addon`, `addon`, `refund.payment_id`, `subscription_plan`, `user_subscription`, `drive_export`, `drive_export_item` | Tách đúng `booking_frame`, `booking_addon`, `addon` theo Mục 3.4.1 & code; bổ sung đầy đủ `payment` dùng chung cho `booking_id`/`subscription_id` (`sepay\|zalopay`), `refund` nối đủ `booking_id` + `payment_id` + `processed_by`, cặp `subscription_plan`/`user_subscription` và `drive_export`/`drive_export_item` |
| **Mục 3.6 — Sơ đồ điều hướng** | `khbooth-dieu-huong-3-15.drawio` | Quá sơ sài, nối tuần tự cứng `Capture → Social → Booking → Subscription`, thiếu luồng Chụp nhóm 6 bước, thiếu OTP, Booth toàn màn hình & nhiều trang Admin | Đối chiếu 100% `src/routes/index.tsx`: tách 3 phân vùng (`AuthLayout`, `PublicLayout/UserGuard` điều hướng tự do qua Navbar, `AdminLayout/AdminGuard` + màn hình `/admin/bookings/:id/booth` toàn màn hình), đủ luồng Chụp nhóm 6 màn hình và đủ 14 nhóm route Quản trị |

---

## 4. Hướng dẫn xuất ảnh & cập nhật nhanh vào file Word

1. Mở từng file `.drawio` trong `docs/.XML_File/` (đủ **30/30 file**) bằng **Draw.io Desktop** (hoặc extension **Draw.io Integration** trong VS Code / `app.diagrams.net`).
2. Chọn **File → Export as → PNG** với thiết lập **Zoom: 200%** (hoặc **300 DPI**), **Border Width: 12px**, nền trắng (`Transparent Background`: tắt) để khi in hoặc xem PDF không bị mờ chữ.
3. Thay thế ảnh tương ứng cho toàn bộ Chương 3 trong `049_DuongTheKhanh_PhamVanHinh_KLTN_Final.docx`:
   - `Hình 3-1` .. `Hình 3-4`: 4 biểu đồ Use Case (`khbooth-usecase-*.drawio`)
   - `Hình 3-5` .. `Hình 3-24`: 20 sơ đồ Activity & Sequence (`uc01..uc10-*.drawio`)
   - Kiến trúc tổng thể: `khbooth-kien-truc-tong-the-3-5.drawio`
   - 2 biểu đồ ERD: `khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio`, `khbooth-erd-3-12-chat-booking-thanh-toan.drawio`
   - 2 biểu đồ Trạng thái (thay thế và xóa 2 dòng `[CHÈN HÌNH 3-13/3-14 TẠI ĐÂY]`): `khbooth-state-3-13-booking-payment.drawio`, `khbooth-state-3-14-phong-chup-nhom.drawio`
   - Sơ đồ điều hướng: `khbooth-dieu-huong-3-15.drawio`
4. Chèn 4 bảng đặc tả `UC-07..UC-10` từ Mục 2.4, áp dụng các chỉnh sửa ở Mục 2.1–2.7 (đặc biệt phần thuyết minh Use Case & Activity ở Mục 2.7), sau đó nhấn **`Ctrl + A` → `F9`** trong Microsoft Word để đồng bộ lại toàn bộ số thứ tự Hình, Bảng và Mục lục.
