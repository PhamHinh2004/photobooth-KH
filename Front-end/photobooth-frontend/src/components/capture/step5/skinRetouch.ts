import type { FaceLandmarker } from '@mediapipe/tasks-vision'

interface Point {
  x: number
  y: number
}

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]
const UPPER_FACE_CONTOUR = new Set([10, 338, 297, 332, 284, 251, 389, 356, 127, 162, 21, 54, 103, 67, 109])
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
const RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]

let faceLandmarkerPromise: Promise<FaceLandmarker> | null = null
const landmarkCache = new Map<string, Point[][]>()
interface PreparedRetouch {
  width: number
  height: number
  source: Uint8ClampedArray
  softened: Uint8ClampedArray
  mask: Uint8Array
}
const preparedRetouchCache = new Map<string, PreparedRetouch>()

function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!faceLandmarkerPromise) {
    faceLandmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks(
        `${import.meta.env.BASE_URL}mediapipe/wasm`,
      )
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${import.meta.env.BASE_URL}models/face_landmarker.task`,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        numFaces: 6,
      })
    })().catch((error: unknown) => {
      faceLandmarkerPromise = null
      throw new Error(
        `Không tải được mô hình nhận diện khuôn mặt trên thiết bị: ${error instanceof Error ? error.message : String(error)}`,
      )
    })
  }
  return faceLandmarkerPromise
}

export function preloadSkinRetouch(): Promise<void> {
  return getFaceLandmarker().then(() => undefined)
}

export function preloadSkinRetouchForImage(imageUrl: string, image: HTMLImageElement): Promise<void> {
  return getLandmarks(imageUrl, image).then(() => undefined)
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  landmarks: Point[],
  indexes: number[],
  mapPoint: (point: Point) => Point,
) {
  const first = landmarks[indexes[0]]
  if (!first) return

  const start = mapPoint(first)
  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  for (let index = 1; index < indexes.length; index++) {
    const landmark = landmarks[indexes[index]]
    if (!landmark) return
    const point = mapPoint(landmark)
    ctx.lineTo(point.x, point.y)
  }
  ctx.closePath()
  ctx.fill()
}

function drawFaceMask(
  ctx: CanvasRenderingContext2D,
  landmarks: Point[],
  mapPoint: (point: Point) => Point,
) {
  const eyebrowLine = landmarks[9]?.y
  const maskLandmarks = eyebrowLine === undefined
    ? landmarks
    : landmarks.map((point, index) => {
      if (!UPPER_FACE_CONTOUR.has(index) || point.y >= eyebrowLine) return point
      return { ...point, y: Math.max(0, point.y - (eyebrowLine - point.y) * 0.35) }
    })

  ctx.fillStyle = '#fff'
  drawPolygon(ctx, maskLandmarks, FACE_OVAL, mapPoint)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  drawPolygon(ctx, maskLandmarks, LEFT_EYE, mapPoint)
  drawPolygon(ctx, maskLandmarks, RIGHT_EYE, mapPoint)
  drawPolygon(ctx, maskLandmarks, LIPS, mapPoint)
  ctx.globalCompositeOperation = 'source-over'
}

function mapLandmarkToSlot(
  point: Point,
  imageWidth: number,
  imageHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): Point {
  const imageRatio = imageWidth / imageHeight
  const slotRatio = canvasWidth / canvasHeight
  let cropX = 0
  let cropY = 0
  let cropWidth = imageWidth
  let cropHeight = imageHeight

  if (imageRatio > slotRatio) {
    cropWidth = imageHeight * slotRatio
    cropX = (imageWidth - cropWidth) / 2
  } else {
    cropHeight = imageWidth / slotRatio
    cropY = (imageHeight - cropHeight) / 2
  }

  return {
    x: ((point.x * imageWidth - cropX) / cropWidth) * canvasWidth,
    y: ((point.y * imageHeight - cropY) / cropHeight) * canvasHeight,
  }
}

async function getLandmarks(imageUrl: string, image: HTMLImageElement): Promise<Point[][]> {
  const cached = landmarkCache.get(imageUrl)
  if (cached) return cached

  const landmarker = await getFaceLandmarker()
  const detectedFaces = landmarker.detect(image).faceLandmarks
  const faces = detectedFaces.map((face) => face.map(({ x, y }) => ({ x, y })))

  if (landmarkCache.size >= 24) {
    const oldestKey = landmarkCache.keys().next().value
    if (oldestKey) landmarkCache.delete(oldestKey)
  }
  landmarkCache.set(imageUrl, faces)
  return faces
}

export async function retouchSkin(
  canvas: HTMLCanvasElement,
  originalImage: HTMLImageElement,
  imageUrl: string,
  strength: number,
  filterId = 'normal',
): Promise<number> {
  if (strength <= 0) return 0

  const faces = await getLandmarks(imageUrl, originalImage)
  if (faces.length === 0) return 0

  const width = canvas.width
  const height = canvas.height
  const imageContext = canvas.getContext('2d', { willReadFrequently: true })
  if (!imageContext) {
    throw new Error('Không thể khởi tạo canvas để làm đẹp da')
  }

  const cacheKey = `${imageUrl}:${width}x${height}:${filterId}:full-face-v2`
  let prepared = preparedRetouchCache.get(cacheKey)
  if (!prepared) {
    const imageWidth = originalImage.naturalWidth || originalImage.width
    const imageHeight = originalImage.naturalHeight || originalImage.height
    const mapPoint = (point: Point) => mapLandmarkToSlot(point, imageWidth, imageHeight, width, height)
    const maskCanvas = document.createElement('canvas')
    maskCanvas.width = width
    maskCanvas.height = height
    const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true })
    const blurredCanvas = document.createElement('canvas')
    blurredCanvas.width = width
    blurredCanvas.height = height
    const blurredContext = blurredCanvas.getContext('2d', { willReadFrequently: true })
    if (!maskContext || !blurredContext) {
      throw new Error('Không thể khởi tạo canvas làm mịn da')
    }

    faces.forEach((face) => drawFaceMask(maskContext, face, mapPoint))
    const rgbaMask = maskContext.getImageData(0, 0, width, height).data
    const mask = new Uint8Array(width * height)
    for (let pixel = 0; pixel < mask.length; pixel++) {
      mask[pixel] = rgbaMask[pixel * 4 + 3]
    }

    const source = imageContext.getImageData(0, 0, width, height).data
    blurredContext.filter = 'blur(3px)'
    blurredContext.drawImage(canvas, 0, 0)
    blurredContext.filter = 'none'
    const softened = blurredContext.getImageData(0, 0, width, height).data
    prepared = { width, height, source: new Uint8ClampedArray(source), softened: new Uint8ClampedArray(softened), mask }

    if (preparedRetouchCache.size >= 8) {
      const oldestKey = preparedRetouchCache.keys().next().value
      if (oldestKey) preparedRetouchCache.delete(oldestKey)
    }
    preparedRetouchCache.set(cacheKey, prepared)
  } else {
    preparedRetouchCache.delete(cacheKey)
    preparedRetouchCache.set(cacheKey, prepared)
  }

  const output = imageContext.createImageData(width, height)
  const pixels = output.data
  pixels.set(prepared.source)
  const intensity = Math.min(100, strength) / 100

  for (let offset = 0; offset < pixels.length; offset += 4) {
    const maskAmount = (prepared.mask[offset / 4] / 255) * intensity
    if (maskAmount <= 0) continue

    const red = pixels[offset]
    const green = pixels[offset + 1]
    const blue = pixels[offset + 2]
    const cb = 128 - 0.168736 * red - 0.331264 * green + 0.5 * blue
    const cr = 128 + 0.5 * red - 0.418688 * green - 0.081312 * blue
    const luminance = 0.299 * red + 0.587 * green + 0.114 * blue
    const faceCoverage = prepared.mask[offset / 4] / 255
    const lift = (255 - luminance) * 0.18 * intensity * faceCoverage
    const isSkinTone = cb >= 45 && cb <= 170 && cr >= 100 && cr <= 205
      && luminance > 20 && luminance < 250 && red >= green * 0.82
    if (!isSkinTone) {
      pixels[offset] = Math.min(255, red + lift)
      pixels[offset + 1] = Math.min(255, green + lift)
      pixels[offset + 2] = Math.min(255, blue + lift)
      continue
    }

    const softRed = prepared.softened[offset]
    const softGreen = prepared.softened[offset + 1]
    const softBlue = prepared.softened[offset + 2]
    const luminanceDifference = 0.299 * softRed + 0.587 * softGreen + 0.114 * softBlue - luminance
    const rednessDifference = (red - green) - (softRed - softGreen)
    const spotContrast = Math.max(Math.abs(luminanceDifference), rednessDifference * 0.8)
    const blemishBlend = Math.min(0.92, Math.max(0, (spotContrast - 5) / 24))
    const blend = maskAmount * (0.32 + blemishBlend * 0.6)
    pixels[offset] = Math.min(255, red * (1 - blend) + softRed * blend + lift)
    pixels[offset + 1] = Math.min(255, green * (1 - blend) + softGreen * blend + lift)
    pixels[offset + 2] = Math.min(255, blue * (1 - blend) + softBlue * blend + lift)
  }

  imageContext.putImageData(output, 0, 0)
  return faces.length
}
