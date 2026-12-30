import i18n from '@/shared/i18n';
import { Slot } from './detect-slots';

export interface PresetOptions {
  rows: number;
  cols: number;
  rowCounts?: number[];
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

  const rowDistribution =
    p.rowCounts && p.rowCounts.length > 0
      ? p.rowCounts
      : Array.from({ length: p.rows }, () => p.cols);

  const maxCols = Math.max(1, ...rowDistribution);
  const totalRows = Math.max(1, rowDistribution.length);

  const usableW = p.canvasWidth - 2 * margin - gap * (maxCols - 1);
  const usableH = p.canvasHeight - topInset - bottomInset - gap * (totalRows - 1);

  const slotW = Math.max(50, Math.floor(usableW / maxCols));
  const slotH = Math.max(50, Math.floor(usableH / totalRows));

  const slots: Slot[] = [];
  rowDistribution.forEach((colsInRow, r) => {
    const rowWidth = colsInRow * slotW + Math.max(0, colsInRow - 1) * gap;
    const startX = Math.round((p.canvasWidth - rowWidth) / 2);
    const y = Math.round(topInset + r * (slotH + gap));
    for (let c = 0; c < colsInRow; c++) {
      slots.push({
        x: Math.round(startX + c * (slotW + gap)),
        y,
        width: slotW,
        height: slotH,
      });
    }
  });
  return slots;
}

export interface CommonPreset {
  id: string;
  label: string;
  rows: number;
  cols: number;
  rowCounts?: number[];
}

export const COMMON_PRESETS: CommonPreset[] = [
  { id: '1x4', get label() { return i18n.t('frameMeta.presets.1x4'); }, rows: 4, cols: 1 },
  { id: '1x3', get label() { return i18n.t('frameMeta.presets.1x3'); }, rows: 3, cols: 1 },
  { id: '2x2', get label() { return i18n.t('frameMeta.presets.2x2'); }, rows: 2, cols: 2 },
  { id: '5_3_2', get label() { return i18n.t('frameMeta.presets.5_3_2'); }, rows: 2, cols: 3, rowCounts: [3, 2] },
  { id: '5_2_3', get label() { return i18n.t('frameMeta.presets.5_2_3'); }, rows: 2, cols: 3, rowCounts: [2, 3] },
  { id: '2x3', get label() { return i18n.t('frameMeta.presets.2x3'); }, rows: 3, cols: 2 },
  { id: '3x2', get label() { return i18n.t('frameMeta.presets.3x2'); }, rows: 2, cols: 3 },
  { id: '7_4_3', get label() { return i18n.t('frameMeta.presets.7_4_3'); }, rows: 2, cols: 4, rowCounts: [4, 3] },
  { id: '7_3_4', get label() { return i18n.t('frameMeta.presets.7_3_4'); }, rows: 2, cols: 4, rowCounts: [3, 4] },
  { id: '4x2', get label() { return i18n.t('frameMeta.presets.4x2'); }, rows: 2, cols: 4 },
  { id: '2x4', get label() { return i18n.t('frameMeta.presets.2x4'); }, rows: 4, cols: 2 },
  { id: '1x1', get label() { return i18n.t('frameMeta.presets.1x1'); }, rows: 1, cols: 1 },
];

