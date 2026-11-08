# Spec — Chat User ↔ Admin (handoff từ chat AI)

> Trạng thái: **bản đề xuất để review**. Phần "Quyết định cần bạn chốt" ở mục 12 là chỗ mình cần bạn đánh giá nhất.
> Mình chưa thấy code chat AI hiện tại, nên tên endpoint/service dưới đây là đề xuất — bạn đối chiếu với những gì đang có.

---

## 1. Bối cảnh & mục tiêu

Hiện có khung chat + chat với AI (`chat_sessions`, `chat_messages`). Một số nội dung nhạy cảm (tiêu biểu là **booking**: đổi/hủy lịch, trạng thái thanh toán, hoàn tiền, khiếu nại) AI không nên tự trả lời mà cần **Admin** tư vấn.

Mục tiêu:

1. **Giữ nguyên** logic chat với AI.
2. Có **cơ chế tự động nhận diện** nội dung cần admin, rồi chuyển cuộc trò chuyện sang admin.
3. Admin xem được toàn bộ ngữ cảnh trước đó (không bắt user kể lại), trả lời realtime.
4. Hệ thống chỉ có 2 role (`ADMIN`, `USER`) — không có staff — nên mô hình "admin nhận cuộc trò chuyện" giữ đơn giản.

---

## 2. Hướng làm tóm tắt

| # | Quyết định | Lý do | Phương án đã loại |
|---|---|---|---|
| 1 | **Dùng lại `chat_sessions`/`chat_messages`**, thêm `mode` cho session thay vì tạo bảng ticket riêng | Giữ nguyên khung chat; admin thấy cả đoạn chat với AI làm ngữ cảnh; ít bảng mới | Bảng `support_conversation` riêng (sạch về ngữ nghĩa nhưng phải đồng bộ lịch sử AI sang) |
| 2 | Session có **máy trạng thái 3 mode**: `ai` → `waiting_admin` → `admin` | Rõ ai đang trả lời; chặn AI chen vào khi admin đang xử lý | Cờ `is_admin_handling` boolean (không biểu diễn được trạng thái "đang chờ") |
| 3 | Nhận diện cần admin theo **3 tầng**: user chủ động → luật cứng → AI tự gọi tool | Luật cứng đảm bảo chủ đề nhạy cảm không phụ thuộc "tâm trạng" của model; tool call xử lý các ca mơ hồ | Chỉ dùng LLM phân loại (tốn thêm 1 lần gọi, không chắc chắn); chỉ dùng từ khóa (dễ sót) |
| 4 | Khi phát hiện, AI **đề xuất** chuyển (có nút xác nhận), không tự chuyển ngầm | Tôn trọng người dùng, tránh admin bị spam do nhận diện nhầm | Tự chuyển ngay (trừ khi user yêu cầu rõ ràng) |
| 5 | Tin nhắn **không gửi cho LLM** khi session ở mode `waiting_admin`/`admin`; tin của admin **không đưa lại vào ngữ cảnh AI** | Thông tin booking/thanh toán là nhạy cảm, không nên đi sang nhà cung cấp LLM | Gửi toàn bộ lịch sử cho AI như cũ |
| 6 | Realtime qua **gateway `/chat` riêng** + tái dùng **bảng `notification`** | Đúng pattern Event-Driven đã có; `notification.type` là `varchar(50)` nên thêm loại mới không cần migration | Nhét vào `/notifications` hoặc `/social` |

---

## 3. Máy trạng thái của session

```
              user xác nhận / user yêu cầu rõ
   ┌────────┐ ───────────────────────────────► ┌───────────────┐
   │   ai   │                                  │ waiting_admin │ ◄──┐
   └────────┘ ◄─────────────────────────────── └───────────────┘    │ admin release
     ▲   ▲        user hủy yêu cầu                    │              │
     │   │                                            │ admin claim  │
     │   │                                            ▼              │
     │   │            admin resolve               ┌───────┐          │
     │   └─────────────────────────────────────── │ admin │ ─────────┘
     │                                            └───────┘
     └── (auto-resolve nếu im lặng quá N giờ — cron)
```

| Từ | Sang | Ai kích hoạt | Điều kiện |
|---|---|---|---|
| `ai` | `waiting_admin` | User | Bấm "Chat với admin" hoặc xác nhận gợi ý của AI |
| `waiting_admin` | `ai` | User | Hủy yêu cầu |
| `waiting_admin` | `admin` | Admin | Bấm "Nhận" — **atomic**, chỉ 1 admin thắng |
| `admin` | `waiting_admin` | Admin | "Trả lại hàng chờ" (không xử lý được / hết ca) |
| `admin` | `ai` | Admin (hoặc cron) | "Kết thúc tư vấn" / không hoạt động quá N giờ |

Mọi chuyển trạng thái đi qua **một hàm duy nhất** (`ChatSessionsService.transition(...)`) kiểm tra bảng trên — không cho controller tự `update mode`.

---

## 4. Cơ chế tự động nhận diện "cần admin"

### Tầng 1 — User chủ động
- Nút cố định **"Chat với admin"** trong khung chat.
- Hoặc câu như "cho mình gặp admin", "nói chuyện với người thật" (khớp luật Tầng 2 nhóm `explicit`).
- Hai cách này **chuyển ngay**, không cần hỏi lại.

### Tầng 2 — Luật cứng (chạy **trước** khi gọi AI)
Chuẩn hóa tin nhắn (lowercase + bỏ dấu tiếng Việt) rồi khớp regex theo nhóm:

| Nhóm (`category`) | Ví dụ mẫu (đã bỏ dấu) | Ghi chú |
|---|---|---|
| `explicit` | `gap (admin\|nhan vien\|nguoi that)` | Chuyển ngay |
| `booking` | `huy lich`, `doi lich`, `dat lich`, `booking cua toi` | Chỉ nhóm **giao dịch/cá nhân hóa** — xem câu hỏi mở #2 |
| `payment` | `thanh toan`, `chuyen khoan`, `momo`, `payos`, `sepay`, `bi tru tien` | |
| `refund` | `hoan tien`, `refund` | |
| `complaint` | `khieu nai`, `phan nan` | |

- Khớp luật → **không gọi AI**, AI không tự trả lời nội dung đó; hệ thống đăng 1 tin gợi ý chuyển admin (mục 6).
- Ưu điểm phụ: tiết kiệm lượt gọi LLM cho đúng những câu nhạy cảm.
- Danh sách luật để ở **config** (không hard-code trong service) để chỉnh mà không sửa logic.

### Tầng 3 — AI tự gọi tool (cho ca mơ hồ)
Khai báo cho model 1 tool, ví dụ:

```json
{
  "name": "request_admin_support",
  "description": "Gọi khi câu hỏi cần nhân viên: thông tin riêng của khách (lịch đặt, thanh toán), yêu cầu thay đổi/hủy, khiếu nại, hoặc bạn không chắc câu trả lời đúng.",
  "parameters": { "category": "booking|payment|refund|complaint|other", "reason": "string" }
}
```

- Model gọi tool → backend **không thực thi ngầm**, chỉ biến thành tin gợi ý chuyển admin (giống Tầng 2).
- Nếu SDK AI đang dùng không có function calling: thay bằng yêu cầu model trả về JSON có cờ `needs_admin` và parse (kém ổn định hơn, nên có validate).
- System prompt bổ sung: *không tự khẳng định trạng thái đặt lịch/thanh toán/hoàn tiền; không hứa thay admin.*

### Chống lặp / spam gợi ý
- User bấm **"Tiếp tục với AI"** → ghi `declined_at` vào `metadata` của tin gợi ý; **không gợi ý lại trong N tin nhắn tiếp theo** (đề xuất N = 5), trừ khi Tầng 1 (user tự yêu cầu).

---

## 5. Thay đổi database

### 5.1. `chat_sessions` — thêm cột

```typescript
export enum ChatMode {
  AI = 'ai',
  WAITING_ADMIN = 'waiting_admin',
  ADMIN = 'admin',
}

export enum HandoffCategory {
  BOOKING = 'booking',
  PAYMENT = 'payment',
  REFUND = 'refund',
  COMPLAINT = 'complaint',
  OTHER = 'other',
}

// Thêm vào entity ChatSession hiện có (giữ nguyên id, account_id, title, created_at, updated_at)

@Column({ type: 'enum', enum: ChatMode, default: ChatMode.AI })
mode: ChatMode;

@Column({ type: 'enum', enum: HandoffCategory, nullable: true })
handoff_category: HandoffCategory | null;

@Column({ type: 'varchar', length: 500, nullable: true })
handoff_reason: string | null;

@Column({ type: 'timestamptz', nullable: true })
handoff_requested_at: Date | null;

/** Admin đang nhận cuộc trò chuyện (null khi mode != 'admin') */
@Column({ nullable: true })
assigned_admin_id: string | null;

@ManyToOne(() => Account, { nullable: true })
@JoinColumn({ name: 'assigned_admin_id' })
assigned_admin: Account | null;

/** Ngữ cảnh booking nếu cuộc hỏi liên quan 1 lượt đặt cụ thể (tuỳ chọn) */
@Column({ nullable: true })
booking_id: string | null;

@Column({ type: 'timestamptz', nullable: true })
last_message_at: Date | null;

/** Dùng timestamp thay vì bộ đếm unread để không bị lệch số */
@Column({ type: 'timestamptz', nullable: true })
user_last_read_at: Date | null;

@Column({ type: 'timestamptz', nullable: true })
admin_last_read_at: Date | null;
```

Index:
- `@Index(['mode', 'handoff_requested_at'])` — hộp thư admin (lọc hàng chờ, cũ nhất trước)
- `@Index(['assigned_admin_id', 'mode'])` — "cuộc trò chuyện của tôi"
- `@Index(['account_id', 'last_message_at'])` — danh sách chat của user

### 5.2. `chat_messages` — thêm giá trị role + người gửi

```typescript
// role enum hiện tại: user | assistant | system  →  thêm 'admin'
@Column({ type: 'enum', enum: ['user', 'assistant', 'system', 'admin'] })
role: ChatRole;

/** Người gửi thực tế (user hoặc admin). null với assistant/system */
@Column({ nullable: true })
sender_account_id: string | null;
```

- Index `(session_id, created_at)` để phân trang theo cursor.
- **Migration:** `role` đang là enum Postgres → cần `ALTER TYPE ... ADD VALUE 'admin'`. Lưu ý: giá trị mới không dùng được trong cùng transaction với lúc thêm; nếu muốn đỡ rắc rối, đổi `role` sang `varchar(20)` + validate ở app (giống cách `notification.type` đang làm).
- **Role luôn do server gán** từ JWT (`ADMIN` → `admin`, `USER` → `user`), không nhận từ body request.

Tin nhắn "sự kiện" (ví dụ *"Đã chuyển cho admin"*, *"Admin Linh đã tham gia"*, *"Cuộc tư vấn đã kết thúc"*) dùng `role = 'system'` + `metadata`:

```json
{ "event": "handoff_requested" | "admin_joined" | "admin_released" | "resolved" }
```

Tin **gợi ý chuyển admin** dùng `role = 'assistant'` (để hiện như AI nói) + `metadata`:

```json
{
  "type": "handoff_suggestion",
  "category": "booking",
  "source": "rule" | "llm",
  "status": "pending" | "accepted" | "declined"
}
```

→ FE thấy `type = handoff_suggestion` và `status = pending` thì vẽ 2 nút **[Chat với admin] [Tiếp tục với AI]**.

### 5.3. `notification` — chỉ thêm giá trị enum ở TypeScript

```typescript
CHAT_HANDOFF_REQUESTED = 'chat_handoff_requested', // gửi cho các admin
CHAT_ADMIN_REPLIED     = 'chat_admin_replied',     // gửi cho user khi đang offline
CHAT_RESOLVED          = 'chat_resolved',          // tuỳ chọn
```
`entity_type = 'chat_session'`, `entity_id = session.id`, `action_url = '/chat?session=<id>'` (admin: `/admin/chat?session=<id>`). Cột `type` là `varchar(50)` → **không cần migration**.

---

## 6. Luồng chính

```
USER gửi tin ──► POST /chat/sessions/:id/messages
                   │
                   ├─ mode = ai
                   │     ├─ khớp luật Tầng 1/2 ──► lưu tin user → đăng tin gợi ý (không gọi AI)
                   │     └─ không khớp ──► gọi AI (kèm tool request_admin_support)
                   │            ├─ AI gọi tool ──► đăng tin gợi ý
                   │            └─ AI trả lời thường ──► lưu tin assistant
                   │
                   └─ mode = waiting_admin | admin
                         └─ chỉ lưu tin + phát event cho admin (KHÔNG gọi AI)

USER bấm [Chat với admin] ──► POST /chat/sessions/:id/handoff
        → transition ai → waiting_admin
        → tin system "Đã chuyển cho admin…" + tin system "Admin sẽ phản hồi sớm"
        → event 'chat.handoff_requested' → NotificationListener → notification cho từng admin
        → gateway: emit 'inbox:changed' vào room admin:inbox

ADMIN bấm [Nhận] ──► POST /admin/chat/sessions/:id/claim
        → UPDATE có điều kiện (atomic), 0 dòng ảnh hưởng ⇒ 409 "đã có admin khác nhận"
        → tin system "Admin <tên> đã tham gia"
        → gateway: emit 'chat:session-updated' cho user + 'inbox:changed' cho admin khác

ADMIN trả lời ──► POST /admin/chat/sessions/:id/messages
        → lưu role='admin'; emit 'chat:message'; nếu user offline → notification CHAT_ADMIN_REPLIED

ADMIN bấm [Kết thúc] ──► POST /admin/chat/sessions/:id/resolve
        → transition admin → ai; tin system "Cuộc tư vấn đã kết thúc, bạn có thể tiếp tục hỏi AI"
```

### Claim atomic (tránh 2 admin cùng nhận)

```typescript
const result = await this.sessionRepo
  .createQueryBuilder()
  .update(ChatSession)
  .set({ mode: ChatMode.ADMIN, assigned_admin_id: adminId })
  .where('id = :id AND mode = :waiting AND assigned_admin_id IS NULL', {
    id: sessionId,
    waiting: ChatMode.WAITING_ADMIN,
  })
  .execute();

if (result.affected === 0) {
  throw new ConflictException('Cuộc trò chuyện đã có admin khác nhận hoặc không còn chờ.');
}
```

### Skeleton phát hiện luật cứng

```typescript
@Injectable()
export class HandoffDetector {
  constructor(@Inject(HANDOFF_RULES) private readonly rules: HandoffRule[]) {}

  detect(text: string): { category: HandoffCategory | 'explicit' } | null {
    const t = normalizeVi(text); // lowercase + bỏ dấu
    for (const rule of this.rules) {
      if (rule.patterns.some((p) => p.test(t))) return { category: rule.category };
    }
    return null;
  }
}
```

### Xử lý tin nhắn user (rút gọn)

```typescript
async sendUserMessage(sessionId: string, accountId: string, content: string) {
  const session = await this.getOwnedSession(sessionId, accountId);
  const msg = await this.saveMessage(session, { role: 'user', content, sender_account_id: accountId });
  this.events.emit('chat.message.created', msg);

  if (session.mode !== ChatMode.AI) {
    this.events.emit('chat.user_message_to_admin', msg); // KHÔNG gọi AI
    return msg;
  }

  const hit = this.detector.detect(content);
  if (hit && !this.recentlyDeclined(session)) {
    return this.postHandoffSuggestion(session, hit.category, 'rule');
  }

  const ai = await this.aiService.reply(this.buildAiContext(session), { tools: [REQUEST_ADMIN_TOOL] });
  if (ai.toolCall?.name === 'request_admin_support') {
    return this.postHandoffSuggestion(session, ai.toolCall.args.category, 'llm', ai.toolCall.args.reason);
  }
  return this.saveMessage(session, { role: 'assistant', content: ai.text });
}
```

`buildAiContext` **loại bỏ** tin `role = 'admin'` và các tin `system` dạng sự kiện khỏi ngữ cảnh gửi LLM (xem mục 9).

---

## 7. REST API

### Phía User

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/chat/sessions/:id/messages?cursor&limit` | Lịch sử tin nhắn (cursor theo `created_at,id`) |
| `POST` | `/chat/sessions/:id/messages` | Gửi tin — tự rẽ nhánh AI / admin theo `mode` |
| `POST` | `/chat/sessions/:id/handoff` | Yêu cầu chuyển admin `{ category?, reason? }` (nút hoặc xác nhận gợi ý) |
| `POST` | `/chat/sessions/:id/handoff/cancel` | Hủy yêu cầu / chọn "Tiếp tục với AI" (`waiting_admin` → `ai`) |
| `POST` | `/chat/sessions/:id/read` | Cập nhật `user_last_read_at` |

### Phía Admin (`@Roles(ADMIN)`)

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/admin/chat/sessions/summary` | Số chờ nhận / của tôi / đã xử lý hôm nay (thẻ thống kê) |
| `GET` | `/admin/chat/sessions?mode&assigned=me&category&search&page&limit` | Hộp thư (mặc định `waiting_admin`, cũ nhất trước) |
| `GET` | `/admin/chat/sessions/:id/messages` | Toàn bộ lịch sử **kể cả đoạn chat với AI** |
| `POST` | `/admin/chat/sessions/:id/claim` | Nhận cuộc trò chuyện (atomic) |
| `POST` | `/admin/chat/sessions/:id/messages` | Admin trả lời |
| `POST` | `/admin/chat/sessions/:id/release` | Trả lại hàng chờ |
| `POST` | `/admin/chat/sessions/:id/resolve` | Kết thúc tư vấn, trả về mode `ai` |
| `POST` | `/admin/chat/sessions/:id/read` | Cập nhật `admin_last_read_at` |

> Mọi endpoint user kiểm tra `session.account_id === user.id`. Endpoint admin chỉ cho thao tác khi session đang `waiting_admin`/`admin` (riêng `claim` bắt buộc `waiting_admin`; `messages`/`release`/`resolve` bắt buộc `assigned_admin_id === admin.id`).

---

## 8. Realtime — `ChatGateway` (namespace `/chat`)

```typescript
@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnGatewayConnection {
  handleConnection(client: Socket) {
    const payload = this.jwtService.verify(client.handshake.auth?.token); // sai token → disconnect
    client.data.user = payload;
    if (payload.role === 'ADMIN') client.join('admin:inbox');
  }

  // Khác /social: join phòng chat PHẢI kiểm tra quyền
  @SubscribeMessage('join:session')
  async onJoin(@MessageBody() sessionId: string, @ConnectedSocket() client: Socket) {
    const ok = await this.chatSessionsService.canAccess(sessionId, client.data.user);
    if (ok) client.join(`chat:${sessionId}`);
  }

  @OnEvent('chat.message.created')
  onMessage(msg: ChatMessage) {
    this.server.to(`chat:${msg.session_id}`).emit('chat:message', msg);
  }

  @OnEvent('chat.session.updated')
  onSessionUpdated(s: ChatSession) {
    this.server.to(`chat:${s.id}`).emit('chat:session-updated', { mode: s.mode, assigned_admin_id: s.assigned_admin_id });
    this.server.to('admin:inbox').emit('inbox:changed', { id: s.id, mode: s.mode });
  }
}
```

| Event (server → client) | Gửi tới | Khi nào |
|---|---|---|
| `chat:message` | room `chat:{sessionId}` | Có tin mới (user/assistant/admin/system) |
| `chat:session-updated` | room `chat:{sessionId}` | Đổi `mode` / admin nhận / trả lại |
| `inbox:changed` | room `admin:inbox` | Hàng chờ đổi (có yêu cầu mới, có người nhận) |

Ghi chú: tin của **user** gửi trong lúc `waiting_admin`/`admin` vẫn đẩy qua `chat:message` để admin thấy ngay; admin chưa nhận cuộc nào thì thấy qua `inbox:changed` + notification.

---

## 9. Tích hợp Notification

Tái dùng đúng pattern: service chỉ `emit` event → `NotificationListener` (đã có) thêm handler mới:

```typescript
@OnEvent('chat.handoff_requested')
async onHandoffRequested(session: ChatSession) {
  const admins = await this.accountsService.findAllByRole(Role.ADMIN);
  for (const admin of admins) {
    await this.notificationsService.create({
      recipient_account_id: admin.id,
      actor_account_id: session.account_id,
      type: NotificationType.CHAT_HANDOFF_REQUESTED,
      title: 'Có khách cần tư vấn',
      message: `Chủ đề: ${session.handoff_category}`,
      entity_type: 'chat_session',
      entity_id: session.id,
      action_url: `/admin/chat?session=${session.id}`,
    });
  }
}
```

- **Chống spam thông báo:** nếu đã có notification **chưa đọc** cùng `type` + `entity_id` cho người nhận thì **cập nhật** thay vì tạo mới (1 cuộc chat = tối đa 1 thông báo chưa đọc mỗi người).
- `CHAT_ADMIN_REPLIED` chỉ tạo khi user **không** đang ở trong room `chat:{id}` (offline / đang ở trang khác).
- Số admin ít (đồ án) nên fan-out theo từng admin là đủ.

---

## 10. Bảo mật & riêng tư

1. **Phân quyền:** user chỉ truy cập session của mình; admin endpoints dùng `RolesGuard`. Join room socket có kiểm tra quyền (khác `/social`).
2. **Role tin nhắn do server gán** từ JWT — không để client tự khai `role: 'admin'`.
3. **Không đưa nội dung nhạy cảm cho LLM:**
   - Mode `waiting_admin`/`admin`: tin nhắn **không** được gửi tới nhà cung cấp AI.
   - Khi quay lại mode `ai`: `buildAiContext` loại tin `admin` và các tin sự kiện; chỉ giữ phần hội thoại user ↔ AI trước handoff.
4. **Minh bạch với user:** UI nêu rõ khi chuyển sang admin, và admin xem được lịch sử trước đó (ghi 1 dòng ở màn xác nhận chuyển admin).
5. **Rate limit & giới hạn:** tối đa độ dài tin nhắn (vd 2000 ký tự), giới hạn số tin/phút/user; render nội dung dạng text (chống XSS).
6. **Audit:** ghi lại `claim` / `release` / `resolve` (ai, lúc nào) — dùng chung audit log với các thao tác khác của trang admin.
7. **Lưu trữ:** quyết định thời gian giữ tin nhắn (vd xóa/ẩn danh sau N tháng) — xem mục 12.

---

## 11. Edge cases cần xử lý

| Tình huống | Hướng xử lý đề xuất |
|---|---|
| Không admin nào online, user chờ lâu | Sau X phút ở `waiting_admin` chưa ai nhận → tin system "Admin chưa online, bạn để lại nội dung, admin sẽ phản hồi trong giờ làm việc" (không đổi mode) |
| 2 admin bấm "Nhận" cùng lúc | UPDATE có điều kiện → người thua nhận 409, FE refresh hộp thư |
| User xác nhận handoff 2 lần (double click) | `transition` idempotent: nếu đã `waiting_admin` thì trả lại state hiện tại, không tạo thêm tin system/notification |
| Admin đóng tab khi đang `admin` | Giữ nguyên; cron: không có tin nào quá N giờ → tự `resolve` (hoặc trả về `waiting_admin` nếu tin cuối là của user) |
| Admin bị khóa/đổi role giữa chừng | Trả cuộc chat về `waiting_admin` (job hoặc hook khi đổi trạng thái tài khoản) |
| User mất mạng rồi vào lại | Load lịch sử qua REST theo cursor, rồi join lại room; không phụ thuộc socket để lấy dữ liệu |
| Rule khớp nhầm (user chỉ hỏi thông tin chung) | Nút "Tiếp tục với AI" + cơ chế `declined_at` chống lặp |

---

## 12. Quyết định cần bạn chốt (mình nghiêng về phương án in đậm)

1. **Chuyển admin: user xác nhận hay tự chuyển?** → **Gợi ý + xác nhận**, trừ khi user tự yêu cầu rõ (tự chuyển ngay).
2. **Câu hỏi về booking mang tính thông tin chung** ("gói Premium gồm gì?") **AI trả lời hay luôn chuyển admin?** → **AI trả lời nếu có dữ liệu gói đã xác thực trong prompt/knowledge; chỉ chuyển admin khi liên quan lịch/thanh toán/hoàn tiền cụ thể của khách** (luật Tầng 2 nhóm `booking` chỉ nhắm vào ca giao dịch).
3. **Trong lúc chờ admin, AI có được trả lời câu hỏi chung không?** → **Im lặng**, chỉ có tin xác nhận tự động (tránh AI mâu thuẫn với admin sắp trả lời).
4. **Sau khi admin kết thúc, tự về mode `ai`?** → **Có**, kèm loại tin admin khỏi ngữ cảnh LLM.
5. **Nhiều admin: mô hình "nhận" (claim) hay hộp thư chung ai cũng trả lời?** → **Claim** — tránh 2 admin trả lời trùng nhau.
6. **Gắn `booking_id` vào session?** → **Có, tuỳ chọn** (khi user mở chat từ trang chi tiết booking thì tự gắn; admin thấy ngay đơn liên quan).
7. **Giờ làm việc / offline:** có cần cấu hình giờ làm việc để hiển thị thông báo phù hợp không?
8. **Lưu trữ:** giữ tin nhắn bao lâu? Có cần xóa/ẩn danh sau thời hạn?
9. **`role` của `chat_messages`:** giữ enum Postgres (cần `ADD VALUE`) hay đổi sang `varchar`?

---

## 13. Checklist test

- [ ] Gõ "mình muốn hủy lịch đặt" → **không** gọi AI, xuất hiện tin gợi ý với 2 nút
- [ ] Bấm "Chat với admin" → mode `waiting_admin`, admin nhận notification + `inbox:changed`
- [ ] 2 admin bấm "Nhận" cùng lúc → đúng 1 người thành công, người kia nhận 409
- [ ] Trong `waiting_admin`/`admin`: gửi tin → **không có request nào tới LLM** (kiểm tra log/mock)
- [ ] Admin trả lời → user thấy realtime không cần F5; user offline → có notification `CHAT_ADMIN_REPLIED`
- [ ] User khác thử `join:session` / gọi API vào session không phải của mình → bị từ chối
- [ ] Client giả `role: 'admin'` trong body → bị bỏ qua, role lấy từ JWT
- [ ] Admin "Kết thúc" → về mode `ai`; câu hỏi tiếp theo gửi LLM **không chứa** tin của admin
- [ ] Bấm "Tiếp tục với AI" → 5 tin tiếp theo không bị gợi ý lại (trừ khi user tự yêu cầu)
- [ ] Double click "Chat với admin" → chỉ 1 tin system + 1 notification mỗi admin

---

## 14. Ngoài phạm vi bản đầu (ghi nhận cho "hướng phát triển")

Typing indicator, đính kèm ảnh (vd ảnh biên lai chuyển khoản), câu trả lời mẫu cho admin (canned replies), đánh giá chất lượng tư vấn (CSAT), email khi admin trả lời lúc user offline, thống kê tỉ lệ chuyển admin/thời gian phản hồi trung bình, tự phân công theo tải.
