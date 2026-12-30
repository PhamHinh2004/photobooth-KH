import i18n from '@/shared/i18n';
import { detectRegions, sortReadingOrder, type Slot, type Region } from './detect-slots';
import { openMask, expandMaskToEdges } from './refine-mask';
import { loadCorsImage } from '../imageUrl';

export interface AutoResult {
  mode: 'alpha' | 'color' | 'none';
  markerColor?: { r: number; g: number; b: number };
  slots: Slot[];
  regions?: Region[];
  mask: Uint8Array; // 1 = pixel sẽ bị đục thành alpha 0
  needsPunch: boolean;
  warnings: string[];
}

export const CANDIDATES = [
  {
    get label() {
      return i18n.t('frameMeta.autoPrepare.markerColors.white');
    },
    r: 255,
    g: 255,
    b: 255,
  },
  {
    get label() {
      return i18n.t('frameMeta.autoPrepare.markerColors.green');
    },
    r: 0,
    g: 255,
    b: 0,
  },
  {
    get label() {
      return i18n.t('frameMeta.autoPrepare.markerColors.magenta');
    },
    r: 255,
    g: 0,
    b: 255,
  },
  {
    get label() {
      return i18n.t('frameMeta.autoPrepare.markerColors.blue');
    },
    r: 0,
    g: 0,
    b: 255,
  },
];

export async function loadFramePixels(file: File): Promise<{
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
  width: number;
  height: number;
}> {
  // canvas sẽ sử dụng để giải mã bảng màu 
const bitmap = await createImageBitmap(file);          // 1. Giải mã file ảnh
const canvas = document.createElement('canvas');       // 2. Tạo 1 Canvas ẩn trong bộ nhớ
canvas.width = bitmap.width;
canvas.height = bitmap.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
ctx.drawImage(bitmap, 0, 0);                           // 3. Vẽ ảnh lên Canvas
const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height); // 4. Lấy mảng màu từng pixel
  return { canvas, ctx, imageData, width: bitmap.width, height: bitmap.height };
}

export async function loadFramePixelsFromUrl(url: string): Promise<{
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
  width: number;
  height: number;
}> {
  const img = await loadCorsImage(url, { timeoutMs: 15000 }).catch(() => {
    throw new Error(i18n.t('frameMeta.autoPrepare.loadImageError', { url }));
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, ctx, imageData, width: canvas.width, height: canvas.height };
}

export function autoPrepare(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  customOptions?: {
    forcedMode?: 'alpha' | 'color';
    color?: { r: number; g: number; b: number };
    tolerance?: number;
    openRadius?: number;
    edgeClean?: number;
  },
): AutoResult {
  const total = w * h;
  const warnings: string[] = [];
  const empty: AutoResult = {
    mode: 'none',
    slots: [],
    mask: new Uint8Array(total),
    needsPunch: false,
    warnings,
  };

  const forcedMode = customOptions?.forcedMode;

  // 1) Kiểm tra nếu ảnh đã có lỗ trong suốt (alpha <= 10)
  if (forcedMode === 'alpha' || !forcedMode) {
    let transparent = 0;
    for (let i = 3; i < total * 4; i += 4) {
      if (rgba[i] <= 10) transparent++;
    }

    if (transparent / total > 0.02 || forcedMode === 'alpha') {
      const { regions } = detectRegions(rgba, w, h, { mode: 'alpha', alphaMax: 10 });
      if (regions.length) {
        return {
          mode: 'alpha',
          slots: sortReadingOrder(regions),
          regions,
          mask: new Uint8Array(total),
          needsPunch: false,
          warnings,
        };
      }
    }
  }

  // 2) Chế độ Color: thử từng màu đánh dấu, hoặc dùng màu chỉ định
  const colorCandidates = customOptions?.color ? [customOptions.color] : CANDIDATES;
  const tolerance = customOptions?.tolerance ?? 50;

  let best: {
    c: { r: number; g: number; b: number };
    res: ReturnType<typeof detectRegions>;
    area: number;
  } | null = null;

  for (const c of colorCandidates) {
    const res = detectRegions(rgba, w, h, {
      mode: 'color',
      color: c,
      tolerance,
      minAreaRatio: 0.005,
    });
    const area = res.regions.reduce((s, r) => s + r.area, 0);
    if (res.regions.length && (!best || area > best.area)) {
      best = { c, res, area };
    }
  }

  if (!best || best.res.regions.length === 0) {
    warnings.push(i18n.t('frameMeta.autoPrepare.noSlotsWarning'));
    return empty;
  }

  // 3) Tạo mặt nạ lỗ + mở hình thái (morphological opening) để làm sạch viền & bảo vệ icon đè góc
  const ids = new Set(best.res.regions.map((r) => r.id));
  const raw = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (best.res.labels[i] && ids.has(best.res.labels[i])) {
      raw[i] = 1;
    }
  }

  const minSide = Math.min(...best.res.regions.map((r) => Math.min(r.width, r.height)));
  const defaultRadius = Math.max(1, Math.round(minSide * 0.025));
  const r = customOptions?.openRadius !== undefined ? customOptions.openRadius : defaultRadius;
  const rawCleanedMask = openMask(raw, w, h, r);

  // 4) Tính lại bounding box từ mặt nạ đã mở hình thái
  const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number; n: number }>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!rawCleanedMask[i]) continue;
      const id = best.res.labels[i];
      if (!ids.has(id)) continue;
      const b = boxes.get(id) ?? { x0: w, y0: h, x1: -1, y1: -1, n: 0 };
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      b.n++;
      boxes.set(id, b);
    }
  }

  const slots: Slot[] = [];
  for (const [, b] of boxes) {
    const s = {
      x: b.x0,
      y: b.y0,
      width: b.x1 - b.x0 + 1,
      height: b.y1 - b.y0 + 1,
    };
    const slotArea = s.width * s.height;
    if (slotArea > 0 && b.n / slotArea < 0.9) {
      warnings.push(
        i18n.t('frameMeta.autoPrepare.coveredSlotWarning', {
          x: s.x,
          y: s.y,
          percent: Math.round((1 - b.n / slotArea) * 100),
        }),
      );
    }
    slots.push(s);
  }

  // 5) Dọn sạch viền mép (Clean Edges): nở mặt nạ vào các pixel sáng do khử răng cưa/nén JPEG
  const edgeCleanSteps = customOptions?.edgeClean !== undefined ? customOptions.edgeClean : 2;
  const punchMask = expandMaskToEdges(rawCleanedMask, rgba, w, h, edgeCleanSteps, best.c);

  return {
    mode: 'color',
    markerColor: best.c,
    slots: sortReadingOrder(slots),
    regions: best.res.regions,
    mask: punchMask,
    needsPunch: true,
    warnings,
  };
}

/**
 * Đục sạch toàn bộ các pixel màu sáng bên trong hộp bao của các ô slot (trừ các chi tiết màu tối/màu icon)
 */
export function punchSlotBoxes(
  mask: Uint8Array,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  slots: Slot[],
): Uint8Array {
  const out = new Uint8Array(mask);
  for (const s of slots) {
    const x0 = Math.max(0, Math.round(s.x));
    const y0 = Math.max(0, Math.round(s.y));
    const x1 = Math.min(w - 1, Math.round(s.x + s.width - 1));
    const y1 = Math.min(h - 1, Math.round(s.y + s.height - 1));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        const p = i * 4;
        const r = rgba[p];
        const g = rgba[p + 1];
        const b = rgba[p + 2];
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        // Nếu pixel sáng (màu trắng của lỗ) thì đánh dấu đục
        if (luminance >= 160) {
          out[i] = 1;
        }
      }
    }
  }
  return out;
}

/**
 * Cọ đục thủng hoặc khôi phục thủ công (vẽ hình tròn tại cx, cy với bán kính radius)
 */
export function applyBrushToMask(
  mask: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  value: 1 | 0, // 1: đục thủng, 0: khôi phục
): Uint8Array {
  const out = new Uint8Array(mask);
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        out[y * w + x] = value;
      }
    }
  }
  return out;
}

export function applyMask(rgba: Uint8ClampedArray | Uint8Array, mask: Uint8Array): void {
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) {
      rgba[i * 4 + 3] = 0; // Đục thủng thành trong suốt
    }
  }
}

export async function exportPunchedBlob(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  imageData: ImageData,
  mask: Uint8Array,
): Promise<Blob> {
  const workingData = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height,
  );
  applyMask(workingData.data, mask);
  ctx.putImageData(workingData, 0, 0);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(i18n.t('frameMeta.autoPrepare.exportPngError')))), 'image/png');
  });
}

