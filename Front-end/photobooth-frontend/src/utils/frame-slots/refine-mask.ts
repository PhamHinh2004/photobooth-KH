// frame-slots/refine-mask.ts
// Mở hình thái (erode rồi dilate) bằng cửa sổ vuông bán kính r, tách phần dính mỏng và làm sạch mép.
export function openMask(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return new Uint8Array(mask);

  const pass = (src: Uint8Array, want: 0 | 1): Uint8Array => {
    // want=1: dilate (any in window), want=0: erode (all in window). Tách ngang rồi dọc.
    const tmp = new Uint8Array(w * h);
    const out = new Uint8Array(w * h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = want === 1 ? 0 : 1;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          const s = xx < 0 || xx >= w ? 0 : src[y * w + xx];
          if (want === 1 ? s : !s) {
            v = want === 1 ? 1 : 0;
            break;
          }
        }
        tmp[y * w + x] = v;
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = want === 1 ? 0 : 1;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          const s = yy < 0 || yy >= h ? 0 : tmp[yy * w + x];
          if (want === 1 ? s : !s) {
            v = want === 1 ? 1 : 0;
            break;
          }
        }
        out[y * w + x] = v;
      }
    }
    return out;
  };

  // Erode trước rồi dilate (Opening)
  return pass(pass(mask, 0), 1);
}

/**
 * Nở mặt nạ lỗ ra các pixel viền sáng (anti-aliasing) hoặc các pixel gần màu lỗ.
 * Giúp xóa sạch hoàn toàn các vệt trắng mép lỗ mà không ăn vào đường viền màu tối hoặc icon.
 */
export function expandMaskToEdges(
  mask: Uint8Array,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  steps: number = 2,
  targetColor = { r: 255, g: 255, b: 255 },
): Uint8Array {
  if (steps <= 0) return new Uint8Array(mask);

  const out = new Uint8Array(mask);

  // Pixel được coi là mép lỗ nếu nó sáng (nếu targetColor là trắng) hoặc gần targetColor
  const isCandidate = (idx: number) => {
    const p = idx * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const a = rgba[p + 3];
    if (a < 50) return true; // Đã gần trong suốt

    // Nếu targetColor là màu trắng (r, g, b đều cao):
    // Các pixel viền khử răng cưa/nén JPEG mép lỗ thường có luminance >= 165
    if (targetColor.r >= 230 && targetColor.g >= 230 && targetColor.b >= 230) {
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      return luminance >= 165;
    }

    // Với các màu khác (như xanh lá #00FF00): kiểm tra khoảng cách màu
    const dist = Math.abs(r - targetColor.r) + Math.abs(g - targetColor.g) + Math.abs(b - targetColor.b);
    return dist <= 120;
  };

  for (let s = 0; s < steps; s++) {
    const grow: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (out[i] || !isCandidate(i)) continue;

        // Nếu có ít nhất 1 pixel lân cận trong 4 hướng là lỗ thì mở rộng
        if (
          (x > 0 && out[i - 1]) ||
          (x < w - 1 && out[i + 1]) ||
          (y > 0 && out[i - w]) ||
          (y < h - 1 && out[i + w])
        ) {
          grow.push(i);
        }
      }
    }
    if (grow.length === 0) break;
    for (const idx of grow) {
      out[idx] = 1;
    }
  }

  return out;
}
