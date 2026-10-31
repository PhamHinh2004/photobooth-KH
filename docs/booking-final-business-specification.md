# ĐẶC TẢ NGHIỆP VỤ HỆ THỐNG ĐẶT LỊCH PHOTOBOOTH SỰ KIỆN (KH BOOTH)
> **Phiên bản:** 2.0 (Bản chốt chính thức)  
> **Trạng thái:** Đã triển khai và kiểm thử 100% trên Back-end & Front-end  
> **Cập nhật lần cuối:** 31/10/2026  

---

## 1. TỔNG QUAN HỆ THỐNG & NGUYÊN TẮC VẬN HÀNH

Hệ thống đặt lịch buồng chụp ảnh sự kiện (**KH BOOTH**) vận hành theo mô hình tự động hóa toàn diện từ bước chọn thời gian, tính giá, giữ chỗ chống trùng lịch, thanh toán qua cổng điện tử MoMo đến kích hoạt thông báo điều phối kỹ thuật viên.

```
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│                                   LUỒNG NGHIỆP VỤ TỔNG THỂ                              │
└─────────────────────────────────────────────────────────────────────────────────────────┘
   [Khách Hàng]                                            [Server Backend]
        │                                                         │
        ├── 1. Chọn ngày & Kéo dải giờ trên Notion Calendar ────► │ (Query occupied slots)
        ├── 2. Chọn Tỉnh/Huyện (API 63 Tỉnh Thành) ─────────────► │ (Tính travel fee)
        ├── 3. Chọn Add-ons & Điền thông tin liên hệ ───────────► │ (Live quotation preview)
        │                                                         │
        ├── 4. Bấm "Xác Nhận Đặt Lịch Trong 15 Phút" ───────────► │ [Pessimistic Lock Tx]
        │                                                         │ ├─ Tạo Booking (PENDING_PAYMENT)
        │                                                         │ ├─ Tạo Payment (PENDING)
        │                                                         │ └─ Khóa slot 15 phút (expires_at)
        │                                                         │
        │ ◄── 5. Trả về Popup QR Code & Deep Link MoMo ───────────┤
        │                                                         │
        ▼                                                         ▼
   [Thanh toán MoMo] ─── Quét QR / App MoMo (100%) ───► [MoMo Payment Gateway]
                                                                  │
                                                                  ▼ (Server-to-Server Webhook)
                                                       [POST /payment/momo-ipn]
                                                                  │
                                                       ├─ Xác thực chữ ký HMAC-SHA256
                                                       ├─ Payment: PAID (ghi nhận paid_at)
                                                       ├─ Booking: CONFIRMED (khóa lịch)
                                                       ├─ DB: Tạo Notification cho khách
                                                       └─ Socket: Bắn chuông báo admin_room
```

### Nguyên Tắc Cốt Lõi:
1. **Thuê theo giờ tự do (Hourly-based)**: Không áp đặt các gói cố định cứng nhắc. Khách hàng chủ động chọn số giờ phù hợp nhất với kịch bản tiệc.
2. **Quyền lợi chuẩn đồng nhất (Standardized Base Quality)**: Mọi đơn đặt lịch dù 2 tiếng hay cả ngày đều nhận trọn gói dịch vụ cao cấp nhất (in ảnh không giới hạn, máy in nhiệt DNP Nhật Bản, KTV túc trực, layout frame, QR lấy file tức thì).
3. **Tiện ích cao cấp đưa vào Add-ons**: Màn hình 4K cảm ứng, AI Filter thương hiệu, Backdrop Hologram, Sổ ký tên... được đóng gói thành các tùy chọn nâng cao minh bạch.
4. **Backend là nguồn chân lý (Single Source of Truth)**: Toàn bộ chi phí, thời gian đệm và kiểm tra trùng lịch được Server tính toán và khóa giao dịch độc lập, tuyệt đối không tin cậy dữ liệu giá gửi từ trình duyệt.

---

## 2. BẢNG GIÁ DỊCH VỤ & CÔNG THỨC TÍNH TIỀN (PRICING ENGINE)

### 2.1. Đơn Giá Thuê Theo Giờ (`HOURLY_RATE`)
- **Đơn giá thuê chuẩn**: **1.200.000 đ / Giờ**
- **Thời lượng tối thiểu**: **2 Giờ** (đảm bảo chi phí điều động nhân sự kỹ thuật và trang thiết bị cồng kềnh).
- **Thời gian KTV đến sớm Setup**: **90 Phút trước giờ chụp** *(Miễn phí 100%, không tính vào giờ chụp của khách)*.
- **Thời gian dọn dẹp sau tiệc**: **30 Phút** *(Miễn phí)*.

$$\text{Phí thuê thời gian} = \text{Số giờ chọn} \times 1.200.000\text{ đ}$$

---

### 2.2. Quyền Lợi Tiêu Chuẩn Đi Kèm (Bao Gồm Sẵn 100% Cho Mọi Đơn)
Mọi booking đều được hưởng trọn bộ quyền lợi cơ sở:
- 📸 **In ảnh lấy liền không giới hạn số lượng**: Công nghệ in nhiệt DNP chuyên dụng Nhật Bản (tốc độ 12–15s/tấm), ảnh phủ màng kháng nước, chống phai màu 20 năm.
- 👨‍💼 **01 - 02 Kỹ thuật viên túc trực**: Hỗ trợ hướng dẫn khách tạo dáng, thay giấy in và xử lý kỹ thuật xuyên suốt buổi tiệc.
- 📐 **Toàn bộ kho layout Frame**: Tự do lựa chọn in dải Strip 1x4 (4 ảnh) hoặc 2x2 trong thư viện mẫu KH Booth.
- ⚡ **Quét mã QR nhận ảnh & Live GIF tức thì**: Nhận file mềm độ phân giải cao và clip hiệu ứng chuyển động về điện thoại sau mỗi lượt chụp.
- ☁️ **Bàn giao toàn bộ Album ảnh gốc**: Tải lên Google Drive / Cloud bảo mật gửi cho chủ sự kiện trong vòng 24h.
- 🎭 **Bộ phụ kiện Props Y2K cơ bản**: Kính râm pixel, băng đô tai thú, hashtag cầm tay vui nhộn (Miễn phí).

---

### 2.3. Danh Mục Tiện Ích Bổ Sung & Nâng Cấp (Add-ons)

| Mã Dịch Vụ | Tên Dịch Vụ Nâng Cao | Đơn Giá | Mô tả giá trị |
| :--- | :--- | :--- | :--- |
| `custom_frame` | **Thiết kế Frame in độc quyền** | **+500.000 đ** | Designer vẽ riêng 3 mẫu demo duyệt trước tiệc 5 ngày, chỉnh sửa thoải mái theo tone tiệc. |
| `kiosk_4k` | **Nâng cấp Kiosk màn hình cảm ứng 4K 43-inch** | **+1.200.000 đ** | Bốt chụp dáng đứng vỏ kim loại sang trọng, viền LED RGB, màn hình 4K siêu nhạy. |
| `ai_filter` | **AI Filter độc quyền thương hiệu / Tone tiệc** | **+800.000 đ** | Bộ lọc AI làm mịn da studio, filter biến hóa phong cách anime/cyberpunk theo chủ đề tiệc. |
| `backdrop_holo`| **Backdrop kim tuyến Y2K Metallic Hologram** | **+800.000 đ** | Kích thước 2.4m x 2.4m, hiệu ứng bắt sáng sân khấu lấp lánh dưới ánh đèn dạ tiệc. |
| `guest_book` | **Cuốn Album lưu niệm ký tên cho khách** | **+600.000 đ** | Bìa da cao cấp ép kim kèm bộ bút nhũ màu và keo dán ảnh lấy ngay vào sổ lưu niệm. |
| `live_slideshow`| **Live Slideshow chiếu trực tiếp màn hình LED** | **+1.200.000 đ** | Cáp truyền tín hiệu HDMI hoặc link Cloud chiếu ngay ảnh vừa chụp lên LED sân khấu lớn. |
| `props_y2k` | **Bộ phụ kiện Props chụp hình độc quyền Y2K** | **0 đ (Miễn phí)** | Bộ phụ kiện đầy đủ cho khách mời tạo dáng chụp hình. |

$$\text{addons\_total} = \sum \text{Đơn giá các add-ons được chọn}$$

---

### 2.4. Phí Vận Chuyển Theo Tỉnh / Thành & Quận / Huyện (`travel_fee`)
Hệ thống tích hợp Open API hành chính quốc gia (`https://provinces.open-api.vn/api/`) cho phép người dùng chọn phân cấp 3 tầng (**Tỉnh/Thành phố $\rightarrow$ Quận/Huyện $\rightarrow$ Phường/Xã**). Cước phí vận chuyển và điều động nhân sự được tính tự động:

| Vùng Địa Lý | Phạm Vi Áp Dụng | Phí Vận Chuyển | Ghi chú Hậu Cần |
| :--- | :--- | :--- | :--- |
| **TP. Hồ Chí Minh (Nội thành)** | Quận 1, 3, 4, 5, 10, Phú Nhuận, Bình Thạnh, Tân Bình, Gò Vấp, Thủ Đức... | **0 đ (Miễn phí)** | Miễn phí vận chuyển và lắp đặt tận nơi. |
| **TP. Hồ Chí Minh (Ngoại thành)** | Huyện Củ Chi, Cần Giờ, Hóc Môn, Bình Chánh, Nhà Bè | **+200.000 đ** | Phụ phí điều động xe tải chuyên dụng ngoại ô. |
| **Tỉnh lân cận Miền Nam** | Bình Dương, Đồng Nai, Long An, Bà Rịa - Vũng Tàu, Tây Ninh, Tiền Giang | **+500.000 đ** | Chi phí cầu đường và chuyên chở đi về trong ngày. |
| **Miền Trung, Tây Nguyên & Miền Tây** | Cần Thơ, Bến Tre, Vĩnh Long, Đà Nẵng, Khánh Hòa, Lâm Đồng (Đà Lạt)... | **+1.000.000 đ** | Phụ phí lưu trú qua đêm và vận chuyển đường dài. |
| **TP. Hà Nội & Các tỉnh Miền Bắc** | TP. Hà Nội, Hải Phòng, Quảng Ninh, Bắc Ninh và các tỉnh phía Bắc | **+1.500.000 đ** | Điều phối chi nhánh hoặc xe tải đường dài. |

---

### 2.5. Chính Sách Ưu Đãi Đặt Sớm (Early Bird Discount - 10%)
- **Điều kiện kích hoạt**:
  $$\text{Khoảng cách ngày} = \text{Ngày sự kiện} - \text{Ngày đặt lịch} \ge 14\text{ ngày}$$
- **Mức giảm**: Giảm ngay **10%** trên Tổng chi phí dịch vụ (`subtotal = hourly_price + addons_total`).
- **Phạm vi giảm**: Không áp dụng giảm trên `travel_fee` (do phí vận chuyển là chi phí cứng).

$$\text{discount\_total} = \begin{cases} \text{Math.round}(\text{subtotal} \times 0.10) & \text{nếu } \text{Khoảng cách ngày} \ge 14 \\ 0 & \text{ngược lại} \end{cases}$$

---

### 2.6. Công Thức Toán Học Tổng Thể

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                    TỔNG CHI PHÍ THANH TOÁN (TOTAL)                            │
│                                                                               │
│         subtotal       = (duration_hours × 1.200.000) + addons_total          │
│         discount_total = (is_early_bird) ? round(subtotal × 0.10) : 0         │
│         total          = (subtotal - discount_total) + travel_fee             │
└───────────────────────────────────────────────────────────────────────────────┘
```

> [!NOTE]
> Mức giá đã bao gồm VAT và công 1–2 kỹ thuật viên túc trực phục vụ toàn thời gian.

#### Ví Dụ Minh Họa:
- Khách đặt tiệc cưới: **4 tiếng chụp** (18:00 - 22:00) $\rightarrow$ $4 \times 1.200.000 = 4.800.000\text{ đ}$.
- Add-ons: Chọn *Thiết kế Frame riêng (+500k)* + *Backdrop kim tuyến (+800k)* $\rightarrow$ $1.300.000\text{ đ}$.
- Địa điểm: GEM Center, Quận 1, TP. Hồ Chí Minh $\rightarrow$ `travel_fee = 0 đ`.
- Đặt trước tiệc 20 ngày ($\ge 14$ ngày) $\rightarrow$ Đạt điều kiện Early Bird 10%.
1. $\text{subtotal} = 4.800.000 + 1.300.000 = 6.100.000\text{ đ}$
2. $\text{discount\_total} = 6.100.000 \times 10\% = 610.000\text{ đ}$
3. $\mathbf{TOTAL} = (6.100.000 - 610.000) + 0 = \mathbf{5.490.000\text{ đ}}$.

---

## 3. CHÍNH SÁCH GIỮ CHỖ 15 PHÚT & CHỐNG TRÙNG LỊCH

```
08:00          12:00          16:00   17:30       21:30   22:00         23:00
  │              │              │       │           │       │             │
  [── ĐÃ KÍN ───]              [ Setup ][══ BẠN CHỌN ══][Dọn]
  (Màu xám có khóa)           (90p free) (Gradient tím) (30p)
```

### 3.1. Bốn Trạng Thái Khung Giờ Trên Notion Calendar

| Trạng thái | Hiển thị Visual | Ý nghĩa & Hành động người dùng |
| :--- | :--- | :--- |
| **🟢 Còn trống (Available)** | Nền trắng, viền xám sáng | Khung giờ khả dụng, người dùng có thể click hoặc kéo chọn dải giờ. |
| **🟡 Đang giữ chỗ (Holding)** | Nền vàng hổ phách, viền đứt nhấp nháy | Đang có khách khác giữ chỗ 15 phút để quét MoMo. Khóa không cho bấm. **Tự động nhả slot nếu quá 15 phút**. |
| **🔒 Đã chốt lịch (Booked)** | Nền xám gạch ngang, biểu tượng khóa | Đơn đã thanh toán thành công (`CONFIRMED`). Bị khóa hoàn toàn. |
| **🟣 Khung giờ đang chọn (Active)** | Dải Gradient tím hồng neon Y2K | Dải giờ bạn đang chọn kèm nhãn mốc thời gian và tổng số tiếng. |

### 3.2. Cơ Chế Khóa Bi Quan (Pessimistic Lock) Tránh Race Condition
Khi 2 khách hàng A và B cùng bấm thanh toán một khung giờ tại cùng một mili-giây:
1. Backend mở transaction với khóa:
   ```sql
   SELECT * FROM bookings WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'IN_PROGRESS') 
   FOR UPDATE;
   ```
2. Khách hàng nào vào trước sẽ tạo thành công đơn `PENDING_PAYMENT` với `expires_at = NOW() + 15 phút`.
3. Khách hàng vào sau lập tức nhận lỗi `409 Conflict: Khung giờ này vừa có khách khác giữ chỗ. Vui lòng chọn giờ khác!`.

### 3.3. Cron Job Giải Phóng Slot Tự Động (`BookingsSchedulerService`)
- Chạy ngầm định kỳ **1 phút/lần**:
  ```sql
  UPDATE bookings 
  SET status = 'EXPIRED' 
  WHERE status = 'PENDING_PAYMENT' AND expires_at < NOW();
  ```
- Khi đơn chuyển sang `EXPIRED`, slot thời gian lập tức được mở lại (Available) trên Calendar.

### 3.4. API Tra Cứu Slot Bận Trong Ngày
- **Endpoint**: `GET /bookings/occupied-slots?date=YYYY-MM-DD` (Public).
- Trả về danh sách các slot bận kèm trạng thái `status: 'holding' | 'booked'`, thời điểm bắt đầu/kết thúc và thời gian hết hạn `expires_at`.
- Frontend tự động đồng bộ (polling) mỗi **15 giây** để cập nhật trạng thái mới nhất cho người dùng.

---

## 4. QUY TRÌNH THANH TOÁN MOMO & XỬ LÝ WEBHOOK IPN

Hệ thống thu **100%** giá trị đơn qua MoMo để tự động hóa chốt lịch tức thì:

```
[Khách Hàng]                 [Backend API]                    [Cổng MoMo]
     │                             │                               │
     ├── 1. Bấm Xác Nhận ────────► │                               │
     │                             ├── 2. Sinh mã đơn orderId      │
     │                             ├── 3. Ký chữ ký HMAC-SHA256 ─► │
     │                             │ ◄── 4. Trả payUrl & qrCode ───┤
     │ ◄── 5. Hiện Popup QR ───────┤                               │
     │                             │                               │
     ├── 6. Quét QR thanh toán ──────────────────────────────────► │
     │                             │                               │
     │                             │ ◄── 7. Webhook IPN (ngầm) ────┤
     │                             │    (POST /payment/momo-ipn)   │
     │                             ├── 8. Xác thực SHA256 & số tiền│
     │                             ├── 9. Payment: PAID            │
     │                             ├── 10. Booking: CONFIRMED      │
     │                             ├── 11. Gửi Notification DB    │
     │                             ├── 12. Bắn Socket admin_room   │
     │                             ├── 13. Phản hồi MoMo RspCode: 0│
     │                             │                               │
     │ ◄── 14. Auto-detect success ┤                               │
     │    (Chuyển sang My Bookings)│                               │
```

### 4.1. Thông Số Tích Hợp MoMo API
- **Endpoint khởi tạo giao dịch**: `POST /v2/gateway/api/create`
- **Mã giao dịch duy nhất (`orderId`)**: `BK_{booking_id}_{timestamp}`
- **Chữ ký bảo mật (`signature`)**: HMAC-SHA256 kết hợp giữa `accessKey`, `amount`, `orderId`, `orderInfo`, `partnerCode`, `redirectUrl`, `ipnUrl`, `requestId`, `requestType`.

### 4.2. Xử Lý Webhook IPN (Server-to-Server)
- **Endpoint**: `POST /bookings/payment/momo-ipn`
- **Xác thực an toàn**:
  1. Kiểm tra chữ ký `signature` từ MoMo gửi sang. Nếu sai lệch, từ chối với `resultCode: 97`.
  2. Kiểm tra số tiền `amount` khớp 100% với đơn hàng. Nếu sai lệch, từ chối với `resultCode: 4`.
  3. **Kiểm tra chống lặp (Idempotency)**: Nếu đơn đã xác nhận trước đó, phản hồi ngay `{ resultCode: 0, message: 'Order already confirmed' }`.
  4. Nếu hợp lệ: Cập nhật `Payment.status = PAID` và `Booking.status = CONFIRMED`.
  5. Xử lý trường hợp trễ hạn (Edge case): Nếu khách thanh toán sau khi hết hạn 15 phút và slot đã bị người khác đặt mất, hệ thống tự động ghi nhận bản ghi `Refund` ở trạng thái `PENDING` để admin xử lý.

---

## 5. CHÍNH SÁCH HỦY LỊCH & HOÀN TIỀN (REFUND MATRIX)

Khách hàng có thể chủ động bấm **"Hủy lịch"** trên trang Quản lý đặt chỗ ([`/my-bookings`](file:///d:/PhamV.Hinh/photobooth-KH/Front-end/photobooth-frontend/src/pages/booking/MyBookingsPage.tsx)). Hệ thống tự động áp dụng chính sách bậc thang:

| Mốc thời gian hủy | Tỷ lệ hoàn | Số tiền hoàn | Lý do nghiệp vụ |
| :--- | :--- | :--- | :--- |
| **Trước $\ge$ 7 ngày** ($\ge$ 168 giờ) | **100%** | $\text{Total} \times 100\%$ | Khách báo sớm, hệ thống kịp mở lại lịch cho sự kiện khác. |
| **Từ 3 đến dưới 7 ngày** (72h - 168h) | **50%** | $\text{Total} \times 50\%$ | Bù đắp chi phí giữ thiết bị và từ chối các khách hàng khác. |
| **Dưới 3 ngày** ($<$ 72 giờ) | **0% (Không hoàn)**| $0\text{ đ}$ | Nhân sự kỹ thuật đã được xếp ca trực, frame riêng đã in ấn hoàn tất. |
| **Sự cố kỹ thuật từ KH BOOTH** | **100%** | $\text{Total} \times 100\%$ | Trách nhiệm nhà cung cấp (kèm mã đền bù cho sự kiện sau). |

- Khi hủy đơn đủ điều kiện hoàn tiền, hệ thống tạo bản ghi `Refund` (trạng thái `PENDING`). Admin truy cập màn hình [`/admin/refunds`](file:///d:/PhamV.Hinh/photobooth-KH/Back-end/photobooth-backend/src/modules/bookings/bookings.controller.ts#L177) để bấm xác nhận hoàn tiền cho khách.

---

## 6. HỆ THỐNG THÔNG BÁO & WEBSOCKET REAL-TIME

Khi có bất kỳ thay đổi trạng thái nào, hệ thống phát sự kiện qua NestJS `EventEmitter2` và `NotificationsGateway`:

1. **Sự kiện `booking.confirmed`**:
   - Ghi thông báo mới vào bảng `Notification` trong cơ sở dữ liệu: *"Đơn đặt lịch #{id} của bạn đã được xác nhận thành công!"*.
   - Khách hàng nhìn thấy biểu tượng chuông thông báo nhảy số đỏ trên thanh điều hướng.
2. **Sự kiện `admin.booking_alert`**:
   - Bắn tin nhắn WebSocket trực tiếp vào phòng `admin_room`.
   - Màn hình bảng điều khiển của Admin phát chuông âm thanh và hiển thị pop-up thông báo đơn mới kèm thông tin chi tiết: Tên khách, Số điện thoại, Khung giờ, Địa chỉ, Số tiền.
3. **Sự kiện `booking.cancelled`**:
   - Gửi thông báo tỷ lệ hoàn tiền cho khách hàng và cảnh báo Admin vào xử lý hoàn trả.

---

## 7. MÔ HÌNH DỮ LIỆU CƠ SỞ (DATABASE ENTITIES)

```mermaid
erDiagram
    ACCOUNT ||--o{ BOOKING : places
    ACCOUNT ||--o{ NOTIFICATION : receives
    BOOKING ||--|| PAYMENT : has
    BOOKING ||--o| REFUND : generates
    BOOKING ||--o{ BOOKING_FRAME : selects
    FRAME ||--o{ BOOKING_FRAME : used_in

    BOOKING {
        uuid id PK
        uuid account_id FK
        varchar event_type
        text add_on
        varchar address
        timestamp start_at
        timestamp end_at
        timestamp blocked_start_at
        timestamp blocked_end_at
        varchar contact_name
        varchar phone
        varchar email
        text note
        decimal subtotal
        decimal discount_total
        decimal travel_fee
        decimal total
        varchar status
        timestamp expires_at
        timestamp confirmed_at
        timestamp cancelled_at
        text cancel_reason
    }

    PAYMENT {
        uuid id PK
        uuid booking_id FK
        varchar payment_link_id
        decimal amount
        varchar status
        timestamp paid_at
    }

    REFUND {
        uuid id PK
        uuid booking_id FK
        uuid payment_id FK
        decimal amount
        text reason
        varchar status
        uuid processed_by FK
        timestamp processed_at
    }

    BOOKING_FRAME {
        uuid id PK
        uuid booking_id FK
        uuid frame_id FK
    }
```

---

## 8. BẢNG TỔNG HỢP DANH MỤC API ENDPOINTS

| Phương thức | Đường dẫn API | Quyền truy cập | Chức năng nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `POST` | `/bookings/calculate-price` | Public | Tính toán bảng kê chi phí dự kiến trước khi đặt. |
| `POST` | `/bookings/check-availability` | Public | Kiểm tra nhanh một khung giờ có khả dụng không. |
| `GET` | `/bookings/occupied-slots?date=` | Public | Lấy danh sách khung giờ bận và đang giữ chỗ trong ngày cho Calendar. |
| `POST` | `/bookings` | Khách hàng (JWT) | Tạo đơn giữ chỗ 15 phút và nhận link/mã QR thanh toán MoMo. |
| `GET` | `/bookings/my-bookings` | Khách hàng (JWT) | Lấy danh sách lịch sử đặt chỗ của khách hàng đăng nhập. |
| `GET` | `/bookings/:id` | Khách hàng (JWT) | Xem chi tiết hợp đồng, frame, trạng thái thanh toán và hoàn tiền. |
| `POST` | `/bookings/:id/payment-url` | Khách hàng (JWT) | Lấy lại mã QR / link MoMo nếu đơn còn trong thời hạn 15 phút. |
| `POST` | `/bookings/:id/cancel` | Khách hàng (JWT) | Hủy đơn và tự động kích hoạt tính tiền hoàn trả theo quy định. |
| `POST` | `/bookings/payment/momo-ipn` | MoMo Server (Public) | Webhook server-to-server xác nhận tiền về và kích hoạt CONFIRMED. |
| `GET` | `/bookings/admin/all` | Admin / Staff | Quản lý toàn bộ danh sách đặt chỗ của hệ thống. |
| `PATCH`| `/bookings/admin/:id/status` | Admin / Staff | Cập nhật trạng thái sự kiện (`in_progress`, `completed`, giao album). |
| `GET` | `/bookings/admin/refunds` | Admin | Xem danh sách các yêu cầu hoàn tiền đang chờ duyệt. |
| `POST` | `/bookings/admin/refunds/:id/process` | Admin | Duyệt hoàn tất hoặc từ chối yêu cầu hoàn tiền. |

---

*Tài liệu đặc tả này đã được đồng bộ chuẩn hóa và tích hợp trực tiếp trong toàn bộ mã nguồn của dự án KH BOOTH.*
