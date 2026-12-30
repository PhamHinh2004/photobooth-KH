import { useEffect, useRef, useState } from "react"
import type { PointerEvent as ReactPointerEvent } from "react"
import { useTranslation } from "react-i18next"
import { Spin } from "antd"
import i18n from "@/shared/i18n"
import type { Frame, LayoutSlot, FilterPreset, PhotoSticker } from "@/shared/types/capture.types"
import baseFramesData from "@/shared/data/base_frames.json"
import { findBaseFrameConfig } from "@/shared/types/frame-aspect-ratio"
import { loadCorsImage } from "@/shared/utils/imageUrl"
import { preloadSkinRetouchForImage, retouchSkin } from "./step5/skinRetouch"

const EMPTY_BACKGROUND_REMOVALS: (string | null)[] = []
const EMPTY_SLOT_BACKGROUNDS: string[] = []
const EMPTY_BACKGROUND_IMAGES: (string | null)[] = []

interface PhotoComposerProps {
  photos: string[]
  frame: Frame
  precomposed?: boolean
  backgroundRemovedPhotos?: (string | null)[]
  slotBackgrounds?: string[]
  slotBackgroundImages?: (string | null)[]
  filterPreset?: FilterPreset | null
  skinRetouchStrength?: number
  onSkinRetouchResult?: (faceCount: number) => void
  bgColor?: string
  stickers?: PhotoSticker[]
  selectedStickerId?: string | null
  onSelectSticker?: (id: string | null) => void
  onStickerMove?: (id: string, x: number, y: number) => void
  onStickerResize?: (id: string, newSize: number) => void
  onStickerRotate?: (id: string, newRotation: number) => void
  onStickerDuplicate?: (id: string) => void
  onStickerDelete?: (id: string) => void
  onStickerContextMenu?: (id: string, x: number, y: number) => void
  onComplete: (processedCanvas: HTMLCanvasElement, originalCanvas: HTMLCanvasElement) => void
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  slot: LayoutSlot,
) {
  const { x, y, width: w, height: h } = slot
  const imgW = img.naturalWidth || img.width
  const imgH = img.naturalHeight || img.height

  if (imgW === 0 || imgH === 0) {
    console.warn("[Composer] img size=0, skip")
    return
  }

  const imgRatio = imgW / imgH
  const slotRatio = w / h
  let sx = 0, sy = 0, sw = imgW, sh = imgH

  if (imgRatio > slotRatio) {
    sw = imgH * slotRatio
    sx = (imgW - sw) / 2
  } else {
    sh = imgW / slotRatio
    sy = (imgH - sh) / 2
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function applyFilterToCanvas(
  canvas: HTMLCanvasElement,
  filterId: string | undefined,
) {
  if (!filterId || filterId === 'normal') return

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = imageData.data
  const preset = filterId

  for (let i = 0; i < pixels.length; i += 4) {
    let r = pixels[i]
    let g = pixels[i + 1]
    let b = pixels[i + 2]

    if (preset === 'bw') {
      const gray = r * 0.299 + g * 0.587 + b * 0.114
      r = g = b = gray
    } else if (preset === 'sepia' || preset === 'vintage' || preset === 'warm' ||
      preset === 'rose' || preset === 'peach' || preset === 'film-fade') {
      const sepiaStrength = preset === 'warm' ? 0.3 : preset === 'sepia' ? 0.8 :
        preset === 'rose' || preset === 'peach' ? 0.22 : preset === 'film-fade' ? 0.18 : 0.3
      const tr = r * (1 - sepiaStrength) + (r * 0.393 + g * 0.769 + b * 0.189) * sepiaStrength
      const tg = g * (1 - sepiaStrength) + (r * 0.349 + g * 0.686 + b * 0.168) * sepiaStrength
      const tb = b * (1 - sepiaStrength) + (r * 0.272 + g * 0.534 + b * 0.131) * sepiaStrength
      r = tr
      g = tg
      b = tb
    }

    if (['bright', 'pastel', 'peach', 'mint', 'candy', 'rose', 'vivid', 'lavender', 'warm', 'cool', 'cinematic', 'blue-hour'].includes(preset)) {
      const brightness = preset === 'bright' ? 1.1 :
        preset === 'pastel' || preset === 'mint' || preset === 'peach' ? 1.05 :
        preset === 'candy' || preset === 'rose' ? 1.08 :
        preset === 'cinematic' ? 0.9 :
        preset === 'film-fade' ? 1.08 : 1
      r *= brightness
      g *= brightness
      b *= brightness
    }

    if (['bright', 'warm', 'cool', 'vintage', 'pastel', 'vivid', 'rose', 'lavender', 'peach', 'mint', 'film-fade', 'candy', 'cinematic', 'blue-hour'].includes(preset)) {
      const saturation = preset === 'bright' ? 1.2 :
        preset === 'warm' || preset === 'cool' ? 1.2 :
        preset === 'vintage' || preset === 'candy' ? 1.2 :
        preset === 'pastel' || preset === 'lavender' || preset === 'mint' || preset === 'film-fade' ? 0.82 :
        preset === 'vivid' ? 1.5 :
        preset === 'cinematic' ? 0.9 :
        preset === 'rose' ? 1.35 :
        preset === 'peach' ? 1.3 :
        preset === 'blue-hour' ? 1.18 : 1
      const gray = r * 0.299 + g * 0.587 + b * 0.114
      r = gray + (r - gray) * saturation
      g = gray + (g - gray) * saturation
      b = gray + (b - gray) * saturation
    }

    if (['bw', 'vintage', 'cinematic', 'pastel', 'film-fade', 'blue-hour', 'candy'].includes(preset)) {
      const contrast = preset === 'cinematic' ? 1.3 :
        preset === 'bw' || preset === 'vintage' ? 1.1 :
        preset === 'pastel' || preset === 'film-fade' ? 0.9 :
        preset === 'blue-hour' ? 1.08 :
        preset === 'candy' ? 1.04 : 1.2
      r = (r - 127.5) * contrast + 127.5
      g = (g - 127.5) * contrast + 127.5
      b = (b - 127.5) * contrast + 127.5
    }

    pixels[i] = Math.max(0, Math.min(255, r))
    pixels[i + 1] = Math.max(0, Math.min(255, g))
    pixels[i + 2] = Math.max(0, Math.min(255, b))
  }

  ctx.putImageData(imageData, 0, 0)
}

function drawFilteredImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  slot: LayoutSlot,
  filterId: string | undefined,
) {
  if (!filterId || filterId === 'normal') {
    drawImageCover(ctx, img, slot)
    return
  }

  const filteredCanvas = document.createElement('canvas')
  filteredCanvas.width = Math.max(1, Math.round(slot.width))
  filteredCanvas.height = Math.max(1, Math.round(slot.height))
  const filteredCtx = filteredCanvas.getContext('2d')
  if (!filteredCtx) {
    drawImageCover(ctx, img, slot)
    return
  }

  drawImageCover(filteredCtx, img, {
    x: 0,
    y: 0,
    width: filteredCanvas.width,
    height: filteredCanvas.height,
  })
  applyFilterToCanvas(filteredCanvas, filterId)
  ctx.drawImage(filteredCanvas, slot.x, slot.y, slot.width, slot.height)
}

async function drawProcessedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  originalImage: HTMLImageElement,
  imageUrl: string,
  slot: LayoutSlot,
  filterId: string | undefined,
  skinRetouchStrength: number,
): Promise<number> {
  const photoCanvas = document.createElement("canvas")
  photoCanvas.width = Math.max(1, Math.round(slot.width))
  photoCanvas.height = Math.max(1, Math.round(slot.height))
  const photoContext = photoCanvas.getContext("2d")
  if (!photoContext) {
    throw new Error("Không thể khởi tạo canvas để chỉnh sửa ảnh")
  }

  drawImageCover(photoContext, img, {
    x: 0,
    y: 0,
    width: photoCanvas.width,
    height: photoCanvas.height,
  })
  applyFilterToCanvas(photoCanvas, filterId)
  const faceCount = await retouchSkin(
    photoCanvas,
    originalImage,
    imageUrl,
    skinRetouchStrength,
    filterId,
  )
  ctx.drawImage(photoCanvas, slot.x, slot.y, slot.width, slot.height)
  return faceCount
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return loadCorsImage(url, { timeoutMs: 15000 })
}

export default function PhotoComposer({
  photos,
  frame,
  precomposed = false,
  backgroundRemovedPhotos = EMPTY_BACKGROUND_REMOVALS,
  slotBackgrounds = EMPTY_SLOT_BACKGROUNDS,
  slotBackgroundImages = EMPTY_BACKGROUND_IMAGES,
  filterPreset,
  skinRetouchStrength = 0,
  onSkinRetouchResult,
  bgColor = '#ffffff',
  stickers = [],
  selectedStickerId,
  onSelectSticker,
  onStickerMove,
  onStickerResize,
  onStickerRotate,
  onStickerDuplicate,
  onStickerDelete,
  onStickerContextMenu,
  onComplete,
}: PhotoComposerProps) {
  const { t } = useTranslation()
  const previewRef = useRef<HTMLDivElement>(null)
  const imageCacheRef = useRef(new Map<string, Promise<HTMLImageElement>>())
  const [composing, setComposing] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [debugInfo, setDebugInfo] = useState<string>("")

  useEffect(() => {
    let active = true

    async function compose() {
      setComposing(!previewRef.current?.firstChild)
      setError(null)
      const loadImage = (url: string) => {
        const cached = imageCacheRef.current.get(url)
        if (cached) return cached

        const request = loadImageFromUrl(url).catch((error: unknown) => {
          imageCacheRef.current.delete(url)
          throw error
        })
        imageCacheRef.current.set(url, request)
        if (imageCacheRef.current.size > 32) {
          const oldestKey = imageCacheRef.current.keys().next().value
          if (oldestKey) imageCacheRef.current.delete(oldestKey)
        }
        return request
      }

      try {
        // Fallback to base_frames.json if layout from DB is incomplete or for testing "1x4"
        const baseFramesList = Array.isArray(baseFramesData) ? baseFramesData : [baseFramesData]
        const baseFrame =
          findBaseFrameConfig(baseFramesList, frame.aspect_ratio) ||
          baseFramesList.find((b) => b.id === '1x4')
        const layoutToUse = (frame.layout_config && frame.layout_config.slots?.length > 0)
          ? frame.layout_config
          : (baseFrame ? baseFrame.layout_config : null)

        if (!layoutToUse) {
          throw new Error(i18n.t("captureExtra.composer.invalidLayout", { name: frame.name }))
        }

        const { canvas_width, canvas_height, slots } = layoutToUse

        console.log("[Composer] layout:", { canvas_width, canvas_height, slots_count: slots?.length })
        console.log("[Composer] photos:", photos.length)

        if (!slots || slots.length === 0) {
          throw new Error(i18n.t("captureExtra.composer.noSlots", { name: frame.name }))
        }

        await Promise.all(stickers
          .filter((sticker) => sticker.type === 'text' && sticker.fontFamily)
          .map((sticker) => document.fonts.load(
            `${sticker.fontWeight ?? 700} 32px "${sticker.fontFamily}"`,
            sticker.label,
          )))

        setDebugInfo(i18n.t("captureExtra.composer.debugSummary", {
          photos: photos.length,
          slots: slots.length,
          width: canvas_width,
          height: canvas_height,
        }))

        const originalPhotos = await Promise.all(photos.map(loadImage))
        if (onSkinRetouchResult) {
          void Promise.all(originalPhotos.map((image, index) =>
            preloadSkinRetouchForImage(photos[index], image)
          )).catch((error: unknown) => {
            console.error("[Composer] Không thể chuẩn bị nhận diện khuôn mặt:", error)
          })
        }
        const readyPhotos = await Promise.all(photos.map((_, index) => {
          const cutout = backgroundRemovedPhotos[index]
          return cutout ? loadImage(cutout) : Promise.resolve(originalPhotos[index])
        }))
        const readyBackgroundImages = await Promise.all(slotBackgroundImages.map((backgroundImage) =>
          backgroundImage ? loadImage(backgroundImage) : Promise.resolve(null)
        ))

        const originalCanvas = document.createElement("canvas")
        originalCanvas.width = canvas_width
        originalCanvas.height = canvas_height
        const originalCtx = originalCanvas.getContext("2d")!

        slots.forEach((slot: LayoutSlot, i: number) => {
          const img = originalPhotos[precomposed ? 0 : i]
          if (!img || (precomposed && i > 0)) return
          if (precomposed) {
            const precomposedCanvas = document.createElement("canvas")
            precomposedCanvas.width = canvas_width
            precomposedCanvas.height = canvas_height
            const precomposedCtx = precomposedCanvas.getContext("2d")
            if (precomposedCtx) {
              precomposedCtx.drawImage(img, 0, 0, canvas_width, canvas_height)
              applyFilterToCanvas(precomposedCanvas, filterPreset?.id)
              originalCtx.drawImage(precomposedCanvas, 0, 0)
            }
          } else {
            drawFilteredImage(originalCtx, img, slot, filterPreset?.id)
          }
        })

        // processedCanvas: FRAME + PHOTOS
        const processedCanvas = document.createElement("canvas")
        processedCanvas.width = canvas_width
        processedCanvas.height = canvas_height
        const processedCtx = processedCanvas.getContext("2d")!

        // 1. Draw solid background
        processedCtx.fillStyle = bgColor
        processedCtx.fillRect(0, 0, canvas_width, canvas_height)

        // 2. Draw photos into slots
        let retouchedFaceCount = 0
        for (const [i, slot] of slots.entries()) {
          const img = readyPhotos[precomposed ? 0 : i]
          if (!img || (precomposed && i > 0)) continue
          processedCtx.save()

          if (!precomposed && backgroundRemovedPhotos[i]) {
            const backgroundImage = readyBackgroundImages[i]
            if (backgroundImage) {
              drawImageCover(processedCtx, backgroundImage, slot)
            } else {
              processedCtx.fillStyle = slotBackgrounds[i] ?? bgColor
              processedCtx.fillRect(slot.x, slot.y, slot.width, slot.height)
            }
          }

          if (!precomposed && skinRetouchStrength > 0) {
            retouchedFaceCount += await drawProcessedImage(
              processedCtx,
              img,
              originalPhotos[i],
              photos[i],
              slot,
              filterPreset?.id,
              skinRetouchStrength,
            )
          } else if (precomposed) {
            const precomposedCanvas = document.createElement("canvas")
            precomposedCanvas.width = canvas_width
            precomposedCanvas.height = canvas_height
            const precomposedCtx = precomposedCanvas.getContext("2d")
            if (precomposedCtx) {
              precomposedCtx.drawImage(img, 0, 0, canvas_width, canvas_height)
              applyFilterToCanvas(precomposedCanvas, filterPreset?.id)
              processedCtx.drawImage(precomposedCanvas, 0, 0)
            }
          } else {
            drawFilteredImage(processedCtx, img, slot, filterPreset?.id)
          }
          processedCtx.restore()
        }

        // 3. Draw Overlay Selected Frame (Đè frame PNG đục lỗ lên trên cùng)
        if (frame.image_url) {
          try {
            console.log("[Composer] Bắt đầu tải frame overlay từ URL:", frame.image_url)
            const frameOverlayImg = await loadImage(frame.image_url)
            console.log("[Composer] Đã tải frame overlay thành công, kích thước:", frameOverlayImg.width, "x", frameOverlayImg.height)
            processedCtx.drawImage(frameOverlayImg, 0, 0, canvas_width, canvas_height)
            console.log("[Composer] Đã vẽ frame overlay lên canvas.")
          } catch (err) {
            console.error("[Composer] Lỗi tải ảnh frame overlay, sử dụng ảnh gốc:", err)
            throw new Error(i18n.t("captureExtra.composer.overlayLoadError", {
              error: err instanceof Error ? err.message : String(err),
              url: frame.image_url,
            }))
          }
        } else {
          console.warn("[Composer] frame.image_url bị trống, không có ảnh khung nào được tải!")
          throw new Error(i18n.t("captureExtra.composer.missingImageUrl"))
        }

        const previewCanvas = document.createElement("canvas")
        previewCanvas.width = canvas_width
        previewCanvas.height = canvas_height
        previewCanvas.getContext("2d")!.drawImage(processedCanvas, 0, 0)

        for (const sticker of stickers) {
          processedCtx.save()
          const x = sticker.x * canvas_width
          const y = sticker.y * canvas_height
          const size = sticker.size * canvas_width
          const stickerHeight = sticker.type === 'text' ? size / 3 : size
          processedCtx.translate(x, y)
          processedCtx.rotate((sticker.rotation * Math.PI) / 180)
          processedCtx.font = `${size}px sans-serif`
          processedCtx.textAlign = 'center'
          processedCtx.textBaseline = 'middle'

          if (sticker.type === 'text') {
            const fontFamily = (sticker.fontFamily ?? 'sans-serif').replace(/["\\]/g, '')
            let fontSize = stickerHeight * 0.68
            processedCtx.font = `${sticker.fontWeight ?? 700} ${fontSize}px "${fontFamily}", sans-serif`
            const measuredWidth = processedCtx.measureText(sticker.label).width
            if (measuredWidth > size * 0.94) {
              fontSize *= (size * 0.94) / measuredWidth
              processedCtx.font = `${sticker.fontWeight ?? 700} ${fontSize}px "${fontFamily}", sans-serif`
            }
            processedCtx.lineJoin = 'round'
            processedCtx.lineWidth = Math.max(1, fontSize * 0.035)
            processedCtx.strokeStyle = '#ffffff'
            processedCtx.fillStyle = sticker.textColor ?? '#d946ef'
            processedCtx.shadowColor = 'rgba(15, 23, 42, 0.3)'
            processedCtx.shadowBlur = Math.max(1, fontSize * 0.06)
            processedCtx.shadowOffsetY = Math.max(1, fontSize * 0.025)
            processedCtx.strokeText(sticker.label, 0, 0)
            processedCtx.fillText(sticker.label, 0, 0)
          } else if (sticker.src.startsWith('emoji:')) {
            processedCtx.shadowColor = sticker.outlineColor
            processedCtx.shadowBlur = Math.max(2, size * 0.08)
            processedCtx.fillText(sticker.src.slice(6), 0, 0)
          } else if (sticker.src.startsWith('data:')) {
            // Custom icon (already processed with outline in canvas)
            try {
              const stickerImage = new Image()
              stickerImage.src = sticker.src
              await new Promise<void>((resolve) => { stickerImage.onload = () => resolve(); stickerImage.onerror = () => resolve() })
              processedCtx.shadowBlur = 0
              processedCtx.drawImage(stickerImage, -size / 2, -stickerHeight / 2, size, stickerHeight)
            } catch (stickerError) {
              console.warn('[Composer] Không tải được sticker:', stickerError)
            }
          } else {
            const outlineW = sticker.outlineWidth ?? 0
            processedCtx.shadowColor = sticker.outlineColor
            processedCtx.shadowBlur = outlineW > 0
              ? Math.max(2, outlineW * 2)
              : Math.max(2, size * 0.08)
            try {
              const stickerImage = await loadImage(sticker.src)
              processedCtx.drawImage(stickerImage, -size / 2, -stickerHeight / 2, size, stickerHeight)
            } catch (stickerError) {
              console.warn('[Composer] Không tải được sticker:', stickerError)
            }
          }
          processedCtx.restore()
        }

        if (!active) return

        if (previewRef.current) {
          previewRef.current.innerHTML = ""
          previewCanvas.style.width = "100%"
          previewCanvas.style.borderRadius = "16px"
          previewRef.current.appendChild(previewCanvas)
        }

        setComposing(false)
        onSkinRetouchResult?.(retouchedFaceCount)
        onComplete(processedCanvas, originalCanvas)
      } catch (err) {
        if (!active) return
        const msg = err instanceof Error ? err.message : i18n.t("captureExtra.composer.composeFailed")
        console.error("[Composer] Error:", err)
        setError(msg)
        setComposing(false)
      }
    }

    compose()
    return () => {
      active = false
    }
  }, [
    backgroundRemovedPhotos,
    bgColor,
    filterPreset,
    frame,
    onSkinRetouchResult,
    photos,
    skinRetouchStrength,
    slotBackgroundImages,
    slotBackgrounds,
    stickers,
  ])

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-400 mb-2 font-medium">⚠️ {error}</p>
        <p className="text-white/40 text-sm">{t("captureExtra.composer.retryFromStart")}</p>
      </div>
    )
  }

  return (
    <div className="w-full max-w-sm mx-auto [container-type:inline-size]">
      {composing && (
        <div
          className="flex flex-col items-center justify-center py-16 gap-4"
          style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
        >
          <Spin size="large" />
          <p className="text-pink-300 animate-pulse text-sm">{t("captureExtra.composer.rendering")}</p>
          {debugInfo && <p className="text-white/30 text-xs font-mono">{debugInfo}</p>}
        </div>
      )}
      <div
        className={composing ? "opacity-0 h-0 overflow-hidden" : "opacity-100 transition-opacity duration-500 relative select-none"}
        onPointerDown={(e) => {
          // Clicking empty canvas area deselects
          if (e.target === e.currentTarget || (e.target as HTMLElement).tagName === 'CANVAS') {
            onSelectSticker?.(null)
          }
        }}
      >
        <div ref={previewRef} />
        {!composing && stickers.map((sticker) => {
          const isSelected = selectedStickerId === sticker.id

          return (
            <div
              key={sticker.id}
              role="button"
              tabIndex={0}
              aria-label={t("captureExtra.composer.stickerAria", { label: sticker.label })}
              className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-xl p-1 touch-none transition-shadow ${
                isSelected
                  ? 'ring-2 ring-fuchsia-500 ring-offset-2 ring-offset-slate-900 bg-white/20 shadow-xl'
                  : 'border-2 border-dashed border-white/50 hover:border-fuchsia-400 bg-white/10 hover:bg-white/20'
              }`}
              style={{
                left: `${sticker.x * 100}%`,
                top: `${sticker.y * 100}%`,
                width: `${sticker.size * 100}%`,
                aspectRatio: sticker.type === 'text' ? '3 / 1' : '1',
                transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg)`,
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                // Don't drag if clicking buttons or handle inside
                if ((event.target as HTMLElement).closest('.sticker-control')) return

                onSelectSticker?.(sticker.id)
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                const rect = event.currentTarget.parentElement?.getBoundingClientRect()
                if (!rect || !onStickerMove) return
                onStickerMove(
                  sticker.id,
                  Math.max(0.05, Math.min(0.95, (event.clientX - rect.left) / rect.width)),
                  Math.max(0.05, Math.min(0.95, (event.clientY - rect.top) / rect.height))
                )
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId)
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onSelectSticker?.(sticker.id)
                if (onStickerContextMenu) {
                  onStickerContextMenu(sticker.id, event.clientX, event.clientY)
                }
              }}
            >
              {/* Sticker Graphic */}
              <div className="w-full h-full flex items-center justify-center pointer-events-none">
                {sticker.type === 'text' ? (
                  <span
                    className="solo-capture-font-preview block w-full overflow-hidden text-center leading-none"
                    style={{
                      fontFamily: `"${sticker.fontFamily ?? 'sans-serif'}", sans-serif`,
                      fontSize: `${Math.max(1.5, Math.min(sticker.size * 28, (sticker.size * 155) / Math.max(1, sticker.label.length)))}cqw`,
                      fontWeight: sticker.fontWeight ?? 700,
                      color: sticker.textColor ?? '#d946ef',
                      WebkitTextStroke: '0.1cqw #ffffff',
                      paintOrder: 'stroke',
                      textShadow: '0 0.12cqw 0.3cqw rgba(15, 23, 42, 0.35)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {sticker.label}
                  </span>
                ) : sticker.src.startsWith('emoji:') ? (
                  <span className="text-3xl leading-none">{sticker.src.slice(6)}</span>
                ) : (
                  <img src={sticker.src} alt="" className="h-full w-full object-contain" />
                )}
              </div>

              {/* Controls when selected */}
              {isSelected && (
                <>
                  {/* Circular Rotation Stem & Knob at Top */}
                  <div
                    className="sticker-control absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center z-30"
                    onPointerDown={(event) => {
                      event.stopPropagation()
                      const stickerElem = event.currentTarget.parentElement
                      if (!stickerElem) return

                      const rect = stickerElem.getBoundingClientRect()
                      const cx = rect.left + rect.width / 2
                      const cy = rect.top + rect.height / 2

                      const onMove = (moveEvt: PointerEvent) => {
                        const rad = Math.atan2(moveEvt.clientY - cy, moveEvt.clientX - cx)
                        let deg = Math.round(rad * (180 / Math.PI) + 90)
                        deg = ((deg % 360) + 360) % 360
                        onStickerRotate?.(sticker.id, deg)
                      }

                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove)
                        window.removeEventListener('pointerup', onUp)
                      }

                      window.addEventListener('pointermove', onMove)
                      window.addEventListener('pointerup', onUp)
                    }}
                  >
                    <div
                      title={t("captureExtra.composer.rotateDragTitle")}
                      className="w-5 h-5 rounded-full bg-white border-2 border-fuchsia-500 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 hover:bg-fuchsia-50 transition-transform text-[10px]"
                    >
                      🔄
                    </div>
                    <div className="w-0.5 h-2 bg-fuchsia-500" />
                  </div>

                  {/* Floating Action Toolbar above rotation handle */}
                  <div
                    className="sticker-control absolute -top-16 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900/95 text-white px-2.5 py-1 rounded-xl shadow-2xl border border-slate-700 whitespace-nowrap z-40"
                    style={{ transform: `translateX(-50%) rotate(-${sticker.rotation}deg)` }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      title={t("captureExtra.composer.rotate180Title")}
                      className="px-1.5 py-0.5 rounded hover:bg-fuchsia-600 text-xs font-bold transition-colors"
                      onClick={() => onStickerRotate?.(sticker.id, (sticker.rotation + 180) % 360)}
                    >
                      🔄 180°
                    </button>
                    <span className="text-slate-600">|</span>
                    <button
                      type="button"
                      title={t("captureExtra.composer.zoomOutTitle")}
                      className="w-5 h-5 flex items-center justify-center rounded hover:bg-fuchsia-600 text-xs font-bold transition-colors"
                      onClick={() => onStickerResize?.(sticker.id, Math.max(0.06, sticker.size - 0.03))}
                    >
                      ➖
                    </button>
                    <button
                      type="button"
                      title={t("captureExtra.composer.zoomInTitle")}
                      className="w-5 h-5 flex items-center justify-center rounded hover:bg-fuchsia-600 text-xs font-bold transition-colors"
                      onClick={() => onStickerResize?.(sticker.id, Math.min(0.45, sticker.size + 0.03))}
                    >
                      ➕
                    </button>
                    <span className="text-slate-600">|</span>
                    <button
                      type="button"
                      title={t("captureExtra.composer.duplicateTitle")}
                      className="px-1.5 py-0.5 rounded hover:bg-blue-600 text-xs font-bold transition-colors"
                      onClick={() => onStickerDuplicate?.(sticker.id)}
                    >
                      📋
                    </button>
                    <button
                      type="button"
                      title={t("captureExtra.composer.deleteTitle")}
                      className="px-1.5 py-0.5 rounded hover:bg-red-600 text-xs font-bold transition-colors"
                      onClick={() => onStickerDelete?.(sticker.id)}
                    >
                      🗑️
                    </button>
                  </div>

                  {/* Corner Resize Handle */}
                  <div
                    className="sticker-control absolute -bottom-2 -right-2 w-5 h-5 bg-fuchsia-500 hover:bg-fuchsia-400 rounded-full border-2 border-white shadow-lg cursor-nwse-resize flex items-center justify-center z-20"
                    onPointerDown={(event) => {
                      event.stopPropagation()
                      const startX = event.clientX
                      const initialSize = sticker.size
                      const container = event.currentTarget.closest('.relative')?.getBoundingClientRect()
                      const containerW = container ? container.width : 300

                      const onMove = (moveEvt: PointerEvent) => {
                        const deltaX = (moveEvt.clientX - startX) / containerW * 1.5
                        const newSize = Math.max(0.06, Math.min(0.45, initialSize + deltaX))
                        onStickerResize?.(sticker.id, newSize)
                      }

                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove)
                        window.removeEventListener('pointerup', onUp)
                      }

                      window.addEventListener('pointermove', onMove)
                      window.addEventListener('pointerup', onUp)
                    }}
                  >
                    <div className="w-1.5 h-1.5 bg-white rounded-full" />
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
