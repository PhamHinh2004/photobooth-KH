// frame-slots/detect-slots.ts
export interface Slot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Region extends Slot {
  id: number;
  area: number;
}

export interface DetectOptions {
  /** 'alpha': lỗ là vùng trong suốt. 'color': lỗ là vùng một màu (trắng hoặc màu đánh dấu). */
  mode: 'alpha' | 'color';
  /** mode 'alpha': pixel có alpha <= alphaMax được coi là lỗ. Mặc định 10. */
  alphaMax?: number;
  /** mode 'color': màu của lỗ. Mặc định trắng. */
  color?: { r: number; g: number; b: number };
  /** mode 'color': độ lệch cho phép trên mỗi kênh màu. Mặc định 12. */
  tolerance?: number;
  /** Bỏ vùng có diện tích nhỏ hơn tỉ lệ này so với cả ảnh. Mặc định 0.005. */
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
    minAreaRatio = 0.005,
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

    let minX = width,
      minY = height,
      maxX = -1,
      maxY = -1,
      area = 0;
    let touchesBorder = false;

    while (sp > 0) {
      const idx = stack[--sp];
      const x = idx % width;
      const y = Math.floor(idx / width);
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesBorder = true;

      if (x > 0) {
        const n = idx - 1;
        if (isHole[n] && labels[n] === 0) {
          labels[n] = id;
          stack[sp++] = n;
        }
      }
      if (x < width - 1) {
        const n = idx + 1;
        if (isHole[n] && labels[n] === 0) {
          labels[n] = id;
          stack[sp++] = n;
        }
      }
      if (y > 0) {
        const n = idx - width;
        if (isHole[n] && labels[n] === 0) {
          labels[n] = id;
          stack[sp++] = n;
        }
      }
      if (y < height - 1) {
        const n = idx + width;
        if (isHole[n] && labels[n] === 0) {
          labels[n] = id;
          stack[sp++] = n;
        }
      }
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
  const medianHeight = heights[Math.floor(heights.length / 2)] || 100;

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
  if (current.length) {
    rows.push(current);
  }

  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}

/**
 * Đục thủng các vùng được chọn (alpha = 0) để xuất PNG có lỗ trong suốt.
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
          (x > 0 && hole[i - 1]) ||
          (x < width - 1 && hole[i + 1]) ||
          (y > 0 && hole[i - width]) ||
          (y < height - 1 && hole[i + width])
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

