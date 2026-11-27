# Đặc tả: Mic thoại trong phòng chụp nhóm

## 1. Mục tiêu

Cho phép thành viên trao đổi bằng giọng nói trong phòng chụp nhóm qua audio của LiveKit, với thời điểm duy trì/tắt mic phù hợp theo chính sách chỉnh sửa ảnh:

| Tên hiển thị | `edit_policy` hiện có | Cách chỉnh sửa |
|---|---|---|
| Chỉ trưởng nhóm chỉnh sửa | `host_only` | Chỉ host tạo kết quả nhóm |
| Mỗi người tự chỉnh sửa | `all_participants` | Mỗi participant lưu phiên bản riêng |
| Chỉnh sửa chung | `collaborative` | Cả nhóm thao tác trên một canvas chung |

Phạm vi tài liệu là voice chat/audio microphone. Không thay đổi quyền chỉnh sửa ảnh, luồng chụp, video camera hoặc quy tắc lưu kết quả hiện tại.

## 2. Nguyên tắc chung

1. Voice chat dùng audio track của LiveKit; không xây dựng đường truyền âm thanh riêng.
2. Người dùng được hỏi/cấp quyền microphone theo cơ chế của trình duyệt và thiết bị. Không tự bật microphone khi chưa có quyền.
3. Mỗi thành viên có nút bật/tắt mic riêng và trạng thái hiển thị rõ: đang bật, đang tắt, chưa cấp quyền hoặc lỗi kết nối.
4. Tắt mic chỉ ngừng publish audio track; không được tắt camera hoặc rời phòng LiveKit nếu trải nghiệm chụp/video vẫn cần kết nối.
5. Trạng thái mic của một người không được tự ý bật lại do đổi trang, nhận event đồng bộ, reconnect hoặc chuyển bước.
6. Thời điểm voice bắt đầu chung cho các chế độ: thành viên vào phòng chờ và kết nối LiveKit thành công. Nếu người dùng vào phòng sau, voice bắt đầu khi người đó kết nối.
7. Voice không thay đổi edit policy; backend tiếp tục là nguồn sự thật cho `edit_policy`, trạng thái phòng và trạng thái chỉnh sửa.

## 3. Vòng đời voice theo chế độ

### 3.1 Chỉ trưởng nhóm chỉnh sửa (`host_only`)

- Khi thành viên vào phòng chờ và kết nối LiveKit, giao diện cho phép bật mic để trò chuyện.
- Voice tiếp tục khả dụng khi cả nhóm chuyển từ phòng chờ sang buồng chụp.
- Sau khi chụp xong, thành viên có thể tắt mic; tắt voice không làm mất ảnh hoặc ngăn host hoàn tất kết quả.
- Từng thành viên vẫn có quyền tắt mic sớm bất kỳ lúc nào.
- Host là người chỉnh sửa/kết thúc kết quả theo chính sách `host_only`; thao tác chỉnh sửa không bật lại mic của thành viên đã tắt.

### 3.2 Mỗi người tự chỉnh sửa (`all_participants`)

- Voice bắt đầu khi vào phòng chờ và tiếp tục trong buồng chụp.
- Vòng đời voice giống chế độ chỉ trưởng nhóm chỉnh sửa: sau khi chụp xong, thành viên có thể tắt mic; việc mỗi người chỉnh sửa phiên bản riêng không tự bật lại mic.
- Thành viên có thể tắt mic sớm hoặc rời phòng mà không làm mất quyền chỉnh sửa/lưu phiên bản riêng của các thành viên còn lại.
- Việc một người hoàn tất chỉnh sửa riêng không tự kết thúc voice của các thành viên khác.

### 3.3 Chỉnh sửa chung (`collaborative`)

- Voice bắt đầu khi thành viên vào phòng chờ, tiếp tục trong buồng chụp và trong phiên chỉnh sửa chung.
- Khi bắt đầu chỉnh sửa chung, backend mở phiên chỉnh sửa có thời hạn 180 giây theo logic hiện có. Thời gian chờ phòng và chụp ảnh không trừ vào 180 giây chỉnh sửa.
- Voice của thành viên còn trong phòng tiếp tục đến khi xảy ra một trong hai điều kiện:
  1. Hết 180 giây chỉnh sửa và phiên được tự động chốt; hoặc
  2. Host bấm kết thúc chỉnh sửa trước thời hạn và backend xác nhận chốt thành công.
- Khi phiên chỉnh sửa chung đã được chốt, ngừng publish audio cho phiên đó. Nếu LiveKit còn cần thiết để xem trạng thái/kết quả trong phòng, chỉ ngắt audio track, không ngắt toàn bộ LiveKit trước khi ứng dụng kết thúc phiên.
- Một thành viên có thể tắt mic sớm; không ảnh hưởng tới người khác hoặc đồng hồ chỉnh sửa.

## 4. Trạng thái và tương tác giao diện

- Hiển thị nút mic nhất quán ở phòng chờ, buồng chụp và (đối với `collaborative`) canvas chỉnh sửa chung.
- Nút mic có trạng thái rõ ràng, hỗ trợ bàn phím và có nhãn trợ năng, ví dụ: “Bật mic”, “Tắt mic”, “Microphone chưa được cấp quyền”.
- Khi trình duyệt từ chối quyền mic hoặc thiết bị không có mic, hiện hướng dẫn phù hợp; cho phép tiếp tục các chức năng chụp/chỉnh sửa không cần thoại.
- Khi voice được kết thúc theo chính sách, cập nhật UI ngay và không để nút mic trông như đang phát âm thanh.
- Trong `collaborative`, hiển thị thời gian còn lại của phiên chỉnh sửa bằng nguồn thời gian/trạng thái do backend cung cấp; frontend không tự quyết định chốt kết quả chỉ dựa trên bộ đếm cục bộ.

## 5. Sự kiện và đồng bộ

- Dùng LiveKit participant/track events để cập nhật trạng thái mic của từng thành viên.
- Khi reconnect, phục hồi trạng thái phòng và chính sách chỉnh sửa từ backend, sau đó nối lại LiveKit nếu phiên còn mở. Không tự bật mic track nếu trước đó người dùng đã tắt.
- Khi nhận trạng thái phiên chỉnh sửa chung đã chốt hoặc hết hạn, dừng publish audio của phiên tương ứng ở mọi client còn kết nối.
- Việc kết thúc voice cần idempotent để có thể nhận lặp event `finalized`/`expired` mà không gây lỗi hoặc bật lại track.
- Nếu LiveKit mất kết nối, hiển thị trạng thái mất voice; không giả định người khác nghe được âm thanh. Việc khôi phục kết nối không được thay đổi ảnh, quyền chỉnh sửa hoặc trạng thái đã chốt.

## 6. Tiêu chí nghiệm thu

- Ở cả ba chế độ, thành viên vào phòng chờ có thể bật/tắt mic và thấy trạng thái đúng của chính mình.
- Voice hoạt động xuyên suốt chuyển bước từ phòng chờ sang buồng chụp khi kết nối LiveKit vẫn còn.
- `host_only`: sau khi chụp xong, người dùng tắt mic được; việc tắt mic không ảnh hưởng host ghép/lưu ảnh.
- `all_participants`: mỗi người có thể tự tắt mic và hoàn tất phiên bản riêng; thao tác đó không kết thúc voice của người khác.
- `collaborative`: voice khả dụng trong thời gian chờ, chụp và chỉnh sửa chung; tự dừng khi backend chốt sau 180 giây.
- `collaborative`: host kết thúc sớm thành công thì voice dừng ngay sau khi client nhận xác nhận chốt; không chờ hết 180 giây.
- Người từ chối quyền microphone vẫn tham gia được các bước không cần voice và thấy hướng dẫn rõ ràng.
- Reconnect hoặc refresh không tự bật mic nếu người dùng đã tắt; phiên chỉnh sửa đã chốt không được mở lại.
- Không có mic audio được publish sau khi voice đã kết thúc theo chính sách; camera và dữ liệu ảnh vẫn tuân thủ luồng hiện tại.

## 7. Tham chiếu codebase

- Chính sách chỉnh sửa phòng và thời hạn chỉnh sửa chung: [`group-capture-backend-spec (2).md`](group-capture-backend-spec%20(2).md).
- Luồng giao diện phòng chờ, buồng chụp và LiveKit: [`group-capture-frontend-spec (2).md`](group-capture-frontend-spec%20(2).md).
- Frontend LiveKit: `Front-end/photobooth-frontend/src` (hook `useLiveKitRoom`).
- Backend cấp token LiveKit và xử lý phòng: `Back-end/photobooth-backend/src/modules/rooms`.
