import frameOptionsData from '@/shared/data/frame_options.json';
import i18n from '@/shared/i18n';
import type { PackageOption } from '@/shared/types/capture.types';

export interface GroupFrameLayout extends PackageOption {
  rows: number[];
}

const soloOptions = frameOptionsData as PackageOption[];
const soloOptionsById = new Map(soloOptions.map((option) => [option.id, option]));

function createLayout(id: string, rows: number[]): GroupFrameLayout {
  const soloOption = soloOptionsById.get(id);
  const slotsCount = rows.reduce((total, count) => total + count, 0);

  return {
    id,
    title: i18n.t(`groupCapture.layouts.titles.${id}`, {
      defaultValue: i18n.t('groupCapture.layouts.fallbackTitle', { id, count: slotsCount }),
    }),
    subtitle: i18n.t(`groupCapture.layouts.subtitles.${id}`, {
      defaultValue: i18n.t('groupCapture.layouts.defaultSubtitle', { count: slotsCount }),
    }),
    slotsCount,
    shotsCount: slotsCount,
    dimensions: soloOption?.dimensions ?? '10x15 cm',
    icon: soloOption?.icon ?? '▦',
    category: soloOption?.category ?? 'grid',
    rows,
  };
}

const layoutSpecsByGroupSize: Record<number, Array<{ id: string; rows: number[] }>> = {
  2: [
    { id: '2x2', rows: [2, 2] },
    { id: '1x4', rows: [1, 1, 1, 1] },
    { id: '2x3', rows: [2, 2, 2] },
  ],
  3: [{ id: '3x2', rows: [3, 3] }],
  4: [
    { id: '2x2', rows: [2, 2] },
    { id: '1x4', rows: [1, 1, 1, 1] },
    { id: '4x2', rows: [4, 4] },
  ],
  5: [
    { id: '5_3_2', rows: [3, 2] },
    { id: '5_2_3', rows: [2, 3] },
  ],
  6: [{ id: '3x2', rows: [3, 3] }],
  7: [
    { id: '7_4_3', rows: [4, 3] },
    { id: '7_3_4', rows: [3, 4] },
  ],
  8: [{ id: '4x2', rows: [4, 4] }],
};

export function getGroupFrameLayouts(groupSize: number): GroupFrameLayout[] {
  const specs = layoutSpecsByGroupSize[groupSize] ?? [];
  return specs.map((spec) => createLayout(spec.id, spec.rows));
}