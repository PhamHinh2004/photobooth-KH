import { Slot } from './detect-slots';

export interface PresetOptions {
  rows: number;
  cols: number;
  canvasWidth: number;
  canvasHeight: number;
  margin?: number;
  gap?: number;
  topInset?: number;
  bottomInset?: number;
}

export function presetSlots(p: PresetOptions): Slot[] {
  const margin = p.margin ?? Math.round(p.canvasWidth * 0.06);
  const gap = p.gap ?? Math.round(p.canvasWidth * 0.03);
  const topInset = p.topInset ?? margin;
  const bottomInset = p.bottomInset ?? Math.round(p.canvasHeight * 0.08);

  const usableW = p.canvasWidth - 2 * margin - gap * (p.cols - 1);
  const usableH = p.canvasHeight - topInset - bottomInset - gap * (p.rows - 1);

  const slotW = Math.max(50, Math.floor(usableW / p.cols));
  const slotH = Math.max(50, Math.floor(usableH / p.rows));

  const slots: Slot[] = [];
  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      slots.push({
        x: Math.round(margin + c * (slotW + gap)),
        y: Math.round(topInset + r * (slotH + gap)),
        width: slotW,
        height: slotH,
      });
    }
  }
  return slots;
}

export const COMMON_PRESETS = [
  { id: '1x4', label: 'Dải 1×4 (Strip dọc)', rows: 4, cols: 1 },
  { id: '1x3', label: 'Dải 1×3 (Strip dọc)', rows: 3, cols: 1 },
  { id: '2x2', label: 'Lưới 2×2 (Square/Grid)', rows: 2, cols: 2 },
  { id: '2x3', label: 'Lưới 2×3 (2 cột 3 hàng)', rows: 3, cols: 2 },
  { id: '3x2', label: 'Lưới 3×2 (3 cột 2 hàng)', rows: 2, cols: 3 },
  { id: '4x2', label: 'Lưới 4×2 (4 cột 2 hàng)', rows: 2, cols: 4 },
  { id: '2x4', label: 'Lưới 2×4 (2 cột 4 hàng)', rows: 4, cols: 2 },
  { id: '1x1', label: '1 Ô Đơn (Polaroid / Full)', rows: 1, cols: 1 },
];

