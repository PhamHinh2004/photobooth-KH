# Spec — Upload frame thiết kế bên ngoài ngay trên trang Admin (không dùng Postman)

> Mục tiêu: admin tải một ảnh frame thiết kế ở nơi khác (Photoshop, Figma, Canva...) lên trang quản lý frame, hệ thống **tự tìm vị trí các lỗ ảnh**, admin xem thử và chỉnh nếu cần, rồi lưu bằng `POST /frames` đã có.
> Nền tảng dùng lại: `POST /frames` + `validateLayoutConfig()` (frames-api-spec.md), `StorageService`, `composePhotoStrip()` (frontend-capture-compose-spec.md), và Konva / react-konva đã có trong trang tạo frame.

---

## 0. Trả lời câu hỏi: có phải vẫn cần cấu hình tọa độ lỗ không?

**Có, vẫn cần `layout_config` cho mỗi frame**, vì hệ thống ghép ảnh phải biết đặt ảnh vào đâu. Nhưng có hai điểm khác với cách làm hiện tại:

1. **Cấu hình này theo từng frame, không theo "loại frame".** Hai frame cùng kiểu dải 1×4 vẫn có lỗ ở vị trí khác nhau, vì mỗi thiết kế khác nhau. `type_style` (chủ đề) không liên quan đến tọa độ lỗ.
2. **Admin không phải nhập tay nữa.** Trang upload sẽ tự lấy tọa độ từ chính ảnh, và cho chỉnh lại bằng canvas nếu cần. Phần "loại bố cục" (dải 1×4, lưới 2×2...) chỉ còn là **preset gợi ý** khi vẽ tay.

| Cách có `layout_config` | Khi nào dùng | Công sức của admin |
|---|---|---|
| **A. Tự phát hiện từ PNG có lỗ trong suốt** | Designer xuất PNG đã đục lỗ (khuyến nghị) | Không, chỉ kiểm tra lại |
| **B. Tự phát hiện từ lỗ tô màu thuần**, rồi hệ thống đục thủng giúp | Designer chỉ tô lỗ màu trắng hoặc xanh `#00FF00` | Không, chỉ kiểm tra lại |
| **C. Vẽ tay bằng canvas**, có preset theo bố cục | Ảnh không có lỗ rõ ràng, hoặc cần sửa sau khi phát hiện | Kéo/thả ô trên canvas |

---

## 1. Luồng trên trang Admin

```
Bước 1  Chọn ảnh frame (PNG/WebP)
Bước 2  Hệ thống tự phát hiện lỗ → hiện các ô đánh số 1, 2, 3... đè lên ảnh
Bước 3  Admin kiểm tra: bỏ vùng nhận nhầm, kéo chỉnh ô, thêm/xóa ô, hoặc áp preset
Bước 4  Điền thông tin: tên, chủ đề (type_style), loại phiên (single/group/both), thứ tự, bật/tắt
Bước 5  Xem thử: ghép ảnh mẫu vào các ô bằng đúng hàm composePhotoStrip() dùng khi chụp thật
Bước 6  Lưu → POST /frames (ảnh + layout_config)
```

Bố cục trang gợi ý:

```
┌────────────────────────────────────────────┬──────────────────────────┐
│  [Canvas: ảnh frame + các ô đánh số]       │  Thông tin frame         │
│   ┌──┐                                     │   Tên:  [______]         │
│   │ 1│  kéo/đổi cỡ bằng Transformer        │   Chủ đề: [▼ type_style] │
│   └──┘                                     │   Loại phiên: ( ) single │
│   ┌──┐                                     │               ( ) group  │
│   │ 2│                                     │               ( ) both   │
│   └──┘                                     │   Thứ tự: [__]  Bật [x]  │
│                                            │──────────────────────────│
│  Chế độ phát hiện: (•) Lỗ trong suốt       │  Danh sách ô (4)         │
│                    ( ) Lỗ tô màu: [#FFF]   │   #1 x y w h  [xóa]      │
│  [Phát hiện lại] [Áp preset ▼] [+ Thêm ô]  │   #2 ...                 │
│                                            │  [Xem thử]  [Lưu frame]  │
└────────────────────────────────────────────┴──────────────────────────┘
```

---

## 2. Thuật toán phát hiện lỗ

Tìm các vùng liền nhau (4 hướng) của những pixel được coi là "lỗ", lấy hộp bao (bounding box) của từng vùng. Viết thuần TypeScript trên mảng RGBA, nên **dùng được cả trong trình duyệt (`ImageData.data`) lẫn Node (buffer thô từ sharp)**.

Lỗ không phải hình chữ nhật (bo góc, tròn, trái tim) vẫn dùng hộp bao: ảnh được vẽ **dưới** frame, và frame che phần thừa, nên kết quả vẫn đúng.

```ts
// frame-slots/detect-slots.ts
export interface Slot { x: number; y: number; width: number; height: number }
export interface Region extends Slot { id: number; area: number }

export interface DetectOptions {
  /** 'alpha': lỗ là vùng trong suốt. 'color': lỗ là vùng một màu (trắng hoặc màu đánh dấu). */
  mode: 'alpha' | 'color';
  /** mode 'alpha': pixel có alpha <= alphaMax được coi là lỗ. Mặc định 10. */
  alphaMax?: number;
  /** mode 'color': màu của lỗ. Mặc định trắng. */
  color?: { r: number; g: number; b: number };
  /** mode 'color': độ lệch cho phép trên mỗi kênh màu. Mặc định 12. */
  tolerance?: number;
  /** Bỏ vùng có diện tích nhỏ hơn tỉ lệ này so với cả ảnh. Mặc định 0.01 (1%). */
  minAreaRatio?: number;
  /** Bỏ vùng chạm mép ảnh (thường là nền, không phải lỗ). Mặc định true. */
  ignoreTouchingBorder?: boolean;
}

export interface DetectResult {
  regions: Region[];
  /** Nhãn vùng cho từng pixel (0 = không thuộc vùng nào). Dùng cho punchHoles. */
  labels: Int32Array;
}

export function detectRegions(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  opt: DetectOptions,
): DetectResult {
  const {
    mode,
    alphaMax = 10,
    color = { r: 255, g: 255, b: 255 },
    tolerance = 12,
    minAreaRatio = 0.01,
    ignoreTouchingBorder = true,
  } = opt;

  const total = width * height;
  const isHole = new Uint8Array(total);

  for (let i = 0, p = 0; i < total; i++, p += 4) {
    if (mode === 'alpha') {
      isHole[i] = rgba[p + 3] <= alphaMax ? 1 : 0;
    } else {
      isHole[i] =
        rgba[p + 3] >= 200 &&
        Math.abs(rgba[p] - color.r) <= tolerance &&
        Math.abs(rgba[p + 1] - color.g) <= tolerance &&
        Math.abs(rgba[p + 2] - color.b) <= tolerance
          ? 1
          : 0;
    }
  }

  const labels = new Int32Array(total);
  const stack = new Int32Array(total); // mỗi pixel được đẩy vào stack tối đa 1 lần
  const regions: Region[] = [];
  const minArea = minAreaRatio * total;
  let nextId = 1;

  for (let start = 0; start < total; start++) {
    if (!isHole[start] || labels[start] !== 0) continue;

    const id = nextId++;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = id;

    let minX = width, minY = height, maxX = -1, maxY = -1, area = 0;
    let touchesBorder = false;

    while (sp > 0) {
      const idx = stack[--sp];
      const x = idx % width;
      const y = (idx - x) / width;
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesBorder = true;

      if (x > 0)          { const n = idx - 1;     if (isHole[n] && labels[n] === 0) { labels[n] = id; stack[sp++] = n; } }
      if (x < width - 1)  { const n = idx + 1;     if (isHole[n] && labels[n] === 0) { labels[n] = id; stack[sp++] = n; } }
      if (y > 0)          { const n = idx - width; if (isHole[n] && labels[n] === 0) { labels[n] = id; stack[sp++] = n; } }
      if (y < height - 1) { const n = idx + width; if (isHole[n] && labels[n] === 0) { labels[n] = id; stack[sp++] = n; } }
    }

    if (area < minArea) continue;
    if (ignoreTouchingBorder && touchesBorder) continue;

    regions.push({ id, area, x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 });
  }

  return { regions, labels };
}

/** Sắp xếp theo thứ tự đọc: từ trên xuống, trong cùng một hàng thì từ trái sang phải. */
export function sortReadingOrder<T extends Slot>(items: T[]): T[] {
  if (items.length < 2) return [...items];

  const centerY = (s: Slot) => s.y + s.height / 2;
  const sorted = [...items].sort((a, b) => centerY(a) - centerY(b));
  const heights = items.map((s) => s.height).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)];

  const rows: T[][] = [];
  let rowStartY = centerY(sorted[0]);
  let current: T[] = [];
  for (const s of sorted) {
    if (centerY(s) - rowStartY > medianHeight / 2) {
      rows.push(current);
      current = [];
      rowStartY = centerY(s);
    }
    current.push(s);
  }
  rows.push(current);

  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}

/**
 * Đục thủng các vùng được chọn (alpha = 0) để xuất PNG có lỗ trong suốt.
 * `dilate` mở rộng vài pixel để xóa viền sáng do khử răng cưa, chỉ ăn vào pixel còn sáng
 * nên không làm mất đường viền màu của thiết kế.
 */
export function punchHoles(
  rgba: Uint8ClampedArray | Uint8Array,
  labels: Int32Array,
  width: number,
  height: number,
  acceptedIds: Set<number>,
  dilate = 1,
): void {
  const total = width * height;
  const hole = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (labels[i] !== 0 && acceptedIds.has(labels[i])) hole[i] = 1;
  }

  const isLight = (i: number) => Math.min(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) >= 200;

  for (let step = 0; step < dilate; step++) {
    const grow: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (hole[i] || !isLight(i)) continue;
        if (
          (x > 0 && hole[i - 1]) || (x < width - 1 && hole[i + 1]) ||
          (y > 0 && hole[i - width]) || (y < height - 1 && hole[i + width])
        ) {
          grow.push(i);
        }
      }
    }
    for (const i of grow) hole[i] = 1;
  }

  for (let i = 0; i < total; i++) {
    if (hole[i]) rgba[i * 4 + 3] = 0;
  }
}
```

### 2.1 Kết quả đã kiểm thử

Mình chạy đúng đoạn mã trên (Node 22, buffer RGBA thô) trên frame "Sweet Moments" 1024 × 4128 của bạn:

| Kiểm tra | Kết quả |
|---|---|
| Ảnh gốc, lỗ trắng đặc, `mode: 'color'` | Phát hiện **4 lỗ**, mất khoảng 110 ms |
| Ảnh đã đục lỗ, `mode: 'alpha'` | Phát hiện **4 lỗ**, mất khoảng 60 ms |
| So với `layout_config` bạn đang dùng | `x`, `y` **trùng khớp**; `width`/`height` lớn hơn đúng **1 px** (do mã tính theo pixel cuối cùng, cách tính chặt chẽ hơn; không ảnh hưởng vì ảnh nằm dưới frame) |
| `punchHoles` với `dilate = 1`, rồi phát hiện lại bằng alpha | Vẫn **4 lỗ**, mỗi lỗ nở thêm 1 px mỗi phía |
| Sắp xếp lưới 3 hàng × 2 cột bị xáo trộn | Ra đúng thứ tự đọc (trái → phải, trên → dưới) |

**Chưa kiểm thử:** chạy trong trình duyệt thật (logic giống nhau nhưng chưa thử), ảnh có lỗ không phải chữ nhật, và frame khác ngoài Sweet Moments. Khi có thêm frame thật, bạn nên thử lại.

Ảnh lớn hơn nhiều (ví dụ trên 20 triệu pixel) nên chạy trong Web Worker để không đơ giao diện.

---

## 3. Xử lý ảnh phía trình duyệt

```ts
// Đọc file → pixel
async function loadFramePixels(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, ctx, imageData, width: bitmap.width, height: bitmap.height };
}

// Phát hiện, sắp xếp, đánh số
function analyze(px: { imageData: ImageData; width: number; height: number },
                 opt: DetectOptions) {
  const { regions, labels } = detectRegions(px.imageData.data, px.width, px.height, opt);
  return { regions: sortReadingOrder(regions), labels };
}

// Nếu dùng mode 'color': đục thủng các vùng admin giữ lại rồi xuất PNG
async function exportPunchedPng(px: Awaited<ReturnType<typeof loadFramePixels>>,
                                labels: Int32Array, keepIds: Set<number>): Promise<Blob> {
  punchHoles(px.imageData.data, labels, px.width, px.height, keepIds, 1);
  px.ctx.putImageData(px.imageData, 0, 0);
  return await new Promise<Blob>((resolve, reject) =>
    px.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob thất bại'))), 'image/png'),
  );
}
```

Ghi chú:
- Nếu ảnh đã có lỗ trong suốt (`mode: 'alpha'`) thì **gửi nguyên file gốc**, không xuất lại, để giữ nguyên chất lượng.
- Chỉ xuất lại PNG khi dùng `mode: 'color'` (cần đục lỗ).
- Với file từ máy admin dùng `createImageBitmap(file)` nên không dính lỗi CORS. Lỗi "tainted canvas" chỉ xảy ra khi tải ảnh từ URL khác nguồn.

---

## 4. Chỉnh tay bằng Konva

Dùng lại canvas của trang tạo frame:

- Nền là ảnh frame; mỗi lỗ là một `Rect` bán trong suốt có số thứ tự ở giữa.
- `Transformer` để kéo và đổi cỡ (không bật xoay ở bản đầu, xem mục 9).
- Danh sách ô bên phải đồng bộ hai chiều; có nút xóa, thêm ô, và **bấm vào vùng nhận nhầm để bỏ chọn** (ví dụ vùng chữ trắng bị nhận thành lỗ).
- Tọa độ lưu **theo pixel của ảnh gốc**; `Stage` thu nhỏ để vừa màn hình, nên khi lưu quy đổi lại theo `1 / scale` (giống cách đã làm cho editor nhóm).
- Sau mỗi thay đổi, kiểm tra tức thì (cùng quy tắc với server ở mục 5) để báo lỗi sớm: ô ra ngoài ảnh, ô quá nhỏ, ô chồng lấn.

### Preset theo bố cục (cho trường hợp vẽ tay)

```ts
export function presetSlots(p: {
  rows: number; cols: number;
  canvasWidth: number; canvasHeight: number;
  margin?: number; gap?: number; topInset?: number; bottomInset?: number;
}): Slot[] {
  const margin = p.margin ?? Math.round(p.canvasWidth * 0.06);
  const gap = p.gap ?? Math.round(p.canvasWidth * 0.03);
  const topInset = p.topInset ?? margin;
  const bottomInset = p.bottomInset ?? margin;

  const slotW = Math.floor((p.canvasWidth - 2 * margin - gap * (p.cols - 1)) / p.cols);
  const slotH = Math.floor((p.canvasHeight - topInset - bottomInset - gap * (p.rows - 1)) / p.rows);

  const slots: Slot[] = [];
  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      slots.push({ x: margin + c * (slotW + gap), y: topInset + r * (slotH + gap), width: slotW, height: slotH });
    }
  }
  return slots;
}
```

Các preset phổ biến: dải 1×4 (`rows: 4, cols: 1`), dải 1×3, lưới 2×2, lưới 3 hàng × 2 cột, ảnh đơn. Frame dải thường chừa chỗ ở cuối cho dòng chữ, nên dùng `bottomInset`. Preset chỉ cho vị trí **bắt đầu**, admin kéo chỉnh lại cho khớp thiết kế.

---

## 5. Gửi lên và kiểm tra phía server

### 5.1 Frontend gửi

```ts
const form = new FormData();
form.append('file', fileToSend);                      // file gốc, hoặc PNG đã đục lỗ
form.append('name', meta.name);
form.append('type_style_id', meta.typeStyleId);
form.append('session_type_supported', meta.sessionType);  // single | group | both
form.append('layout_config', JSON.stringify({
  canvas_width: width,
  canvas_height: height,
  slots,                                             // đã sắp xếp theo thứ tự đọc
}));
form.append('is_active', String(meta.isActive));
form.append('sort_order', String(meta.sortOrder));

await api.post('/frames', form);                     // endpoint đã có
```

### 5.2 Server: **không tin dữ liệu từ client**

Giữ nguyên `POST /frames`, nhưng **tăng cường kiểm tra** trước khi lưu:

| Hạng mục | Quy tắc |
|---|---|
| Quyền | `@Auth(Role.Admin)` (đã có) |
| Định dạng | Đọc bằng `sharp.metadata()` (kiểm tra nội dung thật, không tin đuôi file hay `Content-Type`); chỉ nhận PNG, WebP |
| Dung lượng, số pixel | Ví dụ ≤ 12 MB và ≤ 40 triệu pixel (`limitInputPixels`) |
| Kích thước | Ảnh phải đúng bằng `canvas_width` × `canvas_height` |
| `width`, `height`, `aspect_ratio` | **Server tự lấy từ ảnh**, không nhận từ form |
| Ô (slots) | 1–12 ô, số nguyên, ≥ 50 px mỗi cạnh, nằm trong ảnh, không chồng lấn quá 5% |
| **Lỗ thật sự trong suốt** | Tâm mỗi ô phải có alpha ≈ 0, nếu không frame sẽ che mất ảnh khi ghép |
| Số ô theo loại phiên | `group` / `both`: số ô từ 2 đến 6 (khớp số người tối đa mỗi phòng) |
| `created_by` | Lấy từ JWT |

```ts
import sharp from 'sharp';
import { BadRequestException } from '@nestjs/common';

export async function assertValidFrameUpload(buffer: Buffer, layout: LayoutConfig) {
  const meta = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata();

  if (!['png', 'webp'].includes(meta.format ?? '')) {
    throw new BadRequestException('Chỉ nhận ảnh PNG hoặc WebP');
  }
  if (meta.width !== layout.canvas_width || meta.height !== layout.canvas_height) {
    throw new BadRequestException(
      `Kích thước ảnh ${meta.width}x${meta.height} không khớp canvas ${layout.canvas_width}x${layout.canvas_height}`,
    );
  }

  assertSlots(layout);

  // Lỗ phải thật sự trong suốt tại tâm mỗi ô
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  layout.slots.forEach((s, i) => {
    const cx = Math.floor(s.x + s.width / 2);
    const cy = Math.floor(s.y + s.height / 2);
    const alpha = data[(cy * info.width + cx) * info.channels + 3];
    if (alpha > 10) {
      throw new BadRequestException(`Ô #${i + 1} chưa trong suốt ở giữa: frame sẽ che mất ảnh`);
    }
  });
}

function assertSlots(layout: LayoutConfig) {
  const { canvas_width: W, canvas_height: H, slots } = layout;
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 12) {
    throw new BadRequestException('Số ô phải từ 1 đến 12');
  }
  slots.forEach((s, i) => {
    const ok = [s.x, s.y, s.width, s.height].every((n) => Number.isInteger(n));
    if (!ok) throw new BadRequestException(`Ô #${i + 1}: tọa độ phải là số nguyên`);
    if (s.width < 50 || s.height < 50) throw new BadRequestException(`Ô #${i + 1} quá nhỏ`);
    if (s.x < 0 || s.y < 0 || s.x + s.width > W || s.y + s.height > H) {
      throw new BadRequestException(`Ô #${i + 1} nằm ngoài ảnh`);
    }
  });
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (w > 0 && h > 0) {
        const smaller = Math.min(a.width * a.height, b.width * b.height);
        if ((w * h) / smaller > 0.05) throw new BadRequestException(`Ô #${i + 1} và #${j + 1} chồng lấn`);
      }
    }
  }
}
```

### 5.3 Ảnh thu nhỏ (thumbnail)

Trước đây ảnh thu nhỏ dùng chung URL ảnh gốc (5–6 MB), danh sách frame sẽ tải rất nặng. Khi upload, server tạo thêm ảnh nhỏ:

```ts
const thumb = await sharp(buffer).resize({ width: 480 }).webp({ quality: 80 }).toBuffer();
const thumbnail_url = await this.storage.uploadFile('frames/thumbs', thumb, 'webp');
```

### 5.4 Chọn frame theo số người trong phòng nhóm

Phòng nhóm cần đúng `slots.length` bằng số ảnh đã chụp (`composeRoomPhoto` đã kiểm tra). Để lọc frame hợp lệ khi chủ phòng chọn, **không cần thêm cột**:

```sql
SELECT * FROM frame
WHERE is_active = true
  AND session_type_supported IN ('group', 'both')
  AND jsonb_array_length(layout_config->'slots') = :participantCount;
```

---

## 6. Sửa lỗ của frame đã có (không cần upload lại)

Frame đã được tạo bằng Postman nên có thể lệch lỗ. Thêm endpoint và dùng lại chính trang chỉnh tay:

| Method | Path | Mô tả |
|---|---|---|
| PATCH | `/frames/:id/layout` | Admin cập nhật `layout_config` (body: `layout_config`). Server tải ảnh frame từ R2, chạy lại `assertValidFrameUpload` rồi mới lưu |
| GET | `/frames/:id` | Trả `layout_config` để trang chỉnh tay nạp |

Trong danh sách admin, thêm nút "Chỉnh lỗ" cho từng frame và hiện số ô.

---

## 7. Hướng dẫn cho designer (cho vào tài liệu nội bộ)

1. **Cách tốt nhất:** xuất PNG có **lỗ trong suốt thật**, đúng kích thước chuẩn (ví dụ rộng 1024 px, giữ tỉ lệ dải ảnh).
2. Nếu không đục lỗ được: **tô lỗ bằng một màu thuần không dùng ở chỗ khác** (khuyến nghị `#00FF00`, hoặc trắng nếu thiết kế không có mảng trắng lớn). Tắt khử răng cưa ở mép lỗ nếu được.
3. Lỗ **không được chạm mép ảnh** và không được dính liền với nhau thành một mảng.
4. Họa tiết, sticker trang trí **đè lên lỗ vẫn được**: chúng nằm trong ảnh frame và sẽ được vẽ đè lên ảnh chụp.
5. Màu sRGB, xuất một lớp phẳng, không nhúng nhiều lớp.
6. Mỗi lỗ ghi rõ số thứ tự trên bản thiết kế (hệ thống đánh số theo thứ tự đọc: trên xuống dưới, trái sang phải; muốn khác thì admin đổi trong bước chỉnh).

---

## 8. Các trường hợp biên

| Tình huống | Xử lý |
|---|---|
| Không phát hiện lỗ nào | Báo "Không thấy lỗ", gợi ý đổi chế độ hoặc dùng preset/vẽ tay |
| Nhận nhầm vùng chữ trắng thành lỗ | Admin bấm bỏ chọn vùng đó |
| Hai lỗ dính nhau, nhận thành một | Hiển thị một ô lớn; admin tách bằng cách vẽ tay hoặc nhờ designer chừa viền |
| Lỗ chạm mép ảnh bị bỏ | Báo trong chú thích; có thể tắt `ignoreTouchingBorder` |
| Ảnh là JPG (không có trong suốt) | Chỉ dùng được `mode: 'color'`; hệ thống đục lỗ rồi xuất PNG |
| Viền sáng quanh lỗ sau khi đục | Tăng `dilate` lên 2, hoặc nhờ designer tắt khử răng cưa |
| Ảnh rất lớn làm đơ trình duyệt | Chạy phát hiện trong Web Worker, giới hạn kích thước ở server |
| Admin sửa ô làm lệch khỏi lỗ thật | Server kiểm tra alpha ở tâm ô (mục 5.2); xem thử ở bước 5 cho thấy ngay |
| Mất mạng khi đang upload | Giữ nguyên form, cho thử lại; chặn bấm "Lưu" hai lần khi đang gửi |
| Hai admin sửa cùng frame | Lần lưu sau ghi đè; có thể thêm `updated_at` để cảnh báo xung đột |

---

## 9. Chưa làm ở phiên bản này

- **Ô xoay nghiêng** (kiểu ảnh Polaroid nghiêng): hộp bao không đủ. Cần thêm `rotation` cho mỗi ô và xoay ảnh khi ghép, cả ở client (`composePhotoStrip`) lẫn server (sharp).
- **Upload hàng loạt** nhiều frame một lần.
- **Nhập từ Figma:** designer đặt tên các hình chữ nhật là `slot`, dùng plugin xuất JSON tọa độ chính xác, bỏ hẳn bước phát hiện.

---

## 10. Checklist kiểm thử

- [ ] PNG có lỗ trong suốt: tự nhận đủ số lỗ, đúng thứ tự
- [ ] PNG lỗ trắng đặc: nhận lỗ, đục thủng, xuất PNG, URL mở ra thấy lỗ trong suốt
- [ ] Lỗ tô `#00FF00`: nhận đúng với `mode: 'color'`
- [ ] Bỏ chọn một vùng nhận nhầm: không nằm trong `layout_config`
- [ ] Kéo chỉnh một ô: tọa độ lưu đúng theo pixel ảnh gốc (không theo kích thước thu nhỏ)
- [ ] Xem thử: ảnh mẫu nằm đúng lỗ, không bị frame che
- [ ] Upload ảnh sai kích thước so với canvas: bị server từ chối
- [ ] Upload file không phải ảnh đổi đuôi thành `.png`: bị từ chối
- [ ] Ô ra ngoài ảnh, ô chồng lấn, ô quá nhỏ: bị từ chối với thông báo rõ
- [ ] Ô đặt lên vùng đặc (không trong suốt): bị từ chối
- [ ] Frame `group` có 1 ô hoặc 7 ô: bị từ chối
- [ ] Thumbnail được tạo và danh sách frame tải nhanh
- [ ] Chỉnh lỗ của frame cũ bằng `PATCH /frames/:id/layout`
- [ ] Phòng nhóm 4 người chỉ thấy frame có đúng 4 ô
- [ ] Tài khoản không phải admin gọi các endpoint trên: nhận 403


---

## 11. Bổ sung: hệ thống tự đánh giá và đục lỗ (khi designer chưa đục sẵn)

Ví dụ: frame Pokémon 315 × 422 có 6 lỗ trắng, nhưng icon (tay Pichu, tia sét, Togepi, Pikachu) **đè lên góc lỗ**.

### 11.1 Vì sao icon bị cắt, và cách tránh

Icon bị cắt khi đục lỗ **theo hình chữ nhật** (xóa mọi pixel trong hộp bao). Cách làm đúng là **chỉ đục những pixel thật sự là "màu lỗ" và liền với lỗ**:

1. Tìm vùng lỗ bằng flood fill từ màu trắng (hoặc màu đánh dấu). Pixel của icon không phải màu trắng nên **không nằm trong vùng**, tự động được giữ nguyên.
2. Hộp bao chỉ dùng để ghi `layout_config`. Ảnh chụp nằm dưới frame, icon nằm trên ảnh chụp nên icon đè lên ảnh chụp, đúng ý muốn.
3. **Mở hình thái (morphological opening)** trên mặt nạ lỗ: cắt phần dính mỏng và các đốm viền sáng quanh icon, nên mép lỗ gọn.
4. Không phóng to (`dilate`) mặt nạ ở chế độ này, vì sẽ ăn vào viền sáng của icon.
5. Phần trắng **bên trong icon** (ví dụ mắt, bụng Togepi) thường được viền tối bao quanh nên flood fill không lọt vào được.

### 11.2 Tự đánh giá, tự chọn chế độ

```
Có ≥ 2% pixel trong suốt?        → mode alpha  (ảnh đã đục sẵn, không cần xử lý, gửi nguyên file)
Không → thử màu: trắng, #00FF00, #FF00FF
      → chọn màu cho tổng diện tích lỗ lớn nhất (dung sai 40)
      → mặt nạ + mở hình thái (bán kính ≈ 3% cạnh ngắn của lỗ) → đục thủng
Không có gì                       → báo "Không tìm thấy lỗ", chuyển sang vẽ tay
```

Hộp bao được tính lại từ mặt nạ đã làm sạch. Nếu một lỗ bị vật che hơn 10% diện tích hộp bao, hệ thống ghi cảnh báo (không chặn).

```ts
// frame-slots/refine-mask.ts
// Mở hình thái (erode rồi dilate) bằng cửa sổ vuông bán kính r, tách phần dính mỏng.
export function openMask(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const pass = (src: Uint8Array, want: 0 | 1): Uint8Array => {
    // want=1: dilate (any in window), want=0: erode (all in window). Tách ngang rồi dọc.
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = want === 1 ? 0 : 1;
      for (let k = -r; k <= r; k++) {
        const xx = x + k; const s = xx < 0 || xx >= w ? 0 : src[y * w + xx];
        if (want === 1 ? s : !s) { v = want === 1 ? 1 : 0; break; }
      }
      tmp[y * w + x] = v;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = want === 1 ? 0 : 1;
      for (let k = -r; k <= r; k++) {
        const yy = y + k; const s = yy < 0 || yy >= h ? 0 : tmp[yy * w + x];
        if (want === 1 ? s : !s) { v = want === 1 ? 1 : 0; break; }
      }
      out[y * w + x] = v;
    }
    return out;
  };
  return pass(pass(mask, 0), 1);
}
```

```ts
// frame-slots/auto-prepare.ts
import { detectRegions, sortReadingOrder, type Slot } from './detect-slots';
import { openMask } from './refine-mask';

export interface AutoResult {
  mode: 'alpha' | 'color' | 'none';
  markerColor?: { r: number; g: number; b: number };
  slots: Slot[];
  mask: Uint8Array;        // 1 = pixel sẽ bị đục (chỉ có khi mode 'color')
  needsPunch: boolean;
  warnings: string[];
}

const CANDIDATES = [
  { r: 255, g: 255, b: 255 },
  { r: 0, g: 255, b: 0 },
  { r: 255, g: 0, b: 255 },
];

export function autoPrepare(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): AutoResult {
  const total = w * h;
  const warnings: string[] = [];
  const empty: AutoResult = { mode: 'none', slots: [], mask: new Uint8Array(total), needsPunch: false, warnings };

  // 1) Ảnh đã có lỗ trong suốt?
  let transparent = 0;
  for (let i = 3; i < total * 4; i += 4) if (rgba[i] <= 10) transparent++;
  if (transparent / total > 0.02) {
    const { regions } = detectRegions(rgba, w, h, { mode: 'alpha' });
    if (regions.length) return { ...empty, mode: 'alpha', slots: sortReadingOrder(regions) };
  }

  // 2) Thử từng màu đánh dấu, chọn màu cho tổng diện tích lỗ lớn nhất
  let best: { c: (typeof CANDIDATES)[number]; res: ReturnType<typeof detectRegions>; area: number } | null = null;
  for (const c of CANDIDATES) {
    const res = detectRegions(rgba, w, h, { mode: 'color', color: c, tolerance: 40, minAreaRatio: 0.005 });
    const area = res.regions.reduce((s, r) => s + r.area, 0);
    if (res.regions.length && (!best || area > best.area)) best = { c, res, area };
  }
  if (!best) { warnings.push('Không tìm thấy lỗ nào'); return empty; }

  // 3) Mặt nạ lỗ + mở hình thái để cắt phần dính mỏng (viền sáng, mảng trắng của icon)
  const ids = new Set(best.res.regions.map((r) => r.id));
  const raw = new Uint8Array(total);
  for (let i = 0; i < total; i++) if (best.res.labels[i] && ids.has(best.res.labels[i])) raw[i] = 1;
  const minSide = Math.min(...best.res.regions.map((r) => Math.min(r.width, r.height)));
  const r = Math.max(1, Math.round(minSide * 0.03));
  const mask = openMask(raw, w, h, r);

  // 4) Hộp bao tính lại từ mặt nạ đã làm sạch; cảnh báo nếu lỗ bị vật che
  const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number; n: number }>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) continue;
    const id = best.res.labels[i]; if (!ids.has(id)) continue;
    const b = boxes.get(id) ?? { x0: w, y0: h, x1: -1, y1: -1, n: 0 };
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; b.n++;
    boxes.set(id, b);
  }
  const slots: Slot[] = [];
  for (const [id, b] of boxes) {
    const s = { x: b.x0, y: b.y0, width: b.x1 - b.x0 + 1, height: b.y1 - b.y0 + 1 };
    if (b.n / (s.width * s.height) < 0.9) warnings.push(`Lỗ tại (${s.x},${s.y}) bị vật che ${Math.round((1 - b.n / (s.width * s.height)) * 100)}%: phần che được giữ nguyên`);
    slots.push(s);
  }
  return { mode: 'color', markerColor: best.c, slots: sortReadingOrder(slots), mask, needsPunch: true, warnings };
}

export function applyMask(rgba: Uint8ClampedArray | Uint8Array, mask: Uint8Array) {
  for (let i = 0; i < mask.length; i++) if (mask[i]) rgba[i * 4 + 3] = 0;
}
```

Dùng trong trình duyệt:

```ts
const px = await loadFramePixels(file);                       // mục 3
const result = autoPrepare(px.imageData.data, px.width, px.height);

if (result.mode === 'alpha') {
  fileToSend = file;                                          // giữ nguyên file gốc
} else if (result.mode === 'color') {
  applyMask(px.imageData.data, result.mask);                  // đục thủng
  px.ctx.putImageData(px.imageData, 0, 0);
  fileToSend = await canvasToPngBlob(px.canvas);              // xuất PNG mới có lỗ trong suốt
}
// result.slots → layout_config.slots, result.warnings → hiện cho admin
```

### 11.3 Giao diện: cho admin sửa kết quả đục

- **Công tắc "Trước / Sau"**, và nền ca-rô hoặc ảnh mẫu phía sau để thấy chỗ đã đục.
- **Thanh trượt "Độ nhạy màu"** (dung sai 10–60) và **"Làm mịn mép"** (bán kính mở 0–8 px), kết quả cập nhật ngay.
- **Cọ "Giữ lại"**: tô lên chỗ bị đục nhầm (ví dụ phần trắng của icon) thì mặt nạ ở đó bị xóa.
- **Cọ "Đục thêm"**: tô lên chỗ còn sót mảng trắng thì thêm vào mặt nạ.
- Nút **Hoàn tác / Làm lại** (lưu mặt nạ theo từng nét cọ).
- Khi lưu, server vẫn kiểm tra tâm mỗi ô phải trong suốt (mục 5.2), nên dù admin chỉnh thế nào cũng không lưu được frame che mất ảnh.

### 11.4 Kết quả đã kiểm thử trên đúng ảnh Pokémon

| Kiểm tra | Kết quả |
|---|---|
| Tự chọn chế độ | `color`, màu **trắng**, mất khoảng 32 ms |
| Số lỗ phát hiện | **6**, thứ tự đúng (trái → phải, trên → dưới) |
| Pixel bị đục | 71.989 pixel; **màu RGB của mọi pixel còn lại giữ nguyên 100%** (chỉ đổi alpha của pixel trong mặt nạ) |
| Icon Pichu, Togepi, tia sét, Pikachu | Còn nguyên, đè lên ảnh chụp (xem ảnh nền đỏ khi đục thử) |
| Chạy lại trên ảnh đã đục | Nhận ra chế độ `alpha`, 6 lỗ, **không đục lần nữa** |
| Độ nhạy 12 (mặc định cũ) | Còn đốm trắng lởm chởm quanh tay Pichu và Togepi |
| Độ nhạy 40 + mở bán kính 3 | Mép gọn, icon nguyên vẹn |
| Mở bán kính 6 | Cắt hơi sâu vào góc lỗ gần icon, nên 3% cạnh ngắn là hợp lý |

**Còn tồn tại, chưa giải quyết hoàn toàn:**
- Ở lỗ dưới cùng bên trái, cạnh tai Pikachu còn một **mảng trắng nhỏ chưa được đục** (nằm sát icon). Đó là chỗ nên dùng cọ "Đục thêm" bằng tay.
- Hộp bao các lỗ lớn hơn 1 px mỗi cạnh so với phép đo tay, giống kết quả trên frame Sweet Moments, không ảnh hưởng.
- Nếu **icon có mảng trắng tinh liền với lỗ và không có viền tối** (ví dụ ngôi sao trắng không viền), thuật toán không phân biệt được với lỗ và sẽ đục luôn. Đây là giới hạn của phương pháp dựa trên màu. Cách xử lý: cọ "Giữ lại", hoặc designer dùng **màu đánh dấu `#00FF00`** cho lỗ thay vì trắng, thì icon trắng không bao giờ bị nhầm.
- Mới thử trên **một frame** (ảnh nhỏ 315 × 422). Chưa thử ảnh in độ phân giải cao hoặc lỗ không phải chữ nhật. Với ảnh lớn, bước mở hình thái chạy chậm hơn, nên đặt trong Web Worker.

### 11.5 Checklist bổ sung

- [ ] Frame lỗ trắng, không đục sẵn: tự phát hiện đủ lỗ và đục đúng
- [ ] Icon đè lên góc lỗ: còn nguyên sau khi đục
- [ ] Frame đã đục sẵn: không bị xử lý lại, file gửi lên là file gốc
- [ ] Frame lỗ `#00FF00` và có icon trắng cạnh lỗ: icon trắng không bị đục
- [ ] Cọ "Giữ lại" khôi phục phần bị đục nhầm; cọ "Đục thêm" đục phần còn sót
- [ ] Kéo thanh độ nhạy: mặt nạ cập nhật tức thì, không đơ giao diện
- [ ] Ảnh không có lỗ nào: báo rõ và chuyển sang vẽ tay
