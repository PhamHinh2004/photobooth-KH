# Đặc tả Kiến trúc Hệ thống Thanh toán & Luồng Nghiệp vụ Đặt lịch (Booking & Payment Gateway Spec)

> **Tài liệu đặc tả toàn diện** tích hợp luồng nghiệp vụ Đặt lịch chụp photobooth tận nơi với hệ thống Cổng thanh toán (hỗ trợ **MoMo**, **SePay / VietQR**, hoặc **Custom Payment Gateway** theo mô hình Strategy Pattern) chuẩn hóa theo tập Entity mới nhất của dự án.

---

## 1. Tổng quan Kiến trúc Thanh toán (Payment Architecture)

Hệ thống Photobooth áp dụng mô hình **Giữ chỗ tạm thời có thời hạn (15 phút Holding Slot)** và **Xác thực thanh toán tức thì qua Webhook IPN (Instant Payment Notification)**.

### 1.1 So sánh và Lựa chọn Cổng thanh toán

| Cổng thanh toán | Cơ chế hoạt động | Ưu điểm | Nhược điểm / Lưu ý |
|---|---|---|---|
| **MoMo Gateway** | Redirect sang App MoMo / Quét mã MoMo QR / Thẻ ATM, Visa | Thương hiệu quen thuộc với giới trẻ; UX thanh toán di động cực mượt | Cần đăng ký tài khoản Doanh nghiệp / Đối tác MoMo để lấy `PartnerCode` & `SecretKey` |
| **SePay (VietQR Hub)** | Chuyển khoản ngân hàng tự động qua mã VietQR, Webhook báo khi biến động số dư | Dùng ngay tài khoản ngân hàng cá nhân; phí thấp; khách quét app ngân hàng bất kỳ | Phụ thuộc vào tốc độ thông báo OTT/SMS của ngân hàng (thường 2 - 5s) |
| **Tự build Gateway** | Tự quản lý STK và parser biến động hoặc giả lập webhook (Sandbox) | 100% chủ động logic cho đồ án / demo | Phải tự xây dựng hệ thống đối soát và bảo mật |

### 1.2 Thiết kế Kiến trúc Strategy Pattern (Khuyên dùng)
Hệ thống Backend NestJS sử dụng **Payment Strategy Pattern** để chuyển đổi hoặc chạy song song cả MoMo lẫn SePay mà không làm thay đổi bảng dữ liệu `payment`:

```
                 ┌────────────────────────────────┐
                 │       BookingsService          │
                 └──────────────┬─────────────────┘
                                │
                 ┌──────────────▼─────────────────┐
                 │    PaymentGatewayManager       │ (Interface điều phối)
                 └──────┬──────────────────┬──────┘
                        │                  │
         ┌──────────────▼──────┐    ┌──────▼──────────────┐
         │   MomoGatewayAdapter│    │  SepayGatewayAdapter│
         └─────────────────────┘    └─────────────────────┘
```

---

## 2. Sơ đồ Luồng Nghiệp vụ Chi tiết (End-to-End Workflow)

```mermaid
sequenceDiagram
    autonumber
    actor C as Khách hàng (Client)
    participant B as Backend (NestJS)
    participant DB as Postgres Database
    participant PG as Payment Gateway (MoMo / SePay)
    participant S as Realtime Socket & Admin

    %% Giai đoạn 1: Giữ chỗ & Khóa lịch
    C->>B: POST /api/v1/bookings (start_at, end_at, address, frame_ids...)
    Note over B: 1. DB Transaction + Pessimistic Lock<br/>2. Check trùng [blocked_start_at, blocked_end_at]<br/>3. Tính subtotal, travel_fee, discount_total, total
    B->>DB: INSERT booking (status: pending_payment, expires_at: now + 15m)
    B->>DB: INSERT booking_frame (booking_id, approved_frame_id)
    B->>DB: INSERT payment (status: pending, amount: total)
    
    %% Giai đoạn 2: Khởi tạo link thanh toán
    B->>PG: Gọi API tạo thanh toán (PartnerCode, OrderId, Amount, Signature)
    PG-->>B: Trả về Payment URL / QR Code + payment_link_id
    B->>DB: UPDATE payment SET payment_link_id = :id
    B-->>C: Trả về { booking, payment_url, expires_at }
    
    %% Giai đoạn 3: Khách thực hiện thanh toán
    C->>PG: Khách quét QR / Thanh toán trên App MoMo hoặc Ngân hàng
    
    %% Giai đoạn 4: Webhook IPN xử lý
    PG->>B: POST /api/v1/payments/webhook/:provider (Payload + Signature)
    Note over B: 1. Xác thực HMAC-SHA256 Signature<br/>2. Idempotency Check (status == 'paid'?)<br/>3. Kiểm tra số tiền (amount khớp total?)
    
    alt Thanh toán thành công & Còn hạn 15 phút
        B->>DB: UPDATE payment SET status = 'paid', paid_at = now()
        B->>DB: UPDATE booking SET status = 'confirmed', confirmed_at = now()
        B-->>PG: { resultCode: 0, message: 'Success' }
        B->>S: Bắn Socket realtime: 'admin:new_booking' & 'notification:new'
    else Thanh toán trễ (Hold đã EXPIRED và bị khách khác chiếm lịch)
        B->>DB: UPDATE payment SET status = 'paid', paid_at = now()
        B->>DB: INSERT refund (status: 'pending', reason: 'Conflict late payment')
        B-->>PG: { resultCode: 0, message: 'Success' }
        B->>S: Bắn Alert cảnh báo gấp cho Admin can thiệp hoàn tiền
    end
```

---

## 3. Chi tiết Từng Bước Xử Lý Nghiệp Vụ

### Bước 1: Thẩm định khả thi & Khóa lịch giữ chỗ (Holding Phase)
1. **Kiểm tra thời gian đặt trước:** 
   - `start_at` phải cách thời điểm hiện tại tối thiểu **2 giờ**.
2. **Tính toán khung chặn lịch (`blocked_start_at` & `blocked_end_at`):**
   - $\text{blocked\_start\_at} = \text{start\_at} - 30\text{ phút (Setup máy móc)}$
   - $\text{blocked\_end\_at} = \text{end\_at} + 30\text{ phút (Tháo dỡ & Di chuyển)}$
3. **Transaction chống Race Condition:**
   - Mở Transaction với PostgreSQL `REPEATABLE READ` hoặc dùng QueryBuilder `setLock('pessimistic_write')`.
   - Tìm xung đột:
     $$\text{Booking.status} \in [\text{'confirmed'}, \text{'in\_progress'}] \lor (\text{status} = \text{'pending\_payment'} \land \text{expires\_at} > \text{now}())$$
     Nếu giao nhau giữa khoảng `[blocked_start_at, blocked_end_at]` $\rightarrow$ Trả về `409 Conflict: Khung giờ đã có người giữ chỗ`.
4. **Tính toán chi phí tại Server (Không tin tưởng Client):**
   - `subtotal`: Đơn giá gói chụp (1.000.000đ giờ đầu + 500.000đ mỗi giờ kế tiếp).
   - `travel_fee`: Tính theo quận/huyện (Nội thành: 0đ, Ngoại thành: 150.000đ, Tỉnh khác: 300.000đ).
   - `discount_total`: Voucher / Khuyến mãi áp dụng (nếu có, mặc định 0).
   - $\text{total} = \text{subtotal} - \text{discount\_total} + \text{travel\_fee}$.
5. **Ghi nhận dữ liệu vào Database:**
   - Tạo bản ghi `Booking`: status = `pending_payment`, `expires_at` = $\text{now}() + 15\text{ phút}$.
   - Tạo bản ghi `BookingFrame`: lưu danh sách các frame khách đã lựa chọn sơ bộ.
   - Tạo bản ghi `Payment`: status = `pending`, `amount` = `booking.total`.

---

### Bước 2: Tạo Payment Link & Điều hướng người dùng
1. **Mã đơn hàng duy nhất (`orderId`):**
   - Sinh mã theo format: `BK_<booking_id_ngắn>_<timestamp>` (Ví dụ: `BK_8f3a12_1730302800`).
2. **Tích hợp theo Cổng thanh toán:**
   - **Với MoMo:**
     - Gọi `POST https://test-payment.momo.vn/v2/gateway/api/create`.
     - Tạo chữ ký HMAC-SHA256 từ chuỗi: `accessKey=...&amount=...&extraData=...&ipnUrl=...&orderId=...&orderInfo=...&partnerCode=...&redirectUrl=...&requestId=...&requestType=captureWallet`.
     - Nhận `payUrl` từ MoMo và cập nhật trường `payment.payment_link_id = res.orderId`.
   - **Với SePay (VietQR Pro):**
     - Tạo mã VietQR động qua link `https://qr.sepay.vn/img?acc=<STK>&bank=<BANK>&amount=<total>&des=BK<id>`.
     - Lưu cú pháp chuyển khoản vào `payment.payment_link_id = 'BK' + booking.id.substring(0, 8)`.
3. **Trả về Client:** URL thanh toán và thời gian đếm ngược còn lại của `expires_at`.

---

### Bước 3: Xử lý Webhook IPN (Server-to-Server Single Source of Truth)

> [!CAUTION]
> **Quy tắc An ninh Thanh toán:**
> 1. Client Redirect (Return URL) chỉ để hiển thị UI "Đang kiểm tra kết quả", **tuyệt đối không cập nhật trạng thái đơn** tại đây.
> 2. Webhook IPN là kênh duy nhất cập nhật tiền và chuyển trạng thái đơn sang `confirmed`.

1. **Xác thực Webhook:**
   - MoMo: Băm lại chuỗi response theo secret key và so sánh `signature`.
   - SePay: Kiểm tra `Authorization: Apikey <SECRET_TOKEN>` trong HTTP Header.
2. **Kiểm tra tính Idempotent:**
   - Đọc bản ghi `Payment` theo `payment_link_id` / `orderId`.
   - Nếu `payment.status === 'paid'` $\rightarrow$ Trả về ngay mã thành công cho cổng thanh toán mà không trừ tiền hay gửi thông báo lặp lại.
3. **Đối chiếu số tiền:**
   - So khớp `received_amount === payment.amount`. Nếu lệch $\rightarrow$ Báo lỗi `Invalid Amount`, ghi audit log gian lận.
4. **Xử lý theo thời gian giữ chỗ (`expires_at`):**
   - **Trường hợp chuẩn (còn hạn hoặc slot chưa bị ai lấy):**
     - `payment.status` $\rightarrow$ `paid`, `payment.paid_at` = `now()`.
     - `booking.status` $\rightarrow$ `confirmed`, `booking.confirmed_at` = `now()`.
     - Bắn realtime event: Push Socket thông báo đến Admin Dashboard (`admin_room`) và Notification cho Khách hàng.
   - **Trường hợp ngoại lệ (IPN đến trễ khi đơn đã EXPIRED và slot đã bị khách khác book mất):**
     - `payment.status` $\rightarrow$ `paid`.
     - `booking.status` $\rightarrow$ `cancelled`.
     - Tạo ngay bản ghi `Refund`:
       - `booking_id`: `booking.id`
       - `payment_id`: `payment.id`
       - `amount`: `payment.amount`
       - `reason`: `"Thanh toán trễ khi slot lịch đã bị người khác đặt lại. Cần hoàn tiền khẩn cấp."`
       - `status`: `pending`
     - Bắn Socket khẩn cấp (High Priority Alert) cho Admin để liên hệ hoàn tiền lại cho khách.

---

### Bước 4: Cron Job Giải Phóng Giữ Chỗ (Automatic Hold Expiry)
- Chạy mỗi **1 phút**:
  ```sql
  UPDATE booking 
  SET status = 'expired'
  WHERE status = 'pending_payment' AND expires_at < NOW();
  ```
- Cập nhật `Payment` tương ứng: `payment.status = 'cancelled'`.
- Khi đơn chuyển sang `expired`, khung giờ `[blocked_start_at, blocked_end_at]` tự động được giải phóng để khách khác có thể đặt ngay lập tức.

---

### Bước 5: Quy trình Hủy lịch & Hoàn tiền (`Refund` Entity)

```mermaid
stateDiagram-v2
    [*] --> Pending: Khách/Admin bấm hủy đơn đã Confirmed
    Pending --> Processed: Admin chuyển khoản / Gọi Refund API MoMo
    Pending --> Rejected: Lý do không hợp lệ / Vi phạm chính sách
    Processed --> [*]
    Rejected --> [*]
```

1. **Chính sách Hoàn tiền theo mốc thời gian:**
   - Hủy trước ngày chụp $\ge 7$ ngày: Hoàn **100%**.
   - Hủy từ $3$ đến $7$ ngày: Hoàn **50%** (giữ 50% phí chuẩn bị và giữ lịch).
   - Hủy dưới $3$ ngày: **0%** (không hỗ trợ hoàn tiền).
2. **Khởi tạo yêu cầu hoàn tiền:**
   - Cập nhật `Booking`: `status = 'cancelled'`, `cancelled_at = now()`, `cancel_reason = <lý do>`.
   - Nếu số tiền hoàn $> 0$:
     - Tạo bản ghi `Refund`:
       - `booking_id`: `booking.id`
       - `payment_id`: `payment.id`
       - `amount`: Số tiền tính theo tỷ lệ hoàn
       - `status`: `RefundStatus.PENDING`
       - `reason`: `dto.reason`
3. **Thực thi hoàn tiền (Admin):**
   - Admin kiểm tra danh sách `Refund` đang ở trạng thái `pending`.
   - Admin thực hiện chuyển khoản hoặc bấm nút hoàn tiền MoMo.
   - Admin xác nhận trên hệ thống: Cập nhật `refund.status = 'processed'`, `refund.processed_by = admin.id`, `refund.processed_at = now()`, `refund.note = "Đã chuyển hoàn thành công"`.
   - Bắn thông báo về cho Khách hàng: *"Yêu cầu hoàn tiền của bạn đã được xử lý thành công."*

---

### Bước 6: Hoàn tất Sự kiện & Bàn giao Album
1. Kỹ thuật viên / Admin check-in tại địa điểm chụp $\rightarrow$ Cập nhật `Booking.status = 'in_progress'`.
2. Kết thúc buổi chụp $\rightarrow$ Cập nhật `Booking.status = 'completed'`.
3. Sau khi bộ phận hậu kỳ chỉnh sửa xong toàn bộ ảnh và upload lên cloud $\rightarrow$ Cập nhật trường `Booking.album_delivered_at = now()`.
4. Gửi email / notification kèm link tải album chất lượng cao cho khách hàng.

---

## 4. Bảng Tra Cứu Trạng Thái Đồng Bộ (State Mapping Table)

| Tình huống nghiệp vụ | `Booking.status` | `Payment.status` | `Refund.status` | Ghi chú vận hành |
|---|---|---|---|---|
| Mới tạo đơn, đang chọn cách trả tiền | `pending_payment` | `pending` | *(Chưa có)* | Khóa lịch trong 15 phút |
| Quá 15 phút chưa thanh toán | `expired` | `cancelled` | *(Chưa có)* | Nhả khung giờ `blocked_*` |
| Webhook báo thanh toán thành công | `confirmed` | `paid` | *(Chưa có)* | Lịch chính thức được chốt |
| Thanh toán lỗi hoặc khách hủy trên cổng | `pending_payment` | `failed` | *(Chưa có)* | Cho phép khách bấm thử lại |
| Khách hủy đơn (trước $\ge 3$ ngày) | `cancelled` | `paid` | `pending` | Chờ Admin duyệt hoàn tiền |
| Admin hoàn tất chuyển tiền cho khách | `cancelled` | `refunded` | `processed` | Kết thúc vòng đời đơn hủy |
| Thanh toán trễ khi slot bị trùng | `cancelled` | `paid` | `pending` | Cảnh báo Admin hoàn 100% |
| Sự kiện đang diễn ra | `in_progress` | `paid` | *(Chưa có)* | Thợ chụp đang phục vụ |
| Sự kiện hoàn tất & đã giao file ảnh | `completed` | `paid` | *(Chưa có)* | Đã cập nhật `album_delivered_at` |

---

## 5. Cấu trúc Payload Webhook Mẫu

### 5.1 MoMo IPN Payload (POST Request Body)
```json
{
  "partnerCode": "MOMO_PARTNER_CODE",
  "orderId": "BK_c2e14b_1730302800",
  "requestId": "REQ_1730302800",
  "amount": 1500000,
  "orderInfo": "Thanh toan dat lich chup Photobooth",
  "orderType": "momo_wallet",
  "transId": 2309812739,
  "resultCode": 0,
  "message": "Successful.",
  "payType": "qr",
  "responseTime": 1730302815000,
  "extraData": "",
  "signature": "c89b...e8f"
}
```

### 5.2 SePay Webhook Payload (POST Request Body)
```json
{
  "id": 98421,
  "gateway": "Vietcombank",
  "transactionDate": "2026-10-30 22:30:00",
  "accountNumber": "0123456789",
  "code": null,
  "content": "BKc2e14b chuyen tien chup photobooth",
  "transferType": "in",
  "transferAmount": 1500000,
  "accumulated": 50000000,
  "subAccount": null,
  "referenceCode": "MBVCB.123456789",
  "description": "Thanh toan don hang"
}
```

---

## 6. Kế hoạch triển khai mã nguồn Backend NestJS

1. **Tạo Interface Payment Gateway Adapter:**
   - `createPaymentUrl(booking: Booking, payment: Payment): Promise<{ paymentUrl: string; paymentLinkId: string }>`
   - `verifyWebhook(payload: any, headers: any): Promise<{ isSuccess: boolean; paymentLinkId: string; amount: number }>`
2. **Cài đặt MoMo Service & SePay Service:**
   - Viết logic sinh chữ ký HMAC-SHA256 cho MoMo.
   - Viết parser regex nhận diện mã đơn `BK[a-zA-Z0-9]+` từ chuỗi `content` của SePay.
3. **Hoàn thiện BookingsService & BookingsController:**
   - Endpoint tạo đơn đặt lịch và trả payment URL.
   - Endpoint nhận Webhook: `/api/v1/payments/webhook/momo` và `/api/v1/payments/webhook/sepay`.
   - Endpoint Admin: Quản lý lịch chụp, duyệt yêu cầu hoàn tiền (`/api/v1/admin/refunds/:id/process`).
