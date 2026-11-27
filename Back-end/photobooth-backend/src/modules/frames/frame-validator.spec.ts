import { BadRequestException } from '@nestjs/common';
import { assertSlots, LayoutConfig } from './frame-validator';

function makeGridLayout(rowCounts: number[]): LayoutConfig {
  const slotW = 170;
  const slotH = 180;
  const gap = 20;
  const margin = 20;
  const maxCols = Math.max(...rowCounts);
  const canvasWidth = margin * 2 + maxCols * slotW + (maxCols - 1) * gap;
  const canvasHeight = margin * 2 + rowCounts.length * slotH + (rowCounts.length - 1) * gap;
  const slots = rowCounts.flatMap((cols, r) => {
    const rowWidth = cols * slotW + (cols - 1) * gap;
    const startX = Math.round((canvasWidth - rowWidth) / 2);
    const y = margin + r * (slotH + gap);
    return Array.from({ length: cols }, (_, c) => ({
      x: startX + c * (slotW + gap),
      y,
      width: slotW,
      height: slotH,
    }));
  });

  return { canvas_width: canvasWidth, canvas_height: canvasHeight, slots };
}

describe('frame-validator assertSlots', () => {
  it('accepts 5-slot layouts (3-2 and 2-3) for group and both sessions', () => {
    const layout532 = makeGridLayout([3, 2]);
    const layout523 = makeGridLayout([2, 3]);

    expect(() => assertSlots(layout532, 'group')).not.toThrow();
    expect(() => assertSlots(layout523, 'both')).not.toThrow();
  });

  it('accepts 7-slot layouts (4-3 and 3-4) and 8-slot layouts for group sessions', () => {
    const layout743 = makeGridLayout([4, 3]);
    const layout734 = makeGridLayout([3, 4]);
    const layout8 = makeGridLayout([4, 4]);

    expect(() => assertSlots(layout743, 'group')).not.toThrow();
    expect(() => assertSlots(layout734, 'group')).not.toThrow();
    expect(() => assertSlots(layout8, 'group')).not.toThrow();
  });

  it('rejects group frames with fewer than 2 or more than 8 slots', () => {
    const layout1 = makeGridLayout([1]);
    const layout9 = makeGridLayout([3, 3, 3]);

    expect(() => assertSlots(layout1, 'group')).toThrow(BadRequestException);
    expect(() => assertSlots(layout9, 'group')).toThrow(BadRequestException);
  });
});
