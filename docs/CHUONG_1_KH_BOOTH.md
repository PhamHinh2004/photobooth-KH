# Ch??ng 1: Gi?i thi?u

CHƯƠNG 1

GIỚI THIỆU

## 1.1. Tổng quan

Trong bối cảnh các hoạt động sự kiện ngày càng chú trọng đến trải nghiệm và khả năng lưu giữ khoảnh khắc, photobooth trở thành một hình thức chụp ảnh tương tác được sử dụng tại tiệc, chương trình và các buổi gặp gỡ. Bên cạnh việc tạo ra những bức ảnh lưu niệm, trải nghiệm photobooth hiện đại còn gắn với lựa chọn khung ảnh, xử lý và lưu trữ ảnh số, chia sẻ nội dung với cộng đồng, cũng như cung cấp dịch vụ chụp ảnh tại địa điểm tổ chức sự kiện.

Khi các hoạt động trên được thực hiện qua nhiều kênh và công cụ tách rời, người dùng có thể gặp khó khăn trong việc tìm frame phù hợp, lưu lại kết quả chụp, chia sẻ ảnh và theo dõi tương tác. Đối với dịch vụ photobooth sự kiện, việc tiếp nhận yêu cầu, trao đổi thời gian, kiểm tra lịch trống, báo giá và xác nhận thanh toán nếu xử lý thủ công cũng có thể làm tăng thao tác, gây thiếu nhất quán trong thông tin và khiến khách hàng khó theo dõi trạng thái đặt lịch. Đồng thời, đơn vị cung cấp dịch vụ cần một nơi tập trung để quản lý nội dung, người dùng và các nghiệp vụ vận hành liên quan.

Từ những nhu cầu đó, đề tài xây dựng hệ thống web KH BOOTH nhằm kết nối các hoạt động trải nghiệm photobooth trực tuyến với nghiệp vụ đặt dịch vụ photobooth sự kiện. Hệ thống hướng đến việc hỗ trợ khách hàng lựa chọn frame, chụp và lưu trữ ảnh, chia sẻ nội dung, tương tác theo thời gian thực, đồng thời thực hiện đặt lịch và theo dõi thanh toán; nhân viên và quản trị viên có các chức năng phù hợp để quản lý, hỗ trợ vận hành. Qua đó, đề tài tập trung vào việc tổ chức các nghiệp vụ trên một nền tảng thống nhất, giảm sự phân tán thông tin và cải thiện khả năng tiếp cận dịch vụ.

## 1.2. Mục tiêu đề tài

Mục tiêu tổng quát của đề tài là xây dựng hệ thống web KH BOOTH hỗ trợ trải nghiệm chụp ảnh photobooth, chia sẻ nội dung cộng đồng và quản lý việc đặt dịch vụ photobooth sự kiện theo các vai trò người dùng.

- Xây dựng các chức năng tài khoản và hồ sơ người dùng, bao gồm đăng ký, đăng nhập, xác thực và quản lý thông tin cá nhân.
- Hỗ trợ khách hàng lựa chọn frame, thực hiện chụp ảnh đơn hoặc chụp nhóm, lưu trữ và xem lại kết quả chụp.
- Cung cấp không gian chia sẻ ảnh sau khi chụp, cho phép người dùng xem bài đăng, thích, bình luận, lưu hoặc chia sẻ lại nội dung; hỗ trợ cập nhật tương tác theo thời gian thực.
- Hỗ trợ khách hàng tra cứu tình trạng khung giờ, ước tính chi phí, gửi yêu cầu đặt lịch, thanh toán trực tuyến và theo dõi trạng thái booking.
- Cung cấp chức năng cho nhân viên và quản trị viên để quản lý các đối tượng, nội dung và nghiệp vụ booking theo phạm vi quyền hạn.
- Tổ chức dữ liệu và các thành phần lưu trữ, kết nối dịch vụ cần thiết để hỗ trợ hoạt động của hệ thống web.
## 1.3. Phạm vi đề tài

Đối tượng sử dụng của hệ thống gồm khách truy cập có nhu cầu tìm hiểu dịch vụ, khách hàng có tài khoản muốn trải nghiệm chụp ảnh và đặt lịch, cùng nhân viên và quản trị viên tham gia hỗ trợ hoặc quản lý hoạt động của KH BOOTH. Đề tài không giới hạn người dùng theo giới tính hoặc ngành nghề; việc sử dụng các chức năng cụ thể phụ thuộc vào trạng thái đăng nhập và quyền được cấp.

Về phạm vi chức năng, hệ thống bao gồm quản lý tài khoản và hồ sơ; quản lý, lựa chọn frame; chụp ảnh đơn và chụp ảnh nhóm; lưu trữ, xem và chia sẻ kết quả; đăng bài và tương tác cộng đồng; hỗ trợ gợi ý qua chatbot; đặt lịch dịch vụ sự kiện, kiểm tra khung giờ, tính chi phí, thanh toán MoMo, theo dõi trạng thái booking và một số chức năng quản trị. Các chức năng quản lý được phân chia giữa khách hàng, nhân viên và quản trị viên.

Về công nghệ, ứng dụng sử dụng React, TypeScript và Vite cho giao diện; NestJS và TypeScript cho dịch vụ phía máy chủ; PostgreSQL trên Neon cùng TypeORM để quản lý dữ liệu; Cloudflare R2 để lưu trữ tệp. Socket.IO hỗ trợ trao đổi dữ liệu thời gian thực, Redis được sử dụng cho một số dữ liệu tạm, còn LiveKit hỗ trợ kết nối video trong trải nghiệm chụp nhóm. Hệ thống cũng tích hợp các dịch vụ bên ngoài phù hợp với nghiệp vụ, gồm MoMo cho thanh toán và Google/Facebook cho đăng nhập ngoài.

Phạm vi đề tài tập trung vào phát triển ứng dụng web và xử lý các nghiệp vụ số hóa liên quan. Đề tài không bao gồm phát triển ứng dụng di động native, chế tạo thiết bị photobooth, cung cấp hạ tầng mạng/video riêng thay cho dịch vụ chuyên dụng, hoặc tự động thực hiện các công việc vật lý như vận chuyển và lắp đặt thiết bị, điều phối nhân sự tại sự kiện. Các nghiệp vụ thực tế ngoài hệ thống vẫn cần được đơn vị cung cấp dịch vụ thực hiện.

## 1.4. Mô tả yêu cầu

KH BOOTH được tổ chức thành các nhóm chức năng phục vụ trải nghiệm photobooth, tương tác cộng đồng, đặt lịch dịch vụ và quản trị. Người dùng truy cập các chức năng theo vai trò; những nghiệp vụ liên quan đến dữ liệu cá nhân, đăng nội dung, đặt lịch hoặc xử lý vận hành yêu cầu xác thực và kiểm tra quyền phù hợp.

### 1.4.1. Các chức năng chung

Hệ thống cung cấp các chức năng nền tảng gồm đăng ký, đăng nhập, xác thực tài khoản, quản lý hồ sơ và phân quyền truy cập. Người dùng có thể duyệt thông tin được công khai; các chức năng thao tác lên dữ liệu cá nhân yêu cầu tài khoản hợp lệ. Dữ liệu nghiệp vụ được lưu trữ tập trung; ảnh và các tệp liên quan được quản lý qua dịch vụ lưu trữ. Một số thay đổi về bài đăng và tương tác được cập nhật theo thời gian thực. Hệ thống cung cấp thông tin cần thiết để người dùng theo dõi trạng thái tài khoản, ảnh và booking.

### 1.4.2. Khách truy cập và khách hàng

#### Khách truy cập

Khách truy cập có thể tìm hiểu thông tin hệ thống, xem các nội dung hoặc frame được công khai, tham khảo dịch vụ và thực hiện đăng ký hoặc đăng nhập. Khách truy cập chưa xác thực không được thực hiện các nghiệp vụ cần gắn với tài khoản như tạo booking, đăng bài hoặc quản lý lịch sử ảnh.

#### Khách hàng có tài khoản

Khách hàng có thể cập nhật thông tin hồ sơ và sử dụng các chức năng chụp ảnh. Ở trải nghiệm chụp đơn, khách hàng lựa chọn frame, chụp, xem kết quả và lưu ảnh vào lịch sử. Ở trải nghiệm chụp nhóm, người tạo phòng có thể mời người tham gia bằng thông tin phòng, đồng bộ phiên chụp và hoàn tất kết quả; hệ thống lưu kết quả theo luồng xử lý của phòng.

Sau khi chụp, khách hàng có thể đăng ảnh kèm nội dung lên khu vực cộng đồng, xem bài đăng, thích, bình luận, lưu hoặc chia sẻ lại bài viết; một số cập nhật được phản ánh theo thời gian thực. Hệ thống còn hỗ trợ chatbot đưa ra gợi ý liên quan đến tạo dáng, frame hoặc nội dung chú thích, cùng với các chức năng xem ảnh và lịch sử hoạt động của tài khoản.

Đối với dịch vụ sự kiện, khách hàng có thể kiểm tra khung giờ, tham khảo chi phí, lựa chọn thông tin dịch vụ và gửi yêu cầu đặt lịch. Sau khi tạo booking, khách hàng thực hiện thanh toán qua MoMo, xem trạng thái và thông tin đơn, lấy lại thông tin thanh toán khi phù hợp hoặc gửi yêu cầu hủy theo chính sách áp dụng.

### 1.4.3. Nhân viên và quản trị viên

#### Nhân viên

Nhân viên được hỗ trợ theo dõi các booking cần xử lý và cập nhật trạng thái nghiệp vụ của sự kiện, chẳng hạn tiến độ thực hiện hoặc tình trạng bàn giao thông tin/album. Quyền của nhân viên tập trung vào các tác vụ vận hành được phân công; các thao tác quản trị hệ thống hoặc xử lý hoàn tiền được giới hạn theo phân quyền.

#### Quản trị viên

Quản trị viên có thể quản lý tài khoản và vai trò, quản lý frame và các dữ liệu nội dung cần thiết, theo dõi booking trên toàn hệ thống và hỗ trợ công tác vận hành. Ngoài các tác vụ mà nhân viên được cấp quyền, quản trị viên có thể xem và xử lý các yêu cầu hoàn tiền theo quy trình. Việc phân quyền nhằm giới hạn thao tác phù hợp với trách nhiệm của từng nhóm người dùng.

Bảng 1.1. Tương quan giữa vai trò người dùng và nhóm chức năng

Các nhóm chức năng trên là cơ sở để tiếp tục trình bày cơ sở lý thuyết, phân tích yêu cầu và thiết kế giải pháp ở những chương tiếp theo. Chương 2 sẽ giới thiệu các kiến thức và công nghệ được vận dụng trong quá trình xây dựng hệ thống KH BOOTH.

| Vai trò | Nhóm chức năng chính | Ghi chú quyền truy cập |
| --- | --- | --- |
| Khách truy cập | Xem thông tin, frame và nội dung được công khai; đăng ký, đăng nhập; xem thông tin dịch vụ và khung giờ. | Chỉ sử dụng chức năng công khai; cần đăng nhập để thực hiện nghiệp vụ gắn với tài khoản. |
| Khách hàng | Quản lý hồ sơ; chụp ảnh đơn/nhóm; xem, lưu và chia sẻ kết quả; đăng bài, thích, bình luận, lưu/chia sẻ lại; dùng chatbot; đặt lịch, thanh toán và theo dõi đơn. | Chỉ quản lý dữ liệu, ảnh và booking thuộc tài khoản của mình; một số chức năng yêu cầu xác thực. |
| Nhân viên | Theo dõi, xử lý booking được phân quyền; cập nhật trạng thái sự kiện và thông tin bàn giao liên quan. | Thực hiện nghiệp vụ vận hành theo quyền; không mặc nhiên có quyền quản trị toàn hệ thống. |
| Quản trị viên | Quản lý tài khoản/quyền; frame và nội dung; booking; xem và xử lý yêu cầu hoàn tiền; quản trị dữ liệu nghiệp vụ. | Có quyền quản trị cao hơn nhân viên; thao tác vẫn tuân theo quy tắc phân quyền. |
