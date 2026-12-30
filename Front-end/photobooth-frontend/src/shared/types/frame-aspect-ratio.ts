import i18n from '@/shared/i18n';

/** Khớp chính xác với enum FrameAspectRatio ở backend */
export const FRAME_ASPECT_RATIOS = [
  '1x4',
  '2x2',
  '2x3',
  '3x2',
  '3x3',
  '2x4',
  '4x2',
  '2x4_vertical',
  '2x4_horizontal',
  '5_3_2',
  '5_2_3',
  '7_4_3',
  '7_3_4',
] as const;

export type FrameAspectRatio = (typeof FRAME_ASPECT_RATIOS)[number];

export interface FrameAspectRatioMeta {
  value: FrameAspectRatio;
  label: string;
  shortLabel: string;
  slotCount: number;
  rowCounts: number[];
  orientation: 'vertical' | 'horizontal' | 'square';
}

export const FRAME_ASPECT_RATIO_META: FrameAspectRatioMeta[] = [
  {
    value: '1x4',
    get label() { return i18n.t('frameMeta.ratios.1x4.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.1x4.shortLabel'); },
    slotCount: 4,
    rowCounts: [1, 1, 1, 1],
    orientation: 'vertical',
  },
  {
    value: '2x2',
    get label() { return i18n.t('frameMeta.ratios.2x2.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.2x2.shortLabel'); },
    slotCount: 4,
    rowCounts: [2, 2],
    orientation: 'square',
  },
  {
    value: '2x3',
    get label() { return i18n.t('frameMeta.ratios.2x3.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.2x3.shortLabel'); },
    slotCount: 6,
    rowCounts: [2, 2, 2],
    orientation: 'vertical',
  },
  {
    value: '3x2',
    get label() { return i18n.t('frameMeta.ratios.3x2.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.3x2.shortLabel'); },
    slotCount: 6,
    rowCounts: [3, 3],
    orientation: 'horizontal',
  },
  {
    value: '3x3',
    get label() { return i18n.t('frameMeta.ratios.3x3.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.3x3.shortLabel'); },
    slotCount: 9,
    rowCounts: [3, 3, 3],
    orientation: 'square',
  },
  {
    value: '2x4',
    get label() { return i18n.t('frameMeta.ratios.2x4.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.2x4.shortLabel'); },
    slotCount: 8,
    rowCounts: [2, 2, 2, 2],
    orientation: 'vertical',
  },
  {
    value: '4x2',
    get label() { return i18n.t('frameMeta.ratios.4x2.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.4x2.shortLabel'); },
    slotCount: 8,
    rowCounts: [4, 4],
    orientation: 'horizontal',
  },
  {
    value: '2x4_vertical',
    get label() { return i18n.t('frameMeta.ratios.2x4_vertical.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.2x4_vertical.shortLabel'); },
    slotCount: 8,
    rowCounts: [2, 2, 2, 2],
    orientation: 'vertical',
  },
  {
    value: '2x4_horizontal',
    get label() { return i18n.t('frameMeta.ratios.2x4_horizontal.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.2x4_horizontal.shortLabel'); },
    slotCount: 8,
    rowCounts: [4, 4],
    orientation: 'horizontal',
  },
  {
    value: '5_3_2',
    get label() { return i18n.t('frameMeta.ratios.5_3_2.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.5_3_2.shortLabel'); },
    slotCount: 5,
    rowCounts: [3, 2],
    orientation: 'horizontal',
  },
  {
    value: '5_2_3',
    get label() { return i18n.t('frameMeta.ratios.5_2_3.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.5_2_3.shortLabel'); },
    slotCount: 5,
    rowCounts: [2, 3],
    orientation: 'horizontal',
  },
  {
    value: '7_4_3',
    get label() { return i18n.t('frameMeta.ratios.7_4_3.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.7_4_3.shortLabel'); },
    slotCount: 7,
    rowCounts: [4, 3],
    orientation: 'horizontal',
  },
  {
    value: '7_3_4',
    get label() { return i18n.t('frameMeta.ratios.7_3_4.label'); },
    get shortLabel() { return i18n.t('frameMeta.ratios.7_3_4.shortLabel'); },
    slotCount: 7,
    rowCounts: [3, 4],
    orientation: 'horizontal',
  },
];

const ASPECT_RATIO_META_MAP = new Map<string, FrameAspectRatioMeta>(
  FRAME_ASPECT_RATIO_META.map((item) => [item.value, item]),
);

const LEGACY_RATIO_ALIASES: Record<string, FrameAspectRatio> = {
  '5p_3-2': '5_3_2',
  '5-special': '5_3_2',
  '5p_2-3': '5_2_3',
  '7p_4-3': '7_4_3',
  '7p_3-4': '7_3_4',
};

const RATIO_TO_BASE_FRAME_ID: Record<string, string> = {
  '5_3_2': '5p_3-2',
  '5_2_3': '5p_2-3',
  '7_4_3': '7p_4-3',
  '7_3_4': '7p_3-4',
};

export function normalizeAspectRatio(ratio?: string | null): FrameAspectRatio | undefined {
  if (!ratio) return undefined;
  const trimmed = ratio.trim();
  const normalized = LEGACY_RATIO_ALIASES[trimmed] ?? trimmed;
  return ASPECT_RATIO_META_MAP.has(normalized) ? (normalized as FrameAspectRatio) : undefined;
}

export function getAspectRatioMeta(ratio?: string | null): FrameAspectRatioMeta | undefined {
  const normalized = normalizeAspectRatio(ratio);
  return normalized ? ASPECT_RATIO_META_MAP.get(normalized) : undefined;
}

export function getAspectRatioLabel(ratio?: string | null): string {
  if (!ratio) return i18n.t('frameMeta.custom');
  return getAspectRatioMeta(ratio)?.label ?? ratio;
}

export function getLocalizedFrameAspectRatioLabel(ratio?: string | null): string {
  return getAspectRatioLabel(ratio);
}

export function getAspectRatioRowCounts(ratio?: string | null): number[] | undefined {
  return getAspectRatioMeta(ratio)?.rowCounts;
}

export function getAspectRatioSelectOptions(options?: {
  includeLegacy2x4?: boolean;
  include3x3?: boolean;
}): { label: string; value: FrameAspectRatio }[] {
  const { includeLegacy2x4 = false, include3x3 = false } = options ?? {};
  return FRAME_ASPECT_RATIO_META.filter((item) => {
    if (!includeLegacy2x4 && (item.value === '2x4_vertical' || item.value === '2x4_horizontal')) {
      return false;
    }
    if (!include3x3 && item.value === '3x3') {
      return false;
    }
    return true;
  }).map((item) => ({ label: item.label, value: item.value }));
}

export function findBaseFrameConfig<T extends { id: string }>(
  baseFrames: T[],
  layoutOrRatio?: string | null,
): T | undefined {
  if (!layoutOrRatio) return undefined;
  const direct = baseFrames.find((item) => item.id === layoutOrRatio);
  if (direct) return direct;

  const normalized = normalizeAspectRatio(layoutOrRatio);
  if (!normalized) return undefined;

  const mappedBaseId = RATIO_TO_BASE_FRAME_ID[normalized] ?? normalized;
  return baseFrames.find((item) => item.id === normalized || item.id === mappedBaseId);
}

/**
 * Gợi ý mã aspect_ratio từ số lượng/bố cục các ô slot phát hiện được và kích thước ảnh.
 */
export function suggestAspectRatioFromLayout(
  width: number,
  height: number,
  slots: { x: number; y: number; width: number; height: number }[],
): FrameAspectRatio {
  if (slots.length > 0) {
    const rows: { centerY: number; count: number }[] = [];
    const sorted = [...slots].sort((a, b) => a.y - b.y);
    const heights = slots.map((s) => s.height).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] || 100;

    for (const s of sorted) {
      const cy = s.y + s.height / 2;
      const existingRow = rows.find((r) => Math.abs(cy - r.centerY) <= medianH * 0.55);
      if (existingRow) {
        existingRow.count += 1;
      } else {
        rows.push({ centerY: cy, count: 1 });
      }
    }

    const pattern = rows.map((r) => r.count).join(',');
    if (slots.length === 5) {
      if (pattern === '2,3') return '5_2_3';
      return '5_3_2';
    }
    if (slots.length === 7) {
      if (pattern === '3,4') return '7_3_4';
      return '7_4_3';
    }
    if (slots.length === 4) {
      if (rows.length === 4) return '1x4';
      if (rows.length === 2) return '2x2';
    }
    if (slots.length === 6) {
      if (rows.length === 2) return '3x2';
      if (rows.length === 3) return '2x3';
    }
    if (slots.length === 8) {
      if (rows.length === 2) return '4x2';
      if (rows.length === 4) return '2x4';
    }
  }

  const ratio = height > 0 ? width / height : 1;
  if (ratio < 0.35) return '1x4';
  if (ratio < 0.65) return '2x3';
  if (ratio < 1.05) return '2x2';
  if (ratio < 1.35) return '3x2';
  return '4x2';
}
