# Đặc tả: Tặng gói thành viên 7 ngày cho bài viết Top 3

## 1. Mục tiêu

Khi một bài viết lần đầu đạt thứ hạng Top 1, 2 hoặc 3 trong bảng **Đang thịnh hành**, chủ bài được tặng quyền lợi thành viên KH Plus trong 7 ngày. Quyền lợi đã được cấp vẫn có hiệu lực đủ 7 ngày kể cả khi bài viết rớt khỏi Top 3 sau đó.

Đây là đặc tả nghiệp vụ cho cơ chế thưởng. Không thay đổi cách tính điểm hoặc xếp hạng thịnh hành hiện có, và không coi việc chỉ đạt một ngưỡng điểm mà chưa được xếp hạng Top 3 là đủ điều kiện nhận thưởng.

## 2. Hiện trạng gói thành viên

Backend hiện khai báo bốn gói trong `SubscriptionsService`:

| Mã gói | Tên hiển thị hiện tại | Hạng | Thời hạn |
|---|---|---|---:|
| `PLUS_7D` | KH Plus • Pass Tuần (7 Ngày) | Plus | 7 ngày |
| `PLUS_30D` | KH Plus • Gói Tháng | Plus | 30 ngày |
| `PRO_30D` | KH Pro • Gói Tháng VIP | Pro | 30 ngày |
| `PRO_365D` | KH Pro • Gói Năm (Tiết kiệm 33%) | Pro | 365 ngày |

Gói phù hợp với phần thưởng được mô tả trong yêu cầu là `PLUS_7D`. Dùng mã gói làm định danh thay vì tạo thêm một gói 7 ngày khác. Tên, giá và quyền lợi cụ thể vẫn lấy từ cấu hình gói hiện có.

## 3. Thuật ngữ và điều kiện

- **Top 3**: bài có `trend_rank` bằng 1, 2 hoặc 3 trong kết quả xếp hạng hợp lệ tại thời điểm hệ thống xét thưởng.
- **Chủ bài**: tài khoản sở hữu bài viết đủ điều kiện.
- **Lần đạt Top 3 đầu tiên của bài**: lần đầu bài có thứ hạng từ 1 đến 3 và được hệ thống ghi nhận thành công. Việc bài tiếp tục ở Top 3 hoặc thay đổi thứ hạng giữa các vị trí 1–3 không tạo thêm phần thưởng cho cùng bài.
- Chỉ bài viết đang được công khai và đủ điều kiện xuất hiện trong bảng thịnh hành mới được xét thưởng. Bài bị ẩn, xóa hoặc không đủ điều kiện không phát sinh thưởng mới.

## 4. Yêu cầu nghiệp vụ

1. Khi bài lần đầu được xếp hạng Top 1, 2 hoặc 3, hệ thống cấp cho chủ bài phần thưởng tương đương gói `PLUS_7D`.
2. Thời hạn bắt đầu từ thời điểm phần thưởng được cấp thành công; quyền lợi kết thúc sau đúng 7 ngày theo thời gian hệ thống (`current_period_start` và `current_period_end`).
3. Nếu bài rớt khỏi Top 3 trong thời hạn này, không thu hồi, rút ngắn hoặc tạm dừng quyền lợi đã cấp.
4. Thay đổi thứ hạng bên trong Top 3 không cấp lại hoặc gia hạn phần thưởng.
5. Việc xét thưởng phải có tính idempotent: chạy lại bộ tính hạng, xử lý lại event hoặc retry request không được cấp thưởng trùng cho cùng một bài đạt Top 3.
6. Ghi nhận bài đủ điều kiện và cấp quyền lợi phải an toàn khi xử lý đồng thời. Lỗi cấp gói cần được ghi nhận để có thể retry; không đánh dấu đã thưởng thành công nếu entitlement chưa được tạo.
7. Chủ bài nhận thông báo trong ứng dụng khi được thưởng; nội dung nêu tên gói, thời hạn 7 ngày và thời điểm hết hạn. Gửi thông báo không được làm phát sinh thêm gói hoặc thay đổi hạn sử dụng.
8. Khi hết 7 ngày, quyền lợi Plus hết hiệu lực theo cơ chế hết hạn subscription hiện có.

## 5. Quy tắc cấp thưởng cần triển khai

- Ghi một bản ghi thưởng riêng có tối thiểu: `post_id`, `account_id`, `plan_code`, thời điểm đạt điều kiện, thời điểm cấp, thời điểm hết hạn và trạng thái xử lý. Tạo ràng buộc duy nhất cho `post_id`/loại thưởng để chống cấp lặp.
- Tạo entitlement theo gói `PLUS_7D`, `tier = plus`, `status = active`, với chu kỳ 7 ngày. Phần thưởng không phải giao dịch thanh toán; không tạo payment thành công giả.
- Dùng `trend_rank`/kết quả xếp hạng từ backend làm nguồn sự thật; frontend không tự xác định bài đủ điều kiện hay tự cấp gói.
- Nếu cấp thưởng và lưu trạng thái thưởng được xử lý qua job/event, cần bảo đảm retry idempotent và không mất phần thưởng khi tiến trình dừng giữa chừng.
- Thay đổi rank sau khi cấp thưởng không được sửa thời điểm hết hạn đã lưu.

## 6. Trường hợp tài khoản đã có gói

Hệ thống hiện giới hạn mỗi tài khoản có tối đa một subscription `active`. Do đó cần chốt quy tắc trước khi triển khai:

- Nếu tài khoản chưa có gói active: kích hoạt `PLUS_7D` ngay sau khi đạt Top 3.
- Nếu tài khoản đang có gói Plus hoặc Pro còn hiệu lực: cần xác định phần thưởng được cộng nối sau hạn hiện tại, lưu chờ, hay không cấp.
- Nếu tài khoản nhận thưởng từ nhiều bài trong khi phần thưởng trước còn hạn: cần xác định các lần thưởng có cộng dồn thời hạn hay chỉ tạo một kỳ hạn.

**Đề xuất mặc định để product xác nhận:** không ghi đè một gói Pro đang hoạt động; cộng dồn thời hạn thưởng Plus theo thứ tự sau kỳ hạn Plus hiện tại. Mỗi bài chỉ tạo một phần thưởng; bài được tính lại hoặc rớt rồi quay lại Top 3 không tạo phần thưởng mới.

## 7. Thông báo và giao diện

- Hiển thị thông báo thưởng trong trung tâm thông báo của tài khoản.
- Có thể hiển thị trạng thái phần thưởng trong hồ sơ/gói thành viên: hạng Plus, nguồn thưởng từ bài viết, thời điểm bắt đầu và thời điểm hết hạn.
- Bài rời Top 3 vẫn giữ lịch sử đã nhận thưởng; không cần tiếp tục xuất hiện trong danh sách Top 3 để quyền lợi có hiệu lực.
- Không hiển thị thông báo thưởng nếu chỉ đổi vị trí giữa Top 1–3.

## 8. Tiêu chí nghiệm thu

- Bài được xếp Top 1, 2 hoặc 3 lần đầu → chủ bài nhận đúng một phần thưởng `PLUS_7D`.
- Chạy lại quy trình tính rank hoặc gửi lại cùng một event → không có subscription/thông báo thưởng trùng.
- Bài rớt khỏi Top 3 sau khi được thưởng → gói vẫn có hiệu lực đến hạn đã ghi nhận.
- Bài chuyển từ Top 1 sang Top 2 hoặc Top 3 → không cấp thêm gói và không thay đổi hạn.
- Bài chưa vào Top 3, bị ẩn hoặc bị loại khỏi bảng xếp hạng → không được cấp thưởng mới.
- Hết kỳ hạn 7 ngày → hạng Plus kết thúc theo scheduler/logic hết hạn subscription hiện có.
- Tài khoản đã có gói hoặc nhận nhiều phần thưởng được xử lý theo quy tắc đã được product xác nhận, không vi phạm giới hạn một gói active.

## 9. Câu hỏi cần product xác nhận

1. Top 3 được xét trên bảng thịnh hành chung hay theo một bộ lọc/khoảng thời gian cụ thể?
2. Phần thưởng được cộng nối khi người dùng đang có gói Plus/Pro, hay chỉ được cấp khi chưa có gói?
3. Nhiều bài của cùng một tài khoản đạt Top 3 có cộng dồn thời hạn không?
4. Một bài có được nhận lại phần thưởng nếu rời Top 3 rồi vào lại sau này không? Đề xuất: mỗi bài chỉ nhận một lần.
5. Có cần thông báo riêng khi gói sắp hết hạn không, hay giữ nguyên hành vi thông báo hiện có của subscription?

## 10. Tham chiếu codebase

- Danh sách gói và thời hạn: `Back-end/photobooth-backend/src/modules/subscriptions/subscriptions.service.ts`.
- Mô hình gói: `Back-end/photobooth-backend/src/modules/subscriptions/entities/subscription-plan.entity.ts`.
- Mô hình subscription và giới hạn một gói active: `Back-end/photobooth-backend/src/modules/subscriptions/entities/user-subscription.entity.ts`.
- Quy tắc xếp hạng thịnh hành: [`trending-review-posts-spec.md`](trending-review-posts-spec.md).
