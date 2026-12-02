# Tổng hợp thay đổi luồng chụp đơn

Tài liệu bàn giao các cập nhật UI/UX của luồng **chụp đơn** để đối chiếu khi đồng bộ sang **chụp nhóm**. Phạm vi bao gồm chọn gói, chọn frame, chụp, xem lại, hậu kỳ và màn kết quả; đây là tài liệu tham chiếu UI/UX, không phải yêu cầu sao chép nguyên component hoặc state của chụp đơn sang chụp nhóm.

## Mục tiêu xuyên suốt

- Giữ ngôn ngữ giao diện hiện tại, chỉ tinh chỉnh bố cục và thao tác theo từng màn hình; không thay đổi luồng nghiệp vụ chụp/xuất ảnh.
- Font giao diện của luồng chụp đơn là Arial, đồng nhất xuyên suốt sáu bước và trên desktop/mobile; preview chữ/sticker trong bước hậu kỳ vẫn dùng font người dùng đã chọn.
- Responsive là yêu cầu bắt buộc: không để CTA bị che, phần xem trước bị cắt, hoặc nội dung chính buộc người dùng cuộn toàn trang để tìm thao tác.
- Khi dữ liệu frame quyết định bố cục, dùng đúng số cột/hàng hoặc hình học slot; không suy luận bố cục chỉ từ tổng số ảnh.

## Các cập nhật theo bước

### Bước 1 — Chọn kích thước/gói ảnh

- Tiêu đề dùng kiểu tiêu đề chung `solo-capture-step-title`.
- Thanh hành động nổi phía dưới được bố trí hai hàng trên màn hình nhỏ: thông tin lựa chọn ở hàng trên, nút quay lại/tiếp tục ở hàng dưới; trên màn hình lớn trở lại một hàng ngang.
- CTA mobile có nhãn ngắn, kích thước chạm đủ lớn; phần đệm cuối trang tăng để nội dung không bị thanh cố định che.
- Nhãn phụ đầu trang có thể ẩn khi giá trị rỗng.

### Bước 2 — Chọn frame

- Tiêu đề dùng cùng kiểu tiêu đề Arial.
- Danh sách frame hiển thị hai cột trên mobile và ba cột ở màn hình lớn; ảnh xem trước có vùng cao cố định theo breakpoint, dùng `object-contain` để không kéo méo frame.
- Tên/mã frame được phép rút gọn để không làm tràn thẻ.
- Thanh điều hướng dưới cùng theo cùng nguyên tắc responsive với bước 1: nội dung không bị che và CTA mobile ngắn gọn.

### Bước 3 — Chụp ảnh

- Bố cục tiến trình ảnh lấy số cột từ các slot cùng hàng trong `layout_config`; số hàng lấy từ tọa độ slot. Điều này giữ đúng hướng frame, ví dụ 2×3 vẫn là 2 cột × 3 hàng, không đảo thành 3×2.
- Webcam preview giữ tỉ lệ 4:3 và giới hạn tối đa 640px trên màn hình lớn.
- Nút bắt đầu chụp trên mobile nằm ngay dưới preview, không phủ lên khung camera để không che khuôn mặt/biểu cảm; CTA desktop nằm trong cột điều khiển. Nút bị vô hiệu hóa khi camera chưa sẵn sàng.
- Hai chỉ báo REC BTS và ô ảnh hiện tại xếp thành hai hàng dọc, cùng căn trái trên mobile để tránh đè nhau hoặc vướng nút tròn nổi.
- Thẻ mẹo chụp và trạng thái webcam được thiết kế lại thành các thẻ thông tin gọn; tên thiết bị dài được rút gọn và trạng thái kết nối hiển thị riêng.
- Nhãn “GÓC 4:3 CHUẨN KOREA” đã bỏ.
- Bố cục tiến trình ảnh dựa trên vị trí slot thực tế: 1×4 hiển thị một cột bốn ô; 4×2 canh giữa nội dung trong từng ô; các frame 2×3/3×2 giữ đúng hướng hàng-cột. Frame dài và một cột có giới hạn chiều rộng preview riêng.
- Với frame/layout mới hoặc không chuẩn, tiếp tục dựa trên tọa độ slot thay vì suy luận bố cục chỉ từ tổng số ảnh.

### Bước 4 — Kiểm tra ảnh

- `ReviewScreen` nhận frame đang chọn từ `CapturePage`, rồi tạo lưới theo frame thay vì mặc định lưới 2×2.
- Frame chuẩn dạng `cột x hàng` dùng trực tiếp hai chiều này. Với frame không chuẩn, bố cục được suy ra từ tọa độ `x/y` của slot.
- Thẻ ảnh giữ tỷ lệ vuông, cùng kích thước trong lưới; gallery có giới hạn chiều rộng phù hợp số cột để ảnh không quá lớn trên desktop.
- Mobile cho phép cuộn toàn trang qua đủ ảnh và có khoảng đệm dưới để thanh hành động cố định không che ảnh cuối.
- Mobile chỉ hiển thị dấu tích trạng thái, ẩn chữ “Đã chụp”; nhấn vào ảnh để chụp lại.
- Thanh “Chụp lại toàn bộ” / “Ảnh đã đẹp! Sang hậu kỳ” xếp dọc trên mobile để không chồng lấn.
- Các nhãn trang trí không cần thiết trên màn này đã được bỏ.

### Bước 5 — Hậu kỳ

- Tiêu đề bước 5 dùng `solo-capture-step-title` và Arial trực tiếp để tránh style gradient làm tiêu đề lệch font so với các bước trước.
- Các công cụ được trình bày thành năm mục thu gọn/mở rộng, giúp người dùng nhận ra các tính năng nhưng không phải nhìn thấy toàn bộ biểu mẫu cùng lúc:
  1. Chọn Filter Màu Ảnh
  2. Làm sáng & mịn da (chỉ chụp đơn; cường độ 0–100, mặc định tắt; nhận diện mặt và xử lý ảnh cục bộ trên thiết bị, giảm nhẹ khuyết điểm nhỏ)
  3. Tách nền & nền ảnh từng slot
  4. Kho Icon & Sticker
  5. Tạo chữ kỷ niệm
- Mục tách nền vẫn hiển thị khi không áp dụng, kèm giải thích; nội dung thao tác chỉ hiển thị trong trường hợp hỗ trợ.
- Danh sách icon có vùng cuộn dọc riêng bên trong mục Kho Icon & Sticker; giới hạn chiều cao theo `min(18rem, 55vh)`, hỗ trợ cuộn cảm ứng và không chiếm chiều cao vô hạn của trang.
- Icon mặc định được tải theo collection của Iconify, tạo data URL SVG để tái sử dụng; một số tên icon sai được thay bằng ID đã xác minh. Khi lỗi tải, giao diện báo lỗi và có thao tác thử lại.
- Preview frame có bốn tay nắm đổi kích thước. Kéo góc thay đổi kích thước theo tỷ lệ, giữ mép trên cố định; vùng preview tự tăng chiều cao để ảnh không bị cắt. Có nút “Vừa khung”.
- Zoom chỉ tác động đến phần trình bày preview; không thay đổi kích thước canvas xuất ảnh. Kéo sticker và điều khiển sticker vẫn là thao tác riêng.
- Font UI dùng Arial; các mẫu chữ trong font picker và preview sticker giữ font mà người dùng chọn để thể hiện đúng kiểu chữ khi xuất ảnh.
- Nhãn “Y2K Sticker & Filter Studio” đã được bỏ.

### Bước 6 — Kết quả

- Màn kết quả, trạng thái đang tải và lỗi tải tiếp tục nằm trong luồng `CapturePage`, kế thừa font Arial từ phần tử gốc.
- Các media đã lưu (ảnh, GIF, video hậu trường) hiển thị theo lưới responsive; thao tác “Chụp lượt mới” và chia sẻ xếp dọc trên mobile, ngang trên màn hình lớn.
- Đây chủ yếu là đảm bảo tính nhất quán typography/responsive trong luồng hiện tại, không phải một redesign độc lập của màn kết quả.

## Điểm vào và file tham chiếu

- Luồng và truyền frame giữa các bước: [`CapturePage.tsx`](./Front-end/photobooth-frontend/src/pages/capture/CapturePage.tsx)
- CSS dùng chung cho typography của luồng chụp đơn: [`CapturePage.css`](./Front-end/photobooth-frontend/src/pages/capture/CapturePage.css)
- Bước 1: [`PackageSelector.tsx`](./Front-end/photobooth-frontend/src/components/capture/step1/PackageSelector.tsx)
- Bước 2: [`FrameSelector.tsx`](./Front-end/photobooth-frontend/src/components/capture/step2/FrameSelector.tsx)
- Bước 3: [`CameraCapture.tsx`](./Front-end/photobooth-frontend/src/components/capture/step3/CameraCapture.tsx)
- Bước 4: [`ReviewScreen.tsx`](./Front-end/photobooth-frontend/src/components/capture/step4/ReviewScreen.tsx), [`ReviewScreen.css`](./Front-end/photobooth-frontend/src/components/capture/step4/ReviewScreen.css)
- Bước 5: [`FilterScreen.tsx`](./Front-end/photobooth-frontend/src/components/capture/step5/FilterScreen.tsx), canvas composition trong [`PhotoComposer.tsx`](./Front-end/photobooth-frontend/src/components/capture/PhotoComposer.tsx)
- Màn kết quả bước 6, trạng thái tải lên và modal chia sẻ: phần render cuối trong [`CapturePage.tsx`](./Front-end/photobooth-frontend/src/pages/capture/CapturePage.tsx)

## Hướng dẫn đồng bộ sang chụp nhóm

1. Áp dụng cùng quy tắc font Arial cho toàn bộ text giao diện của luồng nhóm; giữ nguyên font do người dùng chọn ở mẫu chữ/sticker.
2. Tái sử dụng nguyên tắc responsive của các thanh CTA và khoảng đệm dưới; với CTA chính của mobile, ưu tiên đặt ngay gần nội dung camera nhưng ngoài vùng preview để không che mặt/biểu cảm. Kiểm tra lại số nút, trạng thái và vị trí chatbox riêng của luồng nhóm.
3. Với preview ảnh, lấy bố cục từ frame/slot thực tế của nhóm. Không giả định `photos.length` đủ để xác định số cột; frame dài và frame không chuẩn phải giữ nguyên tọa độ/layout slot.
4. Chỉ tạo thao tác chụp lại ở những ảnh/slot nhóm có thể chụp lại theo nghiệp vụ nhóm; không mang nguyên callback/state chụp lại từng ảnh từ solo nếu group flow không hỗ trợ.
5. Có thể dùng lại UI accordion bốn mục ở bước hậu kỳ. Tách riêng trạng thái filter, tách nền từng slot, sticker/text và dữ liệu ảnh nhóm; không chia sẻ state theo index nếu cấu trúc slot nhóm khác.
6. Giữ scroll danh sách icon bên trong đúng mục accordion, không để lưới icon nở toàn chiều cao trang. Xác nhận thực tế trên mobile bằng thao tác kéo trong vùng lưới và trên desktop bằng wheel/trackpad.
7. Cơ chế zoom preview không được thay đổi canvas hoặc đầu ra export. Bảo đảm tương tác phóng/thu không cướp thao tác kéo/chỉnh sticker.
8. Sau khi tích hợp, kiểm tra tối thiểu viewport mobile hẹp, desktop, frame vuông, frame dọc dài, frame ngang và frame có slot không đều; xác nhận CTA, scroll, ảnh cuối và thao tác sticker không bị che.

## Phạm vi kiểm tra gần nhất

- `pnpm build` trong `Front-end/photobooth-frontend` đã thành công sau các cập nhật giao diện liên quan.
- Oxlint đã ghi nhận các cảnh báo hook/purity trong `CameraCapture.tsx` và `FilterScreen.tsx`; đây không phải lỗi build và không phải mục tiêu của các thay đổi UI/UX được tổng hợp ở đây.
- Chưa xác minh trực quan trên thiết bị thật trong lần tổng hợp này; khi tích hợp sang nhóm, cần kiểm tra trực tiếp trên viewport mobile hẹp và desktop.
- Diff hiện tại của repository còn chứa thay đổi ngoài phạm vi chụp đơn (ví dụ trang chủ/đăng nhập/layout và manifest). Không đưa các thay đổi đó sang chụp nhóm nếu không có yêu cầu riêng.
