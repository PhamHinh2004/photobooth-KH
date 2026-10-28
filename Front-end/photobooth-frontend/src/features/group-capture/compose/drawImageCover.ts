import { LayoutSlot } from '../types';

export function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap | HTMLImageElement | HTMLVideoElement,
  slot: LayoutSlot,
  verticalBias = 0.3, // 0 = top, 0.5 = center
) {
  const imageWidth = 'videoWidth' in img ? img.videoWidth : img.width;
  const imageHeight = 'videoHeight' in img ? img.videoHeight : img.height;
  if (imageWidth === 0 || imageHeight === 0) return;

  const sr = imageWidth / imageHeight;
  const dr = slot.width / slot.height;
  let sw = imageWidth, sh = imageHeight, sx = 0, sy = 0;
  
  if (sr > dr) { 
    sw = imageHeight * dr;
    sx = (imageWidth - sw) / 2;
  } else { 
    sh = imageWidth / dr;
    sy = (imageHeight - sh) * verticalBias;
  }
  
  ctx.drawImage(img, sx, sy, sw, sh, slot.x, slot.y, slot.width, slot.height);
}
