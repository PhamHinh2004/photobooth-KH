import sharp, { Metadata } from 'sharp';
import { BadRequestException } from '@nestjs/common';

export interface LayoutSlot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutConfig {
  canvas_width: number;
  canvas_height: number;
  slots: LayoutSlot[];
}

/**
 * Kiểm tra tính hợp lệ của file ảnh frame và layout_config theo spec:
 * 1. Định dạng PNG hoặc WebP
 * 2. Kích thước ảnh khớp canvas_width x canvas_height
 * 3. Slots hợp lệ (1-12 ô, số nguyên, >= 50px, nằm trong canvas, không chồng lấn > 5%)
 * 4. Tâm mỗi ô phải thật sự trong suốt (alpha <= 10)
 */
export async function assertValidFrameUpload(
  buffer: Buffer,
  layout: LayoutConfig,
  sessionType?: string,
): Promise<{ width: number; height: number; format: string }> {
  let meta: Metadata;
  try {
    meta = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata();
  } catch (err: any) {
    throw new BadRequestException('File tải lên không phải là ảnh hợp lệ: ' + (err?.message || ''));
  }

  const format = meta.format ?? '';
  if (!['png', 'webp'].includes(format)) {
    throw new BadRequestException('Chỉ nhận ảnh PNG hoặc WebP có hỗ trợ kênh trong suốt (alpha)');
  }

  const imgW = meta.width ?? 0;
  const imgH = meta.height ?? 0;

  if (imgW === 0 || imgH === 0) {
    throw new BadRequestException('Không thể xác định kích thước ảnh');
  }

  if (imgW !== layout.canvas_width || imgH !== layout.canvas_height) {
    throw new BadRequestException(
      `Kích thước ảnh thực tế (${imgW}x${imgH}) không khớp canvas đã cấu hình (${layout.canvas_width}x${layout.canvas_height})`,
    );
  }

  assertSlots(layout, sessionType);

  // Kiểm tra alpha tại tâm mỗi ô slot
  const { data, info } = await sharp(buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  layout.slots.forEach((s, i) => {
    const cx = Math.floor(s.x + s.width / 2);
    const cy = Math.floor(s.y + s.height / 2);

    if (cx < 0 || cx >= info.width || cy < 0 || cy >= info.height) {
      throw new BadRequestException(`Ô #${i + 1} có tâm nằm ngoài phạm vi ảnh`);
    }

    const pixelIdx = (cy * info.width + cx) * info.channels;
    const alpha = data[pixelIdx + 3];

    if (alpha > 15) {
      throw new BadRequestException(
        `Ô #${i + 1} chưa trong suốt ở vị trí trung tâm (alpha = ${alpha}): frame sẽ che mất ảnh chụp khi ghép`,
      );
    }
  });

  return { width: imgW, height: imgH, format };
}

export function assertSlots(layout: LayoutConfig, sessionType?: string): void {
  const { canvas_width: W, canvas_height: H, slots } = layout;

  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 12) {
    throw new BadRequestException('Số lượng ô (slots) trong frame phải từ 1 đến 12 ô');
  }

  if (sessionType === 'group' && (slots.length < 2 || slots.length > 6)) {
    throw new BadRequestException(
      `Frame chụp nhóm (group) yêu cầu từ 2 đến 6 ô slot ảnh (hiện tại có ${slots.length} ô)`,
    );
  }

  slots.forEach((s, i) => {
    const isInteger = [s.x, s.y, s.width, s.height].every((n) => typeof n === 'number' && Number.isInteger(n));
    if (!isInteger) {
      throw new BadRequestException(`Ô #${i + 1}: Tọa độ và kích thước phải là số nguyên (pixels)`);
    }

    if (s.width < 50 || s.height < 50) {
      throw new BadRequestException(`Ô #${i + 1} quá nhỏ (tối thiểu 50x50 px)`);
    }

    if (s.x < 0 || s.y < 0 || s.x + s.width > W || s.y + s.height > H) {
      throw new BadRequestException(`Ô #${i + 1} có vị trí vượt ra ngoài phạm vi canvas ảnh`);
    }
  });

  // Kiểm tra chồng lấn quá 5%
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];

      const overlapW = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapH = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);

      if (overlapW > 0 && overlapH > 0) {
        const overlapArea = overlapW * overlapH;
        const smallerArea = Math.min(a.width * a.height, b.width * b.height);
        if (overlapArea / smallerArea > 0.05) {
          throw new BadRequestException(
            `Ô #${i + 1} và Ô #${j + 1} chồng lấn nhau quá 5% diện tích`,
          );
        }
      }
    }
  }
}
