import { useState, useRef, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, RotateCcw } from 'lucide-react'
import type { Frame } from '@/shared/types/capture.types'
import baseFramesData from '@/shared/data/base_frames.json'
import { findBaseFrameConfig } from '@/shared/types/frame-aspect-ratio'
import './ReviewScreen.css'

interface ReviewScreenProps {
  photos: string[]
  frame: Frame
  onPhotosChange?: (updatedPhotos: string[]) => void
  onRetake: () => void
  onNext: () => void
}

function getPhotoGridLayout(frame: Frame, photoCount: number) {
  const dimensions = /^(\d+)x(\d+)$/i.exec(frame.aspect_ratio?.trim() ?? '')
  if (dimensions) {
    const columns = Math.max(1, Number(dimensions[1]))
    const rows = Math.max(1, Number(dimensions[2]))
    return {
      columns,
      rows: Math.max(rows, Math.ceil(photoCount / columns), 1),
      positions: Array.from({ length: photoCount }, (_, index) => ({
        row: Math.floor(index / columns) + 1,
        column: (index % columns) + 1,
      })),
    }
  }

  const baseFrames = Array.isArray(baseFramesData) ? baseFramesData : [baseFramesData]
  const baseFrame = findBaseFrameConfig(baseFrames, frame.aspect_ratio)
  const slots = frame.layout_config?.slots?.length
    ? frame.layout_config.slots
    : baseFrame?.layout_config.slots ?? []
  const rows: Array<{ y: number; slots: Array<{ index: number; x: number }> }> = []

  slots.slice(0, photoCount).forEach((slot, index) => {
    let row = rows.find((candidate) => Math.abs(candidate.y - slot.y) <= 1)
    if (!row) {
      row = { y: slot.y, slots: [] }
      rows.push(row)
    }
    row.slots.push({ index, x: slot.x })
  })

  rows.sort((a, b) => a.y - b.y)

  const columns = rows.length
    ? Math.max(...rows.map((row) => row.slots.length))
    : Math.max(1, Number(frame.aspect_ratio.split('x')[0]) || 1)
  const positionedSlotCount = Math.min(slots.length, photoCount)
  const positions = Array.from({ length: photoCount }, () => ({ row: 1, column: 1 }))

  rows.forEach((row, rowIndex) => {
    row.slots
      .sort((a, b) => a.x - b.x)
      .forEach((slot, columnIndex) => {
        positions[slot.index] = {
          row: rowIndex + 1,
          column: Math.ceil((columns - row.slots.length) / 2) + columnIndex + 1,
        }
      })
  })

  for (let index = positionedSlotCount; index < photoCount; index += 1) {
    const extraIndex = index - positionedSlotCount
    positions[index] = {
      row: rows.length + Math.floor(extraIndex / columns) + 1,
      column: (extraIndex % columns) + 1,
    }
  }

  const extraRows = Math.ceil(Math.max(0, photoCount - positionedSlotCount) / columns)

  return {
    columns,
    rows: Math.max(1, rows.length + extraRows),
    positions,
  }
}

export default function ReviewScreen({
  photos,
  frame,
  onPhotosChange,
  onRetake,
  onNext,
}: ReviewScreenProps) {
  const { t } = useTranslation()
  const photoGridLayout = getPhotoGridLayout(frame, photos.length)
  // Retake single photo modal state
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null)
  const [modalStream, setModalStream] = useState<MediaStream | null>(null)
  const [modalCountdown, setModalCountdown] = useState<number | null>(null)
  const [modalFlash, setModalFlash] = useState(false)
  const modalVideoRef = useRef<HTMLVideoElement>(null)
  const modalCanvasRef = useRef<HTMLCanvasElement>(null)

  // Start webcam when retake modal opens
  useEffect(() => {
    let activeStream: MediaStream | null = null

    if (retakeIndex !== null) {
      navigator.mediaDevices
        ?.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
          audio: false,
        })
        .then((s) => {
          setModalStream(s)
          activeStream = s
          if (modalVideoRef.current) {
            modalVideoRef.current.srcObject = s
          }
        })
        .catch((err) => console.error('Lỗi webcam khi chụp lại:', err))
    }

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop())
      }
    }
  }, [retakeIndex])

  // Countdown and capture single photo
  const handleStartSingleRetake = useCallback(() => {
    if (modalCountdown !== null) return
    let timeLeft = 5
    setModalCountdown(timeLeft)

    const timer = setInterval(() => {
      timeLeft -= 1
      if (timeLeft > 0) {
        setModalCountdown(timeLeft)
      } else {
        clearInterval(timer)
        setModalCountdown(null)

        // Flash screen
        setModalFlash(true)
        setTimeout(() => setModalFlash(false), 200)

        // Capture frame from modal video
        if (modalVideoRef.current && modalCanvasRef.current && retakeIndex !== null) {
          const video = modalVideoRef.current
          const canvas = modalCanvasRef.current
          canvas.width = video.videoWidth || 1280
          canvas.height = video.videoHeight || 720
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.translate(canvas.width, 0)
            ctx.scale(-1, 1)
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            const newPhotoUrl = canvas.toDataURL('image/png')

            const updated = [...photos]
            updated[retakeIndex] = newPhotoUrl
            if (onPhotosChange) {
              onPhotosChange(updated)
            }
          }
        }

        // Close modal
        setTimeout(() => {
          setRetakeIndex(null)
        }, 300)
      }
    }, 1000)
  }, [modalCountdown, onPhotosChange, photos, retakeIndex])

  const handleCloseModal = () => {
    setModalCountdown(null)
    setRetakeIndex(null)
    if (modalStream) {
      modalStream.getTracks().forEach((t) => t.stop())
      setModalStream(null)
    }
  }

  return (
    <div className="review-screen w-full max-w-6xl mx-auto animate-fadeIn">
      <div className="review-hero bg-white/80 backdrop-blur-md rounded-[32px] border border-white/80 shadow-sm relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-72 h-72 rounded-full bg-[#89CFF0]/25 blur-3xl pointer-events-none" />

        <div className="review-window-dots flex items-center gap-1.5 mb-2" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-[#c026d3]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#89CFF0]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#C0C0C0]" />
        </div>

        <h1 className="review-title font-extrabold tracking-tight">
          <span className="bg-gradient-to-r from-[#d946ef] via-[#9333ea] to-[#2563eb] bg-clip-text text-transparent">
            {t('studioFull.step4.title')}
          </span>
        </h1>
        <p className="review-description text-gray-600 text-xs md:text-sm max-w-2xl leading-relaxed">
          {t('studioFull.step4.description')}
        </p>
      </div>

      <div
        className="review-gallery bg-white/70 backdrop-blur-sm rounded-[32px] border border-white/80 shadow-sm"
        data-grid-columns={photoGridLayout.columns}
      >
        <div
          className="review-photo-grid"
          style={{
            gridTemplateColumns: `repeat(${photoGridLayout.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${photoGridLayout.rows}, auto)`,
          }}
        >
          {photos.map((photo, i) => (
            <button
              type="button"
              key={i}
              onClick={() => setRetakeIndex(i)}
              aria-label={t('studioFull.step4.retakeAria', { index: i + 1 })}
              style={{
                gridColumn: `${photoGridLayout.positions[i].column} / span 1`,
                gridRow: `${photoGridLayout.positions[i].row} / span 1`,
              }}
              className="review-photo-card group relative rounded-2xl overflow-hidden bg-black shadow-md border-2 border-white/80 cursor-pointer transition-all duration-300 hover:shadow-xl"
            >
              <img
                src={photo}
                alt={t('studioFull.step4.photoAlt', { index: i + 1 })}
                className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-500"
              />

              <div className="absolute top-3 right-3 z-10">
                <span className="review-photo-status-badge bg-emerald-500/95 backdrop-blur-xs text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                  <span aria-hidden="true">✓</span>
                  <span className="review-photo-status-label">{t('studioFull.step4.capturedBadge')}</span>
                </span>
              </div>

              <div className="absolute bottom-3 left-3 z-10">
                <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                  #{i + 1}
                </span>
              </div>

              <div className="review-photo-overlay absolute inset-0 bg-black/45 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center z-20">
                <span className="px-5 py-2.5 rounded-xl bg-[#0e7490] text-white font-extrabold text-xs shadow-lg">
                  {t('studioFull.step4.retakeButton')}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="review-actions fixed left-1/2 -translate-x-1/2 w-full max-w-5xl z-40">
        <div className="review-actions-inner bg-white/95 backdrop-blur-md shadow-[0_12px_35px_rgba(0,0,0,0.12)] border border-[#E5E4E2] flex items-center justify-between gap-3 md:gap-6">
          <button
            type="button"
            onClick={onRetake}
            className="review-retake-button rounded-full bg-[#f4f4f5] hover:bg-[#e4e4e7] text-gray-700 text-xs md:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t('studioFull.step4.retakeAllButton')}</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            className="review-next-button rounded-full bg-gradient-to-r from-[#0e7490] via-[#6366f1] to-[#c026d3] hover:opacity-95 text-white font-bold text-xs md:text-sm shadow-[0_4px_20px_rgba(192,38,211,0.35)] hover:shadow-[0_6px_25px_rgba(192,38,211,0.5)] transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>{t('studioFull.step4.nextButton')}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── 4. Single Photo Retake Modal ── */}
      {retakeIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-gray-100 relative">
            <canvas ref={modalCanvasRef} className="hidden" />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-extrabold text-base text-gray-900">
                  {t('studioFull.step4.retakeModalTitle', { index: retakeIndex + 1 })}
                </h3>
                <p className="text-xs text-gray-500">{t('studioFull.step4.retakeModalDesc')}</p>
              </div>
              <button
                onClick={handleCloseModal}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold flex items-center justify-center text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Webcam Preview in Modal */}
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center mb-5">
              <video
                ref={modalVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />

              {modalFlash && (
                <div className="absolute inset-0 bg-white z-50 pointer-events-none" />
              )}

              {modalCountdown !== null && (
                <div className="absolute inset-0 z-40 bg-black/40 flex flex-col items-center justify-center">
                  <div className="w-24 h-24 rounded-full border-4 border-[#89CFF0] flex items-center justify-center bg-black/50 shadow-lg">
                    <span className="text-6xl font-black text-white animate-pulse">
                      {modalCountdown}
                    </span>
                  </div>
                  <span className="text-white text-xs font-bold mt-2 uppercase tracking-wider">
                    {t('studioFull.step4.countingDown')}
                  </span>
                </div>
              )}
            </div>

            {/* Action buttons inside Modal */}
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={handleCloseModal}
                className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all cursor-pointer"
              >
                {t('studioFull.step4.cancel')}
              </button>
              <button
                onClick={handleStartSingleRetake}
                disabled={modalCountdown !== null}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#0e7490] to-[#c026d3] text-white text-xs font-extrabold shadow-md hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {modalCountdown !== null ? t('studioFull.step4.capturing') : t('studioFull.step4.startRetake5s')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
