# Spec — Lưu ảnh nhóm / booking lên Google Drive, chia sẻ cho tài khoản khác, tự xóa sau 7 ngày

> Mục tiêu: sau khi **chụp nhóm** hoặc **booking** hoàn tất, hệ thống tạo một thư mục trên Google Drive của studio, đưa toàn bộ ảnh vào, chia sẻ cho các tài khoản được phép xem, và **tự xóa thư mục sau 7 ngày** bằng một tác vụ định kỳ.
> Ảnh gốc vẫn nằm ở Cloudflare R2. Drive chỉ là **bản sao để chia sẻ**, nên khi Drive lỗi thì dữ liệu không mất.
> Mã mẫu viết cho NestJS và `googleapis`. Tên bảng và service là gợi ý, hãy chỉnh theo quy ước ORM của bạn.

---

## 0. Các quyết định đã chốt và giả định

| # | Quyết định | Ghi chú |
|---|---|---|
| D1 | Dùng **OAuth với một tài khoản Google thật của studio** (có `refresh_token` lưu ở biến môi trường) | Không dùng service account với Drive thường, vì tài khoản dịch vụ không có dung lượng và hay lỗi `storageQuotaExceeded` |
| D2 | Phạm vi quyền (scope) chỉ **`drive.file`** | Ứng dụng chỉ thấy các file do chính nó tạo ra |
| D3 | Thư mục gốc **do ứng dụng tự tạo** ở lần chạy đầu, không tạo tay trong giao diện Drive | Với `drive.file`, ứng dụng **không thấy** thư mục bạn tạo tay (xem mục 3). Đây là điểm sửa so với bước mình đã nói ở lượt trước |
| D4 | TTL 7 ngày, lưu `expires_at` trong DB | Cho phép gia hạn từng album sau này |
| D5 | **Kích hoạt bằng sự kiện**, không có worker quét liên tục | Tránh giữ Neon thức, bạn đang gần hết giờ compute |
| D6 | Cron dọn dẹp chạy **mỗi ngày một lần**, gọi vào endpoint nội bộ có khóa bí mật | Chạy bằng GitHub Actions nếu Render là gói miễn phí |
| D7 | Album trong app (cách C, đọc từ R2) là **phương án dự phòng** khi Drive lỗi | Chưa nằm trong spec này, xem mục 13 |

**Giả định cần bạn xác nhận (mình chưa biết):**
- Gói Render hiện tại (nếu miễn phí thì tiến trình sẽ ngủ, cron trong ứng dụng không chạy được).
- Thành viên đăng nhập hệ thống bằng Google hay email thường (quyết định cách chia sẻ ở mục 6).
- Trạng thái của màn hình đồng ý OAuth (Testing hay Production). Nhiều báo cáo cho biết với ứng dụng ở trạng thái Testing thì `refresh_token` hết hạn sau 7 ngày, mình **chưa xác nhận** điều này trên tài liệu chính thức.

---

## 1. Phạm vi

**Có:**
- Tạo thư mục, tải ảnh lên, chia sẻ, lưu đường dẫn vào DB, thông báo cho người dùng.
- Thử lại khi lỗi, gia hạn, nhắc trước khi xóa, xóa tự động.

**Không có (để sau):**
- Lưu vào Drive **của chính người dùng** (cần luồng cấp quyền riêng).
- Album trong app, tải ZIP (mục 13).
- Google Photos (có hạn chế riêng, không dùng).

---

## 2. Luồng tổng quát

```
Chụp nhóm: phòng COMPLETED (sau composeRoomPhoto)      ─┐
Booking:   admin đánh dấu COMPLETED + đã tải ảnh lên   ─┴─> driveExportService.request(type, id, shareMode)
                                                              │ (tạo bản ghi PENDING, trả về 202, chạy nền)
                                                              ▼
 1. ensureRootFolder()                      (lần đầu: tạo "KH BOOTH", lưu folderId)
 2. tạo thư mục con "KHBOOTH - <mã> - <ngày>"
 3. với từng ảnh: lấy luồng dữ liệu từ R2 -> tải lên Drive (bỏ qua ảnh đã tải)
 4. chia sẻ: theo email thành viên hoặc "anyone with link"
 5. lưu drive_folder_id, drive_folder_url, status = DONE, expires_at = now + 7 ngày
 6. gửi thông báo ALBUM_READY

Hằng ngày (cron ngoài):  POST /internal/drive-cleanup
   - nhắc các album còn 2 ngày
   - xóa các album quá hạn, ghi deleted_at
```

**Máy trạng thái:** `PENDING → UPLOADING → DONE → EXPIRED`, hoặc `UPLOADING → FAILED` (có thể `retry` quay về `UPLOADING`).

---

## 3. Chuẩn bị phía Google

1. Tạo project trên Google Cloud, **bật Drive API**.
2. Tạo **OAuth client ID** loại Web application. Thêm redirect URI dùng cho bước lấy token (ví dụ `http://localhost:3000/oauth2callback`).
3. Cấu hình màn hình đồng ý OAuth: thêm scope `https://www.googleapis.com/auth/drive.file`, thêm tài khoản studio làm người dùng thử.
4. Chạy **một lần** script lấy `refresh_token` (mục 5.1) bằng tài khoản studio.
5. Lưu `refresh_token` vào biến môi trường của Render.

**Vì sao thư mục gốc phải do ứng dụng tạo:** scope `drive.file` chỉ cấp quyền với các file mà ứng dụng tạo ra hoặc được người dùng mở qua ứng dụng. Thư mục bạn tạo tay trong giao diện Drive thì ứng dụng không thấy, nên tạo thư mục con vào đó sẽ lỗi 404. Vì vậy `ensureRootFolder()` tạo thư mục gốc bằng API và lưu ID vào bảng cấu hình.

**Biến môi trường:**

```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
GOOGLE_REFRESH_TOKEN=
DRIVE_ROOT_FOLDER_NAME=KH BOOTH
DRIVE_TTL_DAYS=7
DRIVE_REMIND_BEFORE_DAYS=2
CRON_SECRET=<chuỗi ngẫu nhiên dài>
```

---

## 4. Mô hình dữ liệu

```sql
CREATE TYPE drive_export_status AS ENUM ('PENDING','UPLOADING','DONE','FAILED','EXPIRED');
CREATE TYPE drive_share_mode   AS ENUM ('MEMBERS','LINK');

CREATE TABLE drive_export (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type      text NOT NULL CHECK (source_type IN ('room','booking')),
  source_id        uuid NOT NULL,
  status           drive_export_status NOT NULL DEFAULT 'PENDING',
  share_mode       drive_share_mode    NOT NULL DEFAULT 'MEMBERS',
  shared_emails    jsonb NOT NULL DEFAULT '[]',   -- email đã được cấp quyền
  drive_folder_id  text,
  drive_folder_url text,
  total_files      int  NOT NULL DEFAULT 0,
  uploaded_files   int  NOT NULL DEFAULT 0,
  error            text,
  attempts         int  NOT NULL DEFAULT 0,
  expires_at       timestamptz,                    -- đặt khi DONE
  reminded_at      timestamptz,
  deleted_at       timestamptz,
  requested_by     uuid NOT NULL REFERENCES account(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz,
  UNIQUE (source_type, source_id)                  -- mỗi nguồn chỉ một thư mục
);
CREATE INDEX idx_drive_export_cleanup ON drive_export (expires_at)
  WHERE status = 'DONE' AND deleted_at IS NULL;

CREATE TABLE drive_export_item (
  export_id     uuid NOT NULL REFERENCES drive_export(id) ON DELETE CASCADE,
  photo_key     text NOT NULL,                     -- khóa file ở R2
  drive_file_id text,
  status        text NOT NULL DEFAULT 'PENDING',   -- PENDING | DONE | FAILED
  error         text,
  PRIMARY KEY (export_id, photo_key)
);

CREATE TABLE app_setting (                         -- lưu ROOT folder id
  key   text PRIMARY KEY,
  value text NOT NULL
);
```

Nếu `UNIQUE (source_type, source_id)` làm bạn không thể tạo lại sau khi đã xóa, hãy dùng `retry` hoặc thêm cột `deleted_at` vào điều kiện unique (chỉ unique với bản ghi chưa xóa).

---

## 5. Triển khai

### 5.1 Lấy `refresh_token` (chạy một lần, tay)

```ts
// scripts/google-auth.ts
import { google } from 'googleapis';
const oauth = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);
console.log(oauth.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',                       // để chắc chắn nhận được refresh_token
  scope: ['https://www.googleapis.com/auth/drive.file'],
}));
// Mở URL, đăng nhập bằng tài khoản studio, lấy ?code=... trên redirect, rồi:
// const { tokens } = await oauth.getToken(code); console.log(tokens.refresh_token);
```

### 5.2 `GoogleDriveClient`

```ts
@Injectable()
export class GoogleDriveClient {
  private drive: drive_v3.Drive;

  constructor(cfg: ConfigService) {
    const oauth = new google.auth.OAuth2(
      cfg.get('GOOGLE_CLIENT_ID'), cfg.get('GOOGLE_CLIENT_SECRET'), cfg.get('GOOGLE_REDIRECT_URI'));
    oauth.setCredentials({ refresh_token: cfg.get('GOOGLE_REFRESH_TOKEN') });
    this.drive = google.drive({ version: 'v3', auth: oauth });
  }

  async createFolder(name: string, parentId?: string) {
    const r = await withBackoff(() => this.drive.files.create({
      requestBody: { name, mimeType: 'application/vnd.google-apps.folder', parents: parentId ? [parentId] : undefined },
      fields: 'id, webViewLink',
    }));
    return { id: r.data.id!, url: r.data.webViewLink! };
  }

  async uploadImage(name: string, parentId: string, mimeType: string, body: Readable, photoKey: string) {
    const r = await withBackoff(() => this.drive.files.create({
      requestBody: { name, parents: [parentId], appProperties: { photoKey } },
      media: { mimeType, body },
      fields: 'id',
    }));
    return r.data.id!;
  }

  shareAnyone(fileId: string) {
    return withBackoff(() => this.drive.permissions.create({
      fileId, requestBody: { type: 'anyone', role: 'reader' },
    }));
  }

  shareUser(fileId: string, emailAddress: string, notify: boolean) {
    return withBackoff(() => this.drive.permissions.create({
      fileId, sendNotificationEmail: notify,
      requestBody: { type: 'user', role: 'reader', emailAddress },
    }));
  }

  async getParents(fileId: string) {
    const r = await withBackoff(() => this.drive.files.get({ fileId, fields: 'id, parents' }));
    return r.data.parents ?? [];
  }

  remove(fileId: string) {                  // xóa vĩnh viễn, kèm toàn bộ file con do tài khoản sở hữu
    return withBackoff(() => this.drive.files.delete({ fileId }));
  }
}
```

**Lưu ý:**
- `files.delete` xóa vĩnh viễn, bỏ qua thùng rác. Khi xóa thư mục thì các file con do tài khoản sở hữu cũng bị xóa theo (theo [tài liệu của Google](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/delete)). Hãy **thử trên một thư mục thật** trước khi tin.
- `sendNotificationEmail` mặc định là bật với kiểu `user` và **không dùng được** với kiểu `anyone` ([tài liệu](https://developers.google.com/workspace/drive/api/reference/rest/v3/permissions/create?apix=true)).

### 5.3 Hàm thử lại có giãn cách

Google khuyên thử lại với giãn cách tăng dần khi gặp lỗi 403 "rate limit" hoặc 429 ([trang giới hạn](https://developers.google.com/drive/api/guides/limits?authuser=5)).

```ts
export async function withBackoff<T>(fn: () => Promise<T>, max = 5): Promise<T> {
  for (let n = 0; ; n++) {
    try { return await fn(); }
    catch (e: any) {
      const status = e?.code ?? e?.response?.status;
      const reason = e?.errors?.[0]?.reason ?? e?.response?.data?.error?.errors?.[0]?.reason;
      const retryable = status === 429 || (status >= 500 && status < 600) ||
        (status === 403 && ['userRateLimitExceeded', 'rateLimitExceeded'].includes(reason));
      if (!retryable || n >= max) throw e;
      await new Promise(r => setTimeout(r, Math.min(2 ** n * 1000 + Math.random() * 1000, 32000)));
    }
  }
}
```

### 5.4 `DriveExportService`

```ts
@Injectable()
export class DriveExportService {
  // Gọi sau khi phòng/booking hoàn tất. Trả về ngay, chạy nền.
  async request(type: 'room' | 'booking', sourceId: string, requestedBy: string, shareMode: ShareMode) {
    const rec = await this.repo.upsertPending(type, sourceId, requestedBy, shareMode); // idempotent theo (type, id)
    void this.run(rec.id).catch(err => this.markFailed(rec.id, err)); // fire-and-forget, KHÔNG dùng worker quét
    return rec;
  }

  async run(id: string) {
    const rec = await this.repo.markUploading(id);                     // attempts++, status = UPLOADING
    const photos = await this.photoSource.listPhotoKeys(rec);          // lấy danh sách ảnh theo room/booking
    await this.repo.setTotal(id, photos.length);

    const rootId = await this.ensureRootFolder();
    const folder = rec.driveFolderId
      ? { id: rec.driveFolderId, url: rec.driveFolderUrl! }            // thử lại: dùng lại thư mục cũ
      : await this.drive.createFolder(await this.folderName(rec), rootId);
    await this.repo.saveFolder(id, folder.id, folder.url);             // lưu NGAY để thử lại không tạo thư mục mới

    let i = 0;
    for (const key of photos) {
      i++;
      if (await this.repo.itemDone(id, key)) continue;                 // bỏ qua ảnh đã tải
      const stream = await this.storage.getObjectStream(key);          // cần bổ sung vào StorageService (đọc từ R2)
      const fileId = await this.drive.uploadImage(`${String(i).padStart(3, '0')}.jpg`, folder.id, 'image/jpeg', stream, key);
      await this.repo.markItemDone(id, key, fileId);
    }

    await this.applySharing(rec, folder.id);
    const expires = addDays(new Date(), +this.cfg.get('DRIVE_TTL_DAYS', 7));
    await this.repo.markDone(id, expires);
    await this.notifications.notifyAlbumReady(rec);                    // ALBUM_READY
  }
}
```

**Điểm quan trọng:**
- Lưu `drive_folder_id` **ngay sau khi tạo thư mục**, để lần thử lại không tạo thư mục thứ hai.
- Đánh dấu từng ảnh trong `drive_export_item` và gắn `appProperties.photoKey`, để thử lại chỉ tải phần còn thiếu.
- Đọc ảnh từ R2 bằng luồng (stream), không nạp cả file vào bộ nhớ.
- Máy Render miễn phí có bộ nhớ nhỏ, nên tải **tuần tự** từng ảnh, không song song.

### 5.5 Chia sẻ (`applySharing`)

| `share_mode` | Hành vi |
|---|---|
| `MEMBERS` | Với từng thành viên có email Google: `shareUser(folderId, email, notify=false)`. Lưu vào `shared_emails`. Thành viên không có email Google: không chia sẻ được qua email, hiển thị cho host gợi ý chuyển sang `LINK` |
| `LINK` | `shareAnyone(folderId)`: bất kỳ ai có đường dẫn đều xem được |

- Quyền ở mức thư mục sẽ được các file bên trong kế thừa trên My Drive.
- Mặc định đề xuất `MEMBERS`. `LINK` chỉ khi host chọn, kèm cảnh báo trên giao diện ("ai có link cũng xem được ảnh").
- Có email thì nên đặt `notify=false` và để hệ thống thông báo của bạn gửi `ALBUM_READY`, tránh email trùng từ Google.

### 5.6 Thư mục gốc

```ts
private async ensureRootFolder(): Promise<string> {
  const saved = await this.settings.get('drive_root_folder_id');
  if (saved) return saved;
  const f = await this.drive.createFolder(this.cfg.get('DRIVE_ROOT_FOLDER_NAME', 'KH BOOTH'));
  await this.settings.set('drive_root_folder_id', f.id);
  return f.id;
}
```

---

## 6. API

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/drive-exports` | host của phòng / admin | Body `{ sourceType, sourceId, shareMode }`. Trả **202** kèm bản ghi `PENDING` |
| GET | `/drive-exports/by-source/:type/:id` | thành viên phòng / chủ booking / admin | Trạng thái, tiến độ (`uploaded_files / total_files`), `drive_folder_url`, `expires_at` |
| POST | `/drive-exports/:id/retry` | host / admin | Chỉ khi `FAILED`: chạy lại `run(id)` |
| PATCH | `/drive-exports/:id/extend` | admin | Body `{ days }`: dời `expires_at` (tối đa, ví dụ, 30 ngày), xóa `reminded_at` |
| POST | `/internal/drive-cleanup` | **khóa bí mật** (`x-cron-secret`) | Nhắc và xóa album. Dùng cho cron ngoài |

- Khi `status != DONE`, `GET` không được trả `drive_folder_url` cho người không có quyền.
- Kiểm tra quyền theo từng nguồn: thành viên phải thuộc phòng đó, khách chỉ xem booking của chính mình, admin xem tất cả (theo cách `ForbiddenException` bạn dùng ở Post).
- Endpoint nội bộ **không dùng JWT** mà so khớp `CRON_SECRET` bằng `crypto.timingSafeEqual`.

---

## 7. Dọn dẹp (cron)

### 7.1 Endpoint `/internal/drive-cleanup`

```ts
async cleanup(limit = 20) {
  // 1) Nhắc trước khi xóa
  const soon = await this.repo.dueForReminder(addDays(new Date(), +this.cfg.get('DRIVE_REMIND_BEFORE_DAYS', 2)), limit);
  for (const rec of soon) {
    await this.notifications.notifyAlbumExpiring(rec);                 // ALBUM_EXPIRING + nút tải từ R2 (nếu có)
    await this.repo.markReminded(rec.id);
  }

  // 2) Xóa quá hạn
  const due = await this.repo.dueForDeletion(new Date(), limit);       // status='DONE' AND deleted_at IS NULL AND expires_at < now()
  const rootId = await this.settings.get('drive_root_folder_id');
  let deleted = 0, failed = 0;
  for (const rec of due) {
    try {
      const parents = await this.drive.getParents(rec.driveFolderId!).catch(e => (e?.code === 404 ? null : Promise.reject(e)));
      if (parents && !parents.includes(rootId!)) throw new Error('Thư mục không nằm trong thư mục gốc, bỏ qua');
      if (parents) await this.drive.remove(rec.driveFolderId!);
      await this.repo.markExpired(rec.id);                             // status='EXPIRED', deleted_at=now()
      deleted++;
    } catch (e) {
      failed++;
      await this.repo.recordCleanupError(rec.id, String(e));           // KHÔNG ghi deleted_at, để lần sau thử lại
      await this.alerts.notifyAdmin(`Xóa album ${rec.id} thất bại`);
    }
  }
  return { reminded: soon.length, deleted, failed };
}
```

**Nguyên tắc:**
- **Idempotent**: chạy hai lần liên tiếp không gây hại. Lỗi 404 coi như đã xóa.
- **Kiểm tra thư mục cha** trước khi xóa, để một bản ghi sai trong DB không xóa nhầm thứ khác.
- **Giới hạn mỗi lần** (ví dụ 20) để không vượt thời gian chờ request trên Render. Còn dư thì để lần cron sau.
- Xóa lỗi nghĩa là ảnh vẫn tồn tại quá hạn, đặc biệt với chế độ `LINK`. Phải **báo admin**, không chỉ ghi log.
- Mỗi ngày chỉ một truy vấn nhẹ (có chỉ mục), nên Neon chỉ thức vài phút.

### 7.2 Nơi chạy cron

Theo hiểu biết của mình, tiến trình trên gói Render miễn phí sẽ tự ngủ khi không có request, nên `@nestjs/schedule` trong ứng dụng có thể không chạy. Nếu bạn dùng gói đó, hãy gọi từ ngoài bằng **GitHub Actions**:

```yaml
# .github/workflows/drive-cleanup.yml
name: drive-cleanup
on:
  schedule:
    - cron: '0 20 * * *'        # 20:00 UTC = 03:00 giờ Việt Nam
  workflow_dispatch:
jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - name: Gọi endpoint dọn dẹp
        run: >
          curl -fsS -X POST "$API_URL/internal/drive-cleanup"
          -H "x-cron-secret: $CRON_SECRET"
          --max-time 120 --retry 3 --retry-delay 30
        env:
          API_URL: ${{ secrets.API_URL }}
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
```

- Lần gọi đầu có thể chậm vì Render phải khởi động lại (nên đặt `--max-time` đủ lớn và có `--retry`).
- Lịch của GitHub Actions có thể trễ vài phút. Với TTL tính theo ngày thì không sao.
- **Không** dùng dịch vụ ping định kỳ để giữ Render thức, vì sẽ giữ cả Neon thức.
- Nếu Render là gói trả phí và luôn chạy thì dùng được `@nestjs/schedule` với `@Cron('0 3 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })`. Khi đó vẫn nên giữ endpoint nội bộ để gọi tay khi cần.

---

## 8. Thông báo

Thêm vào hệ thống thông báo hiện có:

| Loại | Gửi tới | Nội dung |
|---|---|---|
| `ALBUM_READY` | Thành viên phòng / chủ booking | "Album ảnh của bạn đã sẵn sàng", kèm đường dẫn Drive và ngày hết hạn |
| `ALBUM_EXPIRING` | Như trên | "Album sẽ bị xóa sau 2 ngày", kèm gợi ý tải về |
| `ALBUM_FAILED` | Host, admin | Đẩy lên Drive thất bại, có nút thử lại |
| `ALBUM_EXPIRED` | (tùy chọn) | Album đã bị xóa |

---

## 9. Giao diện

- Ở màn hình kết quả: trạng thái "Đang lưu lên Drive… (3/6)", sau đó nút **Mở album Drive** và ngày hết hạn.
- Host có lựa chọn chia sẻ: "Chỉ thành viên" hoặc "Ai có link" (kèm cảnh báo quyền riêng tư).
- Khi lỗi: thông báo ngắn gọn và nút **Thử lại**. Ảnh vẫn tải được từ app (dữ liệu ở R2).
- Ghi rõ trên giao diện: "Bản trên Drive chỉ giữ 7 ngày."

---

## 10. Bảo mật và quyền riêng tư

- **Phạm vi tối thiểu:** chỉ `drive.file`. Không xin `drive` đầy đủ.
- **Bí mật:** `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CLIENT_SECRET`, `CRON_SECRET` chỉ nằm ở biến môi trường, không ghi vào log, không đưa vào mã nguồn.
- **Chế độ `LINK`:** ai có đường dẫn đều xem được. Đây là ảnh khuôn mặt, nên mặc định phải là `MEMBERS`.
- **Đồng ý của thành viên (chụp nhóm):** thông báo rõ rằng ảnh nhóm sẽ được đẩy lên Drive và chia sẻ. Ghi điều này vào điều khoản của phòng.
- **Thời hạn lưu:** nêu rõ 7 ngày ở Drive. Chính sách của bản sao trên R2 (nếu có) cần ghi riêng.
- **Phân quyền:** người ngoài phòng/booking không được lấy đường dẫn qua API.
- **Dọn dẹp:** chỉ chấp nhận khóa bí mật, so sánh bằng `timingSafeEqual`, giới hạn tần suất.
- **Kiểm tra thư mục cha** trước khi xóa (mục 7.1).

---

## 11. Sức chứa và hạn mức

- Tài khoản Gmail thường có 15 GB. Nếu mỗi phiên khoảng 10–20 MB (ước tính của mình, bạn nên đo thực tế) thì chứa được khoảng 750–1500 phiên **cùng lúc**. Nhờ TTL 7 ngày nên dung lượng được giải phóng đều đặn.
- Booking sự kiện vài trăm ảnh có thể chiếm vài trăm MB đến hơn 1 GB mỗi lần. Nên **đo `total_files` và dung lượng**, và từ chối hoặc cảnh báo nếu vượt ngưỡng.
- Hạn mức API của Drive rất rộng so với nhu cầu đồ án (mức thấp nhất ở [trang giới hạn](https://developers.google.com/drive/api/guides/limits?authuser=5) là khoảng 325.000 đơn vị mỗi phút mỗi người dùng), nên chủ yếu bạn cần thử lại có giãn cách.

---

## 12. Các trường hợp biên

| Tình huống | Xử lý |
|---|---|
| Yêu cầu tạo album hai lần cho cùng một nguồn | `UNIQUE (source_type, source_id)` và `upsertPending` nên chỉ có một bản ghi |
| Tải lên giữa chừng thì tiến trình bị dừng (Render khởi động lại) | Bản ghi kẹt ở `UPLOADING`. Cho `retry` và dùng lại `drive_folder_id` cùng các mục `drive_export_item` đã xong. Có thể coi `UPLOADING` quá 30 phút là `FAILED` khi người dùng hỏi trạng thái |
| `refresh_token` hết hạn hoặc bị thu hồi | Lỗi `invalid_grant`: đánh dấu `FAILED`, báo admin cập nhật token. Cron xóa cũng sẽ lỗi, nên báo admin khẩn cấp |
| Một ảnh lỗi liên tục | Bỏ qua sau số lần thử tối đa, ghi `FAILED` ở mục đó, vẫn hoàn tất phần còn lại và đánh dấu album "thiếu ảnh" |
| Email thành viên không phải Google | Không chia sẻ qua email, hiển thị gợi ý chuyển sang `LINK` |
| Drive đầy dung lượng | Lỗi `storageQuotaExceeded`: `FAILED`, báo admin, người dùng vẫn tải được ảnh từ app |
| Người dùng xóa thư mục thủ công | Cron nhận 404 và coi như đã xóa. Link trên giao diện sẽ hỏng, nên dùng `deleted_at` để ẩn |
| Admin gia hạn | `PATCH extend` cập nhật `expires_at`, xóa `reminded_at` |
| Booking bị hủy hoặc ảnh bị xóa theo yêu cầu | Cho admin xóa album sớm (gọi cùng hàm xóa của cron) |
| Cron chạy hai lần cùng lúc | Chấp nhận được vì thao tác idempotent. Có thể thêm khóa `pg_advisory_lock` nếu muốn |

---

## 13. Phương án dự phòng (cách C), để sau

Trang xem album trong app đọc trực tiếp từ R2 bằng một mã khó đoán, kèm nút tải ZIP. Khi `drive_export.status = FAILED` thì giao diện vẫn dẫn tới album trong app. Không nằm trong spec này, nhưng bố trí giao diện nên để dành chỗ cho nó.

---

## 14. Thứ tự triển khai

1. Cấu hình Google Cloud, lấy `refresh_token`, kiểm tra tay bằng một script tạo thư mục và tải một ảnh.
2. Migration các bảng, `app_setting`.
3. `GoogleDriveClient` và `withBackoff`.
4. `StorageService.getObjectStream` (đọc luồng từ R2).
5. `DriveExportService.run` cho một nguồn (chụp nhóm), thử cả hai chế độ chia sẻ.
6. API và phân quyền.
7. Nối vào điểm kích hoạt (phòng hoàn tất, booking hoàn tất).
8. Endpoint dọn dẹp và workflow GitHub Actions.
9. Thông báo và giao diện.
10. Kiểm thử theo mục 15.

---

## 15. Checklist kiểm thử

- [ ] Có được `refresh_token` và tạo được thư mục, tải được một ảnh bằng script
- [ ] Thư mục gốc "KH BOOTH" do ứng dụng tạo, ID được lưu và dùng lại ở lần sau
- [ ] Chụp nhóm hoàn tất: tự tạo album, đủ ảnh, đúng thứ tự tên
- [ ] Booking hoàn tất: tạo album từ ảnh sự kiện
- [ ] `MEMBERS`: thành viên có email Google xem được, người ngoài thì không
- [ ] `LINK`: người chưa đăng nhập xem được bằng đường dẫn
- [ ] Thành viên không có email Google: hệ thống gợi ý `LINK`
- [ ] Gọi `POST /drive-exports` hai lần: chỉ có một thư mục
- [ ] Ngắt giữa lúc tải (dừng tiến trình), `retry`: dùng lại thư mục cũ, không tải trùng ảnh
- [ ] Giả lập lỗi 403 rate limit: có thử lại với giãn cách
- [ ] Xóa quyền của `refresh_token`: trạng thái `FAILED`, admin nhận cảnh báo
- [ ] Đặt `expires_at` về quá khứ, gọi cleanup: thư mục bị xóa, `deleted_at` được ghi, ảnh con cũng mất
- [ ] Cleanup chạy hai lần liên tiếp: lần hai không lỗi
- [ ] Cleanup với thư mục đã bị xóa tay: coi như thành công
- [ ] Cleanup gặp thư mục không nằm trong thư mục gốc: bị bỏ qua và báo lỗi
- [ ] Album còn 2 ngày: nhận `ALBUM_EXPIRING` đúng một lần
- [ ] `PATCH extend`: dời hạn và nhắc lại đúng lúc
- [ ] Gọi `/internal/drive-cleanup` không có hoặc sai khóa: 401/403
- [ ] Người ngoài phòng gọi `GET` album: 403
- [ ] GitHub Actions chạy theo lịch, Render được đánh thức, cleanup hoàn tất
- [ ] Neon không bị giữ thức: sau cron, compute chuyển sang Idle sau 5 phút
