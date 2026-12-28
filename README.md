<div align="center">

# KH-BOOTH — Nền tảng Photobooth Trực tuyến, Chụp nhóm Realtime & Cộng đồng Tích hợp AI

**Hệ sinh thái Photobooth Full-Stack tích hợp Edge AI trên trình duyệt (Zero Server GPU), Chụp nhóm đa camera qua WebRTC/Socket.IO, Import khung ảnh tự động đục lỗ bằng Computer Vision, Đặt lịch sự kiện & Thanh toán VietQR tự động.**

[![React](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.2-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7%20%2F%206.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-11.0-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%20Serverless-4169E1?logo=postgresql&logoColor=white)](https://neon.tech/)
[![Redis](https://img.shields.io/badge/Redis-Upstash-DC382D?logo=redis&logoColor=white)](https://upstash.com/)
[![LiveKit](https://img.shields.io/badge/WebRTC-LiveKit%20SFU-000000?logo=webrtc&logoColor=white)](https://livekit.io/)
[![Cloudflare R2](https://img.shields.io/badge/Storage-Cloudflare%20R2-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/r2/)

</div>

---

## Mục lục

1. [Giới thiệu tổng quan](#1-giới-thiệu-tổng-quan)
2. [Tính năng chính & Sơ đồ Use Case](#2-tính-năng-chính--sơ-đồ-use-case)
3. [Kiến trúc hệ thống tổng thể](#3-kiến-trúc-hệ-thống-tổng-thể)
4. [Kiến trúc chi tiết 3 phân hệ trọng tâm](#4-kiến-trúc-chi-tiết-3-phân-hệ-trọng-tâm)
 - [4.1. Chụp đơn & Hậu kỳ Edge AI (Zero Server GPU)](#41-chụp-đơn--hậu-kỳ-edge-ai-zero-server-gpu)
 - [4.2. Chụp nhóm đồng bộ & Chỉnh sửa cộng tác Realtime](#42-chụp-nhóm-đồng-bộ--chỉnh-sửa-cộng-tác-realtime)
 - [4.3. Import Frame & Tự động đục lỗ bằng Computer Vision](#43-import-frame--tự-động-đục-lỗ-bằng-computer-vision)
5. [Thiết kế dữ liệu (Class Diagram & ERD) và Vòng đời trạng thái](#5-thiết-kế-dữ-liệu-class-diagram--erd-và-vòng-đời-trạng-thái)
6. [Ngăn xếp công nghệ (Tech Stack)](#6-ngăn-xếp-công-nghệ-tech-stack)
7. [Cấu trúc thư mục dự án](#7-cấu-trúc-thư-mục-dự-án)
8. [Hướng dẫn cài đặt & chạy cục bộ](#8-hướng-dẫn-cài-đặt--chạy-cục-bộ)
9. [Triển khai & Vận hành (CI/CD)](#9-triển-khai--vận-hành-cicd)
10. [Danh mục sơ đồ & tài liệu thiết kế](#10-danh-mục-sơ-đồ--tài-liệu-thiết-kế)

---

## 1. Giới thiệu tổng quan

**KH-BOOTH** là nền tảng Photobooth trực tuyến toàn diện phục vụ đồng thời **người dùng cá nhân/nhóm bạn**, **khách đặt lịch sự kiện (Booking Photobooth)** và **quản trị viên vận hành hệ thống**. Hệ thống được thiết kế theo kiến trúc **Modular Monolith** (23 module NestJS, 5 WebSocket namespaces, 35 thực thể PostgreSQL) kết hợp **Client-side Edge AI** giúp tối ưu chi phí vận hành máy chủ và đảm bảo trải nghiệm mượt mà theo thời gian thực.

### Điểm nổi bật về kỹ thuật
- **Zero Server GPU (Quy tắc BR-10):** Toàn bộ tác vụ làm đẹp da mặt (`MediaPipe FaceLandmarker` + không gian màu YCbCr), tách nền AI (`@imgly/background-removal` chạy trên `ONNX Web Worker`), ghép khung & hiệu ứng (`Konva Canvas`, `gifshot`) đều thực thi trực tiếp trên trình duyệt người dùng.
- **Tách biệt Control Plane & Direct Media Plane:** Trong luồng chụp nhóm, máy chủ NestJS + Socket.IO + Redis đảm nhận điều phối trạng thái phòng, đồng bộ đồng hồ NTP (`room:time_sync`), bộ đệm ảnh thô có TTL và khóa mềm (`soft locking`) khi chỉnh sửa chung; còn luồng Video/Audio đa camera đi trực tiếp qua **LiveKit SFU (WebRTC)**.
- **Auto-Punch Frame Import Pipeline:** Quản trị viên chỉ cần tải ảnh PNG khung thiết kế, hệ thống dùng thuật toán **Flood-Fill Connected Component Labeling (CCL)** trên HTML5 Canvas để tự động nhận diện vùng ảnh, tinh chỉnh mask và đục trong suốt (`α = 0`), sau đó kiểm định lại phía server bằng **Sharp** (`overlap ≤ 5%`, `center α ≤ 15`, tự sinh thumbnail WebP 480px).
- **Hệ sinh thái dịch vụ khép kín:** Đặt lịch sự kiện có giữ chỗ 15 phút tự động giải phóng bằng Cron, thanh toán VietQR **SePay** / **ZaloPay** qua Webhook chống trùng lặp (`SET NX` + `idempotency_key`), gói thành viên (`Free / Plus / Pro`), mạng xã hội đánh giá & kiểm duyệt nội dung, **AI ChatBox** failover đa nhà cung cấp (`Groq → Gemini → OpenRouter → Local Expert Engine`) hỗ trợ chuyển tuyến nhân viên, và xuất album tự động lên **Google Drive**.

---

## 2. Tính năng chính & Sơ đồ Use Case

### Sơ đồ Use Case tổng quát

![Biểu đồ Use Case tổng quát KH-BOOTH](docs/khbooth/usecases/khbooth-usecase-diagram.svg)

### Phân nhóm tính năng theo tác nhân

| Phân hệ / Tác nhân | Nhóm chức năng chính |
| :--- | :--- |
| **Khách truy cập (Guest)** | Xem trang chủ, tính năng, thư viện frame, ước tính giá booking; trò chuyện nhanh với AI ChatBox (không lưu lịch sử); đăng ký tài khoản (Email + OTP) hoặc đăng nhập OAuth 2.0 (Google, Facebook). |
| **Khách hàng — Chụp ảnh & Media** | Chụp ảnh đơn 6 bước kèm làm đẹp da & tách nền Edge AI; tạo/tham gia phòng chụp nhóm qua mã/QR với LiveKit Voice & Video; hậu kỳ cộng tác realtime; xuất ảnh/video BTS/GIF; quản lý album cá nhân và xuất Google Drive. |
| **Khách hàng — Cộng đồng & Dịch vụ** | Đăng bài review/ảnh photobooth, thích, bình luận phân cấp, lưu vào bộ sưu tập theo chủ đề, đăng lại (repost), theo dõi bài viết Xu hướng (Trending), báo cáo vi phạm; đặt lịch sự kiện (Booking + Add-ons), thanh toán VietQR, theo dõi & hủy/hoàn tiền; đăng ký gói Subscription (`Free / Plus / Pro`); AI ChatBox lưu lịch sử & chuyển hỗ trợ Admin. |
| **Quản trị viên (Admin)** | Quản lý tài khoản (khóa/mở, phân quyền, xuất CSV) & khách hàng; quản lý Frame, Type Style, trình thiết kế `Frame Editor` & `Frame Import` tự đục lỗ; vận hành Booth toàn màn hình cho Booking sự kiện (`/admin/bookings/:id/booth`); kiểm duyệt báo cáo bài viết/bình luận & ghim Trending; tiếp nhận hàng chờ ChatBox; quản lý giao dịch, hoàn tiền, add-ons, gói thuê bao, thông báo và thư mục Google Drive. |
| **Dịch vụ tích hợp bên ngoài** | **LiveKit SFU** (WebRTC), **SePay / ZaloPay** (Thanh toán & Webhook), **Groq / Google Gemini / OpenRouter** (LLM AI ChatBox), **Google & Facebook OAuth 2.0**, **Google Drive API v3** (Sao lưu album & Cron dọn dẹp), **SMTP Mail** (OTP & thông báo). |

<details>
<summary><strong>Xem thêm 4 sơ đồ Use Case chi tiết theo phân hệ (SVG)</strong></summary>

#### 1. Khách hàng — Chụp ảnh, Hậu kỳ & Cộng đồng
![Use Case Khách hàng - Chụp ảnh & Cộng đồng](docs/khbooth/usecases/khbooth-usecase-customer-media.svg)

#### 2. Khách hàng — AI ChatBox, Booking & Gói thành viên
![Use Case Khách hàng - Dịch vụ](docs/khbooth/usecases/khbooth-usecase-customer-services.svg)

#### 3. Quản trị viên hệ thống (Admin Portal)
![Use Case Quản trị viên](docs/khbooth/usecases/khbooth-usecase-admin.svg)

#### 4. Tích hợp dịch vụ bên ngoài
![Use Case Tích hợp dịch vụ bên ngoài](docs/khbooth/usecases/khbooth-usecase-integrations.svg)

> Bản xuất PNG chi tiết phân hệ phục vụ báo cáo: [Phân hệ Chụp ảnh & Cộng đồng](docs/.XML_File/khbooth-usecase-3-2-phan-he-chup-anh-hau-ky-cong-dong.png) · [Phân hệ AI, Booking & Thanh toán](docs/.XML_File/khbooth-usecase-3-3-phan-he-ai-booking-thanh-toan.png) · [Phân hệ Quản trị](docs/.XML_File/khbooth-usecase-3-4-phan-he-quan-tri.png)

</details>

---

## 3. Kiến trúc hệ thống tổng thể

Hệ thống KH-BOOTH được tổ chức thành **5 tầng kiến trúc** rõ ràng từ trình duyệt người dùng đến hạ tầng triển khai đám mây.

### Hình ảnh kiến trúc hệ thống (Bản vẽ thiết kế)

![Kiến trúc tổng thể hệ thống KH-BOOTH](docs/.XML_File/khbooth-kien-truc-tong-the-3-5.png)

> Xem sơ đồ kiến trúc tổng thể bản cập nhật 5 tầng (kèm tầng Deployment & CI/CD) tại [`docs/khbooth/architecture/khbooth-kien-truc-tong-the.drawio`](docs/khbooth/architecture/khbooth-kien-truc-tong-the.drawio).

### Sơ đồ kiến trúc 5 tầng (Tổng hợp phiên bản mới nhất)

```mermaid
flowchart TB
 subgraph L1["1. Presentation & Edge AI Layer (Web Browser)"]
 FE_USER["Customer SPA\nReact 19 + Vite + Ant Design 6 + Tailwind"]
 FE_ADMIN["Admin & Event Booth Portal\nDashboard, Frame Editor, Fullscreen Booth"]
 EDGE_AI["Client-side Edge AI & CV Engine (Zero Server GPU)\nMediaPipe Face | ONNX Worker | Konva Canvas | Slot CV"]
 FE_USER <--> EDGE_AI
 FE_ADMIN <--> EDGE_AI
 end

 subgraph L2["2. Application Layer — Modular Monolith (NestJS 11 + TypeScript)"]
 API["REST API (/api/v1) + JWT / RBAC / OAuth 2.0 + ValidationPipe"]
 WS["5 Socket.IO Gateways\n/rooms | /notifications | /bookings | /chat | /social"]
 MODS["23 Business & Infra Modules\nAuth, Frames, Media, Rooms, Social, Moderation,\nBookings, Payments & Subs, AI ChatBox, Drive Exports"]
 JOBS["EventEmitter2 & Cron Jobs\nBookingScheduler (15m TTL) | Drive Cleanup"]
 API --- MODS
 WS --- MODS
 MODS --- JOBS
 end

 subgraph L3["3. Data & Storage Layer"]
 PG[("PostgreSQL (Neon Serverless)\n35 TypeORM Entities + JSONB")]
 REDIS[("Redis (Upstash)\nGroup Raw TTL | SET NX Webhook Lock | Cache")]
 R2[("Cloudflare R2 (S3 API)\nPhotos | Frames PNG | WebP 480px | Video/GIF")]
 end

 subgraph L4["4. External Services"]
 LIVEKIT["LiveKit SFU\nWebRTC Multi-Cam Audio/Video"]
 PAY["SePay VietQR / ZaloPay\nPayment & Webhook"]
 LLM["AI LLM Failover Chain\nGroq -> Gemini -> OpenRouter -> Local Engine"]
 OAUTH["Google & Facebook\nOAuth 2.0"]
 DRIVE["Google Drive API v3\nAlbum Backup & ShareMode"]
 SMTP["SMTP Mail Server\nOTP & Event Notifications"]
 end

 subgraph L5["5. Deployment & CI/CD Infrastructure"]
 GH["GitHub Actions CI/CD\nDeploy EC2 + Daily Drive Cleanup Cron"]
 RUNTIME["Vercel (FE + /r2-proxy) | AWS EC2 + PM2 (BE instances:1)"]
 GH --> RUNTIME
 end

 FE_USER -- "REST /api/v1 + JWT" --> API
 FE_USER <-- "Socket.IO Realtime" --> WS
 FE_ADMIN -- "Admin REST & Frame Import" --> API
 EDGE_AI -- "Multipart PNG / WebM / GIF" --> API
 FE_USER <-- "Direct Media Plane (WebRTC)" --> LIVEKIT

 MODS <--> PG
 MODS <--> REDIS
 MODS <--> R2

 MODS -- "Issue Token" --> LIVEKIT
 MODS <--> PAY
 MODS --> LLM
 MODS <--> OAUTH
 MODS --> DRIVE
 MODS --> SMTP
```

---

## 4. Kiến trúc chi tiết 3 phân hệ trọng tâm

### 4.1. Chụp đơn & Hậu kỳ Edge AI (Zero Server GPU)

> Sơ đồ nguồn: [`docs/khbooth/architecture/khbooth-kien-truc-chup-don.drawio`](docs/khbooth/architecture/khbooth-kien-truc-chup-don.drawio)

Luồng chụp đơn tuân thủ nghiêm ngặt nguyên tắc **BR-10 (Zero Server GPU)**: máy chủ chỉ phục vụ danh mục khung ảnh, xác thực và lưu trữ thành phẩm; toàn bộ xử lý thị giác máy tính và đồ họa diễn ra cục bộ trên trình duyệt, giảm độ trễ và tránh tải GPU phía server.

```mermaid
flowchart LR
 subgraph CLIENT["Browser — React SPA & Edge AI Engine (Zero Server GPU)"]
 FLOW["6-Step Capture Flow\nWebcam / BTS Video / Zustand Draft"]
 MP["MediaPipe FaceLandmarker\nSkin Retouch + YCbCr"]
 ONNX["ONNX Web Worker\n@imgly/background-removal + Sticker"]
 KONVA["Konva Canvas Composer\nFrame Layout + Filter + gifshot GIF"]
 FLOW --> MP --> ONNX --> KONVA
 end

 subgraph SERVER["Backend — NestJS REST API"]
 FRAMES["Frames & Styles\nGET /frames + layout_config"]
 MEDIA["Media Upload\nPOST /photos, /gifs, /recordings"]
 RESULT["Session Results\nSingle Session & Booking Link"]
 SOCIAL["Social & Export\nPOST /posts & Drive Album"]
 end

 subgraph DATA["Data Layer"]
 PG[("PostgreSQL (Neon)\nframes, photos, session_results")]
 R2[("Cloudflare R2\nPNG, WebP, WebM, GIF")]
 end

 subgraph EXT["External (Optional)"]
 GDRIVE["Google Drive v3\nAlbum Folder + shareMode"]
 FB["Facebook Share"]
 end

 FRAMES -- "Frame PNG + Slot JSONB" --> FLOW
 KONVA -- "Multipart Upload" --> MEDIA
 MEDIA --> RESULT
 RESULT --> SOCIAL
 SERVER <--> PG
 MEDIA -- "S3 PutObject" --> R2
 SOCIAL -.-> GDRIVE
 SOCIAL -.-> FB
```

---

### 4.2. Chụp nhóm đồng bộ & Chỉnh sửa cộng tác Realtime

> Sơ đồ nguồn: [`docs/khbooth/architecture/khbooth-kien-truc-chup-nhom.drawio`](docs/khbooth/architecture/khbooth-kien-truc-chup-nhom.drawio) · State Machine: [`docs/.XML_File/khbooth-state-3-14-phong-chup-nhom.drawio`](docs/.XML_File/khbooth-state-3-14-phong-chup-nhom.drawio)

Phân hệ chụp nhóm tách biệt hoàn toàn **Control Plane** (điều phối trạng thái, đếm ngược và đồng bộ thao tác) khỏi **Direct Media Plane** (truyền tải video/audio trực tiếp nhiều camera) nhằm tránh nghẽn băng thông máy chủ ứng dụng.

```mermaid
flowchart TB
 subgraph CLIENTS["Presentation Layer — Multi-Cam Clients"]
 HOST["Host Client (React SPA)\nCreate Room, Select Frame, Countdown"]
 MEM["Participants 2..N\nJoin by Code/QR, NTP Sync, Capture"]
 CANVAS["Shared Konva Canvas\nCollaborative Edit + Soft Lock + Ops"]
 end

 subgraph CONTROL["Control Plane — NestJS RoomsModule + Socket.IO (/rooms)"]
 LIFE["Room Lifecycle\nSETUP -> WAITING -> COUNTDOWN -> CAPTURING -> COMPLETED"]
 NTP["NTP Time Sync\nroom:time_sync & capture_trigger"]
 RAW["Raw Captures API\nPOST/GET /rooms/:code/captures"]
 EDIT["Shared Edit Sync\nshared:roomId + Sequence Ordering"]
 LOCK["Soft Locking (In-Memory)\nsharedLocks per objectId"]
 FIN["Finalize Album\nCompose & Persist Result"]
 end

 subgraph MEDIA["Direct Media Plane"]
 LK["LiveKit SFU\nWebRTC Multi-Cam Video & Voice"]
 end

 subgraph STORE["Data & Storage Layer"]
 REDIS[("Redis (Upstash)\nRaw Captures Buffer + Policy + TTL")]
 PG[("PostgreSQL (Neon)\nroom, room_participant, room_shared_documents")]
 R2[("Cloudflare R2\nFinal PNG, Assets, GIF")]
 GD["Google Drive v3 (Optional)\nGroup Album Sync"]
 end

 HOST -- "REST /rooms" --> LIFE
 HOST <-- "WebRTC Video/Audio" --> LK
 MEM <-- "WebRTC Video/Audio" --> LK
 LIFE -- "Issue LiveKit Token" --> LK
 MEM <-- "Socket.IO Sync" --> NTP
 MEM -- "Upload Raw Shot" --> RAW
 CANVAS <-- "Socket.IO Op & Lock Sync" --> EDIT
 EDIT --- LOCK

 RAW <--> REDIS
 LIFE <--> PG
 EDIT <--> PG
 FIN -- "S3 PutObject" --> R2
 FIN -.-> GD
```

#### Vòng đời trạng thái Phòng chụp nhóm (`RoomStatus`)

```mermaid
stateDiagram-v2
 [*] --> setup: Tạo phòng & sinh room_code
 setup --> waiting: Chủ phòng gọi open-studio (cấp token LiveKit)
 waiting --> countdown: Chủ phòng bắt đầu đếm ngược lượt i
 countdown --> capturing: Phát lệnh đồng bộ room:capture_trigger
 capturing --> countdown: Chưa đủ N lượt chụp (lượt tiếp theo)
 capturing --> shared_edit: Đủ lượt — mở phiên chỉnh sửa cộng tác (SharedDocument)
 capturing --> completed: Chủ phòng chốt nhanh finalize-photo (không Shared Edit)
 shared_edit --> shared_edit: Đồng bộ thao tác Konva & Soft Lock qua Socket.IO
 shared_edit --> completed: Chủ phòng gọi finalize (lưu R2 + DB)
 setup --> expired: Quá hạn lobby_expires_at
 waiting --> expired: Quá hạn lobby_expires_at / đóng LiveKit
 completed --> [*]
 expired --> [*]
```

---

### 4.3. Import Frame & Tự động đục lỗ bằng Computer Vision

> Sơ đồ nguồn: [`docs/khbooth/architecture/khbooth-kien-truc-import-frame.drawio`](docs/khbooth/architecture/khbooth-kien-truc-import-frame.drawio) · Video demo luồng thực tế: [`docs/demo-auto-punch-frame-flow.mp4`](docs/demo-auto-punch-frame-flow.mp4)

Thay vì phải tự cắt lỗ trong suốt thủ công bằng Photoshop rồi nhập tọa độ bằng tay, Quản trị viên chỉ cần tải lên tệp ảnh khung thiết kế; trình duyệt tự phát hiện các ô ảnh (slots), cho phép tinh chỉnh cọ xóa/khôi phục trực quan trên Konva, và server hậu kiểm chất lượng bằng Sharp trước khi phát hành.

```mermaid
flowchart LR
 subgraph ADMIN["Admin Browser — React + Konva + HTML5 Canvas CV"]
 UI["Admin Frame Import UI\nUpload, Slot Transform, Erase/Restore Brush"]
 CCL["1. Flood-Fill CCL\nAlpha / Color + Border Detection"]
 REFINE["2. Mask Refine\nMorphological Open + Edge Clean"]
 PUNCH["3. Alpha Punch\nMask -> alpha=0 + PNG Blob"]
 UI --> CCL --> REFINE --> PUNCH --> UI
 end

 subgraph BE["Backend — NestJS FramesModule (Roles: ADMIN)"]
 VAL["Sharp Validator\nPNG/WebP + Dimensions + Overlap <= 5%"]
 GATE["Center Alpha Gate\nensureAlpha + Center alpha <= 15"]
 THUMB["Thumbnail Builder\nSharp Resize 480px -> WebP q80"]
 CAT["Catalog & Event\nSave layout_config + emit frame.released"]
 VAL --> GATE --> THUMB --> CAT
 end

 subgraph DATA["Storage & Downstream"]
 PG[("PostgreSQL (Neon)\nframes + layout_config JSONB")]
 R2[("Cloudflare R2\nframes/*.png + thumbs/*.webp")]
 NOTI["Notifications Listener\nAlert New Frame Released"]
 BOOTH["Solo & Group Booth Clients\nCompose Photos into Slots"]
 end

 UI -- "POST /frames (PNG + layout_config)" --> VAL
 CAT --> PG
 THUMB -- "S3 PutObject x2" --> R2
 CAT -- "EventEmitter2" --> NOTI
 PG --> BOOTH
 R2 --> BOOTH
```

---

## 5. Thiết kế dữ liệu (Class Diagram & ERD) và Vòng đời trạng thái

### Sơ đồ lớp tổng hợp (Class Diagram)

![Sơ đồ lớp tổng hợp KH-BOOTH](docs/.XML_File/khbooth-class-diagram-tong-hop.png)

<details>
<summary><strong>Xem thêm 2 Sơ đồ lớp tách theo phân hệ (PNG)</strong></summary>

#### Nhóm 1: Tài khoản, Media & Cộng đồng
![Class Diagram Nhóm 1 - Tài khoản, Media & Cộng đồng](docs/.XML_File/khbooth-class-diagram-1-tai-khoan-media-cong-dong.png)

#### Nhóm 2: ChatBox AI, Booking & Thanh toán
![Class Diagram Nhóm 2 - ChatBox, Booking & Thanh toán](docs/.XML_File/khbooth-class-diagram-2-chat-booking-thanh-toan.png)

</details>

### Kiến trúc cơ sở dữ liệu (PostgreSQL — 35 Entities TypeORM)

Toàn bộ mô hình dữ liệu quan hệ được vẽ chi tiết trong cặp ERD chuẩn hóa [`khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio`](docs/.XML_File/khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio), [`khbooth-erd-3-12-chat-booking-thanh-toan.drawio`](docs/.XML_File/khbooth-erd-3-12-chat-booking-thanh-toan.drawio) và bản tổng hợp [`docs/photobooth-erd.drawio`](docs/photobooth-erd.drawio):

| Nhóm miền dữ liệu | Các thực thể (Tables / Entities) | Vai trò chính |
| :--- | :--- | :--- |
| **Xác thực & Người dùng (5)** | `accounts`, `customers`, `photo_sessions`, `registration_otps`, `password_resets` | Tài khoản trung tâm, hồ sơ khách hàng, xác thực OTP đăng ký & khôi phục mật khẩu, OAuth 2.0. |
| **Khung ảnh & Media (6)** | `type_style`, `frame`, `photo`, `gifs`, `recordings`, `session_results` | Phân loại khung, tọa độ slot (`layout_config` JSONB), ảnh thành phẩm, ảnh GIF, video hậu trường BTS và kết quả phiên chụp. |
| **Phòng chụp nhóm (3)** | `room`, `room_participant`, `room_shared_documents` | Quản lý phòng chụp đa camera, trạng thái thành viên và tài liệu canvas chỉnh sửa cộng tác. |
| **Mạng xã hội & Kiểm duyệt (8)** | `posts`, `comments`, `post_likes`, `post_repost`, `saved_collection`, `saved_post`, `content_reports`, `notification` | Bài viết đánh giá/chia sẻ, bình luận lồng nhau (`parent_comment_id`), bộ sưu tập lưu trữ, báo cáo vi phạm đa hình (`target_type`) và thông báo realtime. |
| **Đặt lịch & Thanh toán (6)** | `booking`, `booking_frame`, `booking_addon`, `addon`, `payment`, `refund` | Đặt lịch sự kiện theo khung giờ, phụ kiện đi kèm, thanh toán VietQR SePay/ZaloPay (`idempotency_key`) và quy trình hoàn tiền. |
| **Gói thành viên (2)** | `subscription_plan`, `user_subscription` | Quản lý các hạng gói (`free`, `plus`, `pro`), chu kỳ gia hạn và quyền lợi người dùng. |
| **AI ChatBox (2)** | `chat_sessions`, `chat_messages` | Phiên hội thoại chuyển chế độ `ai -> waiting_admin -> admin -> resolved` kèm metadata JSONB. |
| **Google Drive & Cấu hình (3)** | `drive_export`, `drive_export_item`, `app_settings` | Theo dõi thư mục xuất album (`source_type`, `share_mode: MEMBERS | LINK`), hạn lưu trữ TTL và cấu hình hệ thống. |

### Vòng đời trạng thái Booking, Thanh toán & Hoàn tiền

> Sơ đồ nguồn: [`docs/.XML_File/khbooth-state-3-13-booking-payment.drawio`](docs/.XML_File/khbooth-state-3-13-booking-payment.drawio)

```mermaid
stateDiagram-v2
 [*] --> pending_payment: Tạo Booking & Payment (pending)
 pending_payment --> confirmed: Webhook SePay/ZaloPay hợp lệ (Payment = paid)
 pending_payment --> expired: BookingScheduler quét quá 15 phút (Payment = cancelled)
 pending_payment --> cancelled_unpaid: Khách hàng hủy trước khi thanh toán (Payment = cancelled)

 confirmed --> in_progress: Admin/Nhân viên mở booth tại sự kiện
 confirmed --> completed: Admin cập nhật hoàn thành trực tiếp
 in_progress --> completed: Xác nhận kết thúc sự kiện & xuất Google Drive

 confirmed --> refund_pending: Khách hàng hủy sau thanh toán (Booking = cancelled, tạo Refund pending)
 refund_pending --> refund_processed: Admin duyệt hoàn tiền (Payment = refunded)
 refund_pending --> refund_rejected: Admin từ chối hoàn tiền kèm lý do (Payment giữ paid)

 completed --> [*]
 expired --> [*]
 cancelled_unpaid --> [*]
 refund_processed --> [*]
 refund_rejected --> [*]
```

---

## 6. Ngăn xếp công nghệ (Tech Stack)

| Tầng hệ thống | Công nghệ & Thư viện cốt lõi |
| :--- | :--- |
| **Front-end (SPA)** | React 19, TypeScript 6, Vite 8, React Router 7, Ant Design 6, Tailwind CSS 3.4, Zustand 5, TanStack React Query 5, `i18next` (song ngữ `vi` / `en`), Recharts 3, Lucide Icons. |
| **Edge AI & Graphics (Client)** | `@mediapipe/tasks-vision` (FaceLandmarker làm đẹp da), `@imgly/background-removal` + `onnxruntime-web` (tách nền Web Worker), `konva` & `react-konva`, `gifshot`, `html2canvas`, `qrcode.react`, `@zxing/browser`. |
| **Back-end & Realtime** | NestJS 11, TypeScript 5.7, Express 5, TypeORM 1.1, Socket.IO 4.8 (5 namespaces), Passport (JWT, Local, Google, Facebook), `sharp` 0.35, `@nestjs/schedule`, `@nestjs/event-emitter`, `@nestjs/throttler`, Helmet, Compression, Winston, Swagger/OpenAPI. |
| **Data & Storage** | PostgreSQL (Neon Serverless, SSL), Redis (Upstash via `ioredis`), Cloudflare R2 (AWS SDK S3 v3). |
| **Dịch vụ tích hợp** | LiveKit Server/Client SDK (WebRTC SFU), SePay VietQR & ZaloPay v2, Groq / Google Gemini / OpenRouter LLM API, Google Drive API v3 (`@googleapis/drive`), Nodemailer (SMTP). |
| **Công cụ & Triển khai** | `pnpm`, Oxlint, ESLint, Prettier, Jest & Supertest, GitHub Actions, AWS EC2 + PM2 (Back-end), Vercel (Front-end). |

---

## 7. Cấu trúc thư mục dự án

```text
photobooth-KH/
├── Back-end/
│ └── photobooth-backend/ # NestJS 11 API + 5 Socket.IO Gateways
│ ├── src/
│ │ ├── config/ # app, database, jwt, mail, r2, s3, sepay, zalopay
│ │ ├── database/ # schema.sql & các file SQL migration
│ │ └── modules/ # 23 module nghiệp vụ & hạ tầng
│ ├── scripts/ # google-drive-auth.ts (lấy refresh token Drive)
│ ├── ecosystem.config.cjs # Cấu hình PM2 production (fork, instances: 1)
│ └── Photobooth-API.postman_collection.json
├── Front-end/
│ └── photobooth-frontend/ # Vite 8 + React 19 SPA
│ ├── public/ # MediaPipe WASM, face_landmarker.task, assets mẫu
│ ├── src/
│ │ ├── api/ # Axios client & API endpoints
│ │ ├── components/ # UI dùng chung, luồng chụp 6 bước, social
│ │ ├── features/ # Luồng chụp nhóm realtime & LiveKit Voice
│ │ ├── i18n/ # Đa ngôn ngữ Việt / Anh (5 bộ locale)
│ │ ├── pages/ # Trang Public, User, Auth & Admin Portal
│ │ ├── routes/ # Định tuyến & phân quyền (UserGuard, AdminGuard)
│ │ ├── stores/ # Zustand client stores
│ │ └── utils/ # CV tự đục lỗ frame, xử lý ảnh, R2 URL
│ └── vercel.json # Rewrite /r2-proxy & SPA fallback
├── collections/ # Postman collection cho phân hệ Social Media
├── docs/
│ ├── khbooth/ # Sơ đồ kiến trúc mới (.drawio), Use Case (.svg), Activity (.xml), Sequence (.drawio)
│ ├── .XML_File/ # Ảnh PNG kiến trúc/Class/Use Case, ERD 3-11/3-12, State 3-13/3-14, UC-01..UC-14
│ ├── photobooth-erd.drawio # Bản ERD tổng hợp
│ └── demo-auto-punch-frame-flow.mp4
├── frames/ # Tài nguyên khung ảnh mẫu
└── .github/workflows/ # CI/CD deploy EC2 & Cron dọn dẹp Google Drive
```

### Tóm tắt 23 Modules Back-end & 5 WebSocket Namespaces

- **Xác thực & Tài khoản:** `auth`, `accounts`, `customers`, `mail`
- **Photobooth & Media:** `frames`, `type-styles`, `photos`, `gifs`, `recordings`, `session-results`, `storage`, `drive-exports`
- **Chụp nhóm & Thời gian thực:** `rooms`, `redis`, `notifications`, `chatbox`
- **Đặt lịch, Gói & Thanh toán:** `bookings`, `addons`, `subscriptions`
- **Mạng xã hội & Kiểm duyệt:** `posts`, `comments`, `social`, `moderation`
- **5 Socket.IO Namespaces:** `/rooms` (phòng chụp nhóm & shared edit) · `/notifications` (thông báo JWT) · `/bookings` (đồng bộ slot đặt lịch & thanh toán) · `/chat` (AI ChatBox & hỗ trợ Admin) · `/social` (tương tác cộng đồng realtime).

---

## 8. Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **Node.js:** `>= 22.x`
- **Package Manager:** `pnpm` (dự án chuẩn hóa dùng `pnpm`, không dùng `npm`/`yarn`)
- **Hạ tầng dữ liệu tối thiểu:** PostgreSQL (khuyến nghị Neon hoặc local Postgres) và **Redis** (`REDIS_URL` bắt buộc để khởi chạy Back-end).

### Bước 1: Clone mã nguồn và cài đặt thư viện

```bash
git clone <repository-url>
cd photobooth-KH

# Cài đặt dependencies cho Back-end
cd Back-end/photobooth-backend
pnpm install

# Cài đặt dependencies cho Front-end
cd ../../Front-end/photobooth-frontend
pnpm install
```

### Bước 2: Cấu hình biến môi trường (`.env`)

#### Back-end (`Back-end/photobooth-backend/.env`)
Sao chép từ `.env.example` và điền các giá trị thực tế của bạn:

```env
# --- 1. Core Application (Bắt buộc) ---
PORT=3000
NODE_ENV=development
APP_NAME=KH-BOOTH API
API_PREFIX=api/v1
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173

# --- 2. PostgreSQL / Neon (Bắt buộc) ---
DB_HOST=<your-postgres-host>
DB_PORT=5432
DB_USERNAME=<your-db-username>
DB_PASSWORD=<your-db-password>
DB_NAME=Photobooth
DB_SSL=true
DB_SYNCHRONIZE=true
DB_LOGGING=false

# --- 3. JWT Authentication (Bắt buộc) ---
JWT_SECRET=<your-jwt-secret>
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=<your-jwt-refresh-secret>
JWT_REFRESH_EXPIRES_IN=30d

# --- 4. Redis / Upstash (Bắt buộc — lock phân tán, idempotency, raw buffer) ---
REDIS_URL=rediss://default:<password>@<host>:6379

# --- 5. Cloudflare R2 / S3 Storage (Bắt buộc khi upload ảnh/frame) ---
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=<your-r2-access-key>
R2_SECRET_ACCESS_KEY=<your-r2-secret-key>
R2_BUCKET=<your-bucket-name>
R2_PUBLIC_URL=https://<your-r2-public-domain>

# --- 6. SMTP Email (OTP đăng ký, quên mật khẩu & thông báo) ---
MAIL_HOST=smtp.gmail.com
MAIL_PORT=465
MAIL_SECURE=true
MAIL_USER=<your-email@gmail.com>
MAIL_PASSWORD=<your-16-char-app-password>
MAIL_FROM=KH-BOOTH <your-email@gmail.com>

# --- 7. OAuth 2.0 (Google & Facebook — Tùy chọn) ---
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>
GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback
FACEBOOK_APP_ID=<your-facebook-app-id>
FACEBOOK_APP_SECRET=<your-facebook-app-secret>
FACEBOOK_CALLBACK_URL=http://localhost:3000/api/v1/auth/facebook/callback

# --- 8. LiveKit WebRTC (Bắt buộc cho chụp nhóm đa camera) ---
LIVEKIT_URL=wss://<your-project>.livekit.cloud
LIVEKIT_API_KEY=<your-livekit-api-key>
LIVEKIT_API_SECRET=<your-livekit-api-secret>
SHARED_EDIT_DURATION_SECONDS=300

# --- 9. Cổng thanh toán SePay VietQR / ZaloPay (Tùy chọn) ---
PAYMENT_PROVIDER=sepay
SEPAY_BANK_CODE=<bank-code>
SEPAY_BANK_NAME=<bank-name>
SEPAY_ACCOUNT_NUMBER=<account-number>
SEPAY_ACCOUNT_NAME=<account-holder-name>
SEPAY_ORDER_PREFIX=KHBOOTH
SEPAY_WEBHOOK_API_KEY=<your-sepay-webhook-key>
# Hoặc cấu hình ZALOPAY_APP_ID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_ENDPOINT...

# --- 10. AI ChatBox Failover Providers (Tùy chọn — có Local Engine dự phòng) ---
GROQ_API_KEY=<your-groq-key>
GEMINI_API_KEY=<your-gemini-key>
OPENROUTER_API_KEY=<your-openrouter-key>

# --- 11. Google Drive Export & Cron Cleanup (Tùy chọn) ---
GOOGLE_DRIVE_CLIENT_ID=<your-drive-client-id>
GOOGLE_DRIVE_CLIENT_SECRET=<your-drive-client-secret>
GOOGLE_DRIVE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_DRIVE_REFRESH_TOKEN=<your-drive-refresh-token>
DRIVE_TTL_DAYS=7
DRIVE_REMIND_BEFORE_DAYS=1
CRON_SECRET=<your-cron-secret>

# --- 12. Cửa sổ thời gian chụp Booking (Tùy chọn) ---
BOOKING_CAPTURE_EARLY_MINUTES=15
BOOKING_CAPTURE_GRACE_MINUTES=15
```

> **Mẹo lấy `GOOGLE_DRIVE_REFRESH_TOKEN`:** Từ thư mục gốc, chạy `pnpm run drive:auth` để thực hiện luồng cấp quyền Google Drive OAuth và nhận refresh token.

#### Front-end (`Front-end/photobooth-frontend/.env`)

```env
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_GIPHY_API_KEY=<your-giphy-api-key>
# Tùy chọn:
# VITE_R2_PUBLIC_URL=https://<your-r2-public-domain>
# VITE_ALLOWED_HOST=<your-tunnel-domain>
```

### Bước 3: Khởi tạo / Migration cơ sở dữ liệu (khi `DB_SYNCHRONIZE=false`)

Trong môi trường staging/production khi tắt `DB_SYNCHRONIZE`, hãy chạy lần lượt các tệp SQL trong `Back-end/photobooth-backend/src/database/`:
- Schema gốc: `src/database/schema.sql`
- Các bản migration bổ sung: `group-photo-history-migration.sql`, `group-shared-editing-migration.sql`, `social-moderation-migration.sql`, `subscription-tier-migration.sql` và thư mục `src/database/migrations/` (`booking-booth-capture-migration.sql`, `drive-export-migration.sql`, `group-lobby-timeout-migration.sql`, `session-result-media-relations-migration.sql`).

### Bước 4: Khởi chạy ứng dụng

Mở 2 cửa sổ terminal riêng biệt:

```bash
# Terminal 1 — Back-end (NestJS watch mode)
cd Back-end/photobooth-backend
pnpm run start:dev
```

```bash
# Terminal 2 — Front-end (Vite dev server)
cd Front-end/photobooth-frontend
pnpm run dev
```

### Địa chỉ truy cập cục bộ
- **Ứng dụng Web (Front-end):** `http://localhost:5173` *(Vite tự proxy `/api`, `/socket.io` sang `localhost:3000` và `/r2-proxy` sang Cloudflare R2)*
- **API Base URL:** `http://localhost:3000/api/v1`
- **Tài liệu API (Swagger UI):** `http://localhost:3000/api/v1/docs`
- **Health Check:** `http://localhost:3000/health`

### Kiểm thử & Đóng gói

```bash
# Back-end: Build, Lint & Tests
cd Back-end/photobooth-backend
pnpm run build
pnpm run lint
pnpm run test
pnpm run test:e2e

# Front-end: Typecheck + Build & Lint (Oxlint)
cd Front-end/photobooth-frontend
pnpm run build
pnpm run lint
```

---

## 9. Triển khai & Vận hành (CI/CD)

- **Front-end (Vercel):** Cấu hình tại [`Front-end/photobooth-frontend/vercel.json`](Front-end/photobooth-frontend/vercel.json), bao gồm SPA fallback (`/(.*) -> /index.html`) và proxy `/r2-proxy/:path*` sang Cloudflare R2 nhằm đảm bảo `HTML5 Canvas` tải ảnh khung mà không bị chặn CORS.
- **Back-end (AWS EC2 + PM2):** Triển khai tự động qua GitHub Actions ([`.github/workflows/deploy-backend-ec2.yml`](.github/workflows/deploy-backend-ec2.yml)) bằng Node 22 + `pnpm`, reload PM2 theo [`Back-end/photobooth-backend/ecosystem.config.cjs`](Back-end/photobooth-backend/ecosystem.config.cjs) và kiểm tra sức khỏe tại `http://127.0.0.1:3000/health`.
 > **Lưu ý vận hành:** `ecosystem.config.cjs` cố định `exec_mode: 'fork'` và **`instances: 1`** vì một số trạng thái đồng bộ thời gian thực của phòng chụp nhóm (`captureSequences`, `sharedLocks`, `RoomFrameSelectionStore`) hiện đang giữ trong bộ nhớ tiến trình. Nếu scale ngang nhiều instance trong tương lai, cần chuyển các state này sang Redis + Socket.IO Redis Adapter.
- **Tự động dọn dẹp Google Drive:** Workflow [`.github/workflows/drive-cleanup.yml`](.github/workflows/drive-cleanup.yml) chạy định kỳ mỗi ngày lúc `20:00 UTC` (`03:00` giờ Việt Nam), gọi `POST /api/v1/internal/drive-cleanup` kèm header `x-cron-secret`.

---

## 10. Danh mục sơ đồ & tài liệu thiết kế

Toàn bộ sơ đồ kiến trúc, đặc tả nghiệp vụ UML và bộ kiểm thử API được lưu trữ có tổ chức trong kho mã nguồn:

| Loại tài liệu / Sơ đồ | Đường dẫn trong dự án |
| :--- | :--- |
| **Kiến trúc hệ thống (4 sơ đồ `.drawio` + 1 `.png`)** | [`docs/khbooth/architecture/`](docs/khbooth/architecture/) (`khbooth-kien-truc-tong-the.drawio`, `khbooth-kien-truc-chup-don.drawio`, `khbooth-kien-truc-chup-nhom.drawio`, `khbooth-kien-truc-import-frame.drawio`) & [`khbooth-kien-truc-tong-the-3-5.png`](docs/.XML_File/khbooth-kien-truc-tong-the-3-5.png) |
| **Use Case Diagrams (5 `.svg` + 3 `.png`)** | [`docs/khbooth/usecases/`](docs/khbooth/usecases/) & [`docs/.XML_File/`](docs/.XML_File/) |
| **Class Diagrams (`.png` + `.xml`)** | [`khbooth-class-diagram-tong-hop.png`](docs/.XML_File/khbooth-class-diagram-tong-hop.png), [`khbooth-class-diagram-1-tai-khoan-media-cong-dong.png`](docs/.XML_File/khbooth-class-diagram-1-tai-khoan-media-cong-dong.png), [`khbooth-class-diagram-2-chat-booking-thanh-toan.png`](docs/.XML_File/khbooth-class-diagram-2-chat-booking-thanh-toan.png) |
| **ERD Cơ sở dữ liệu (35 bảng)** | [`khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio`](docs/.XML_File/khbooth-erd-3-11-tai-khoan-media-cong-dong.drawio), [`khbooth-erd-3-12-chat-booking-thanh-toan.drawio`](docs/.XML_File/khbooth-erd-3-12-chat-booking-thanh-toan.drawio), [`docs/photobooth-erd.drawio`](docs/photobooth-erd.drawio) |
| **State Machines & Navigation** | [`khbooth-state-3-13-booking-payment.drawio`](docs/.XML_File/khbooth-state-3-13-booking-payment.drawio), [`khbooth-state-3-14-phong-chup-nhom.drawio`](docs/.XML_File/khbooth-state-3-14-phong-chup-nhom.drawio), [`khbooth-dieu-huong-3-15.drawio`](docs/.XML_File/khbooth-dieu-huong-3-15.drawio) |
| **Activity & Sequence (UC-01 → UC-14)** | [`docs/khbooth/activity/`](docs/khbooth/activity/), [`docs/khbooth/sequence/uc14-sequence-lam-dep-tach-nen.drawio`](docs/khbooth/sequence/uc14-sequence-lam-dep-tach-nen.drawio), [`docs/.XML_File/`](docs/.XML_File/) |
| **Video Demo Auto-Punch Frame** | [`docs/demo-auto-punch-frame-flow.mp4`](docs/demo-auto-punch-frame-flow.mp4) |
| **Postman API Collections** | [`Back-end/photobooth-backend/Photobooth-API.postman_collection.json`](Back-end/photobooth-backend/Photobooth-API.postman_collection.json) & [`collections/Social_Media_Postman_Collection.json`](collections/Social_Media_Postman_Collection.json) |
