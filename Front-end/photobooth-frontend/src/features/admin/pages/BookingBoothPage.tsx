import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Drawer, Modal, Tag, message } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import dayjs from 'dayjs'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Printer,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Video,
} from 'lucide-react'
import {
  bookingApi,
  formatTimeRemainingShort,
  type BookingBoothResponse,
  type BookingSessionsResponse,
} from '@/features/booking/api/booking.api'
import {
  createSessionResult,
  saveGif,
  savePhoto,
  saveRecording,
} from '@/features/capture-studio/api/capture.api'
import { PACKAGE_OPTIONS } from '@/features/capture-studio/components/step1/PackageSelector'
import CameraCapture from '@/features/capture-studio/components/step3/CameraCapture'
import ReviewScreen from '@/features/capture-studio/components/step4/ReviewScreen'
import FilterScreen from '@/features/capture-studio/components/step5/FilterScreen'
import type {
  FilterPreset,
  Frame,
  GifRecord,
  PackageOption,
  PhotoRecord,
  RecordingRecord,
} from '@/shared/types/capture.types'

type BoothStep = 'frame-select' | 'capturing' | 'review' | 'filter' | 'result'

const BOOTH_STEPS: Array<{ key: BoothStep; label: string }> = [
  { key: 'frame-select', label: 'Chọn Frame' },
  { key: 'capturing', label: 'Chụp Ảnh' },
  { key: 'review', label: 'Xem Lại' },
  { key: 'filter', label: 'Hậu Kỳ' },
  { key: 'result', label: 'Nhận Ảnh & QR' },
]

function resolvePackageForFrame(frame: Frame): PackageOption {
  const slotsCount = frame.layout_config?.slots?.length || 4
  const exact = frame.aspect_ratio
    ? PACKAGE_OPTIONS.find((opt) => opt.id === frame.aspect_ratio)
    : undefined
  const bySlot = PACKAGE_OPTIONS.find((opt) => opt.slotsCount === slotsCount)
  const base = exact || bySlot || PACKAGE_OPTIONS[0]
  return {
    ...base,
    slotsCount,
    shotsCount: slotsCount,
  }
}

export const BookingBoothPage: React.FC = () => {
  const { id: bookingId } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [boothData, setBoothData] = useState<BookingBoothResponse | null>(null)
  const [loadingBooth, setLoadingBooth] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [step, setStep] = useState<BoothStep>('frame-select')
  const [selectedFrame, setSelectedFrame] = useState<Frame | null>(null)
  const [capturedPhotos, setCapturedPhotos] = useState<string[]>([])
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null)
  const [gifBlob, setGifBlob] = useState<Blob | null>(null)
  const [processedPhotoBlob, setProcessedPhotoBlob] = useState<Blob | null>(null)
  const [originalPhotoBlob, setOriginalPhotoBlob] = useState<Blob | null>(null)

  const [isPreparingExport, setIsPreparingExport] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadStage, setUploadStage] = useState<string>('')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState(false)
  const [uploadedResults, setUploadedResults] = useState<{
    photo: PhotoRecord | null
    recording: RecordingRecord | null
    gif: GifRecord | null
  }>({ photo: null, recording: null, gif: null })
  const [activeMediaTab, setActiveMediaTab] = useState<'photo' | 'gif' | 'video'>('photo')

  const [isFullscreen, setIsFullscreen] = useState(false)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)
  const [sessionsDrawerOpen, setSessionsDrawerOpen] = useState(false)
  const [sessionsData, setSessionsData] = useState<BookingSessionsResponse | null>(null)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const autoUnlockedRef = useRef(false)

  const uploadStartedRef = useRef(false)

  const loadBoothConfig = useCallback(async () => {
    if (!bookingId) return
    try {
      setLoadingBooth(true)
      setLoadError(null)
      const data = await bookingApi.getAdminBookingBooth(bookingId)
      setBoothData(data)
      if (data.frames.length > 0) {
        setSelectedFrame((prev) =>
          prev && data.frames.some((f) => f.id === prev.id) ? prev : data.frames[0],
        )
      }
    } catch (err: any) {
      setLoadError(err?.response?.data?.message || 'Không thể tải cấu hình Booth cho đơn này')
    } finally {
      setLoadingBooth(false)
    }
  }, [bookingId])

  const loadBookingSessions = useCallback(async () => {
    if (!bookingId) return
    try {
      setSessionsLoading(true)
      const res = await bookingApi.getAdminBookingSessions(bookingId)
      setSessionsData(res)
    } catch {
      // ignore gallery error
    } finally {
      setSessionsLoading(false)
    }
  }, [bookingId])

  useEffect(() => {
    if (!bookingId) return
    let mounted = true
    const init = async () => {
      try {
        setLoadingBooth(true)
        setLoadError(null)
        const data = await bookingApi.getAdminBookingBooth(bookingId)
        if (!mounted) return
        setBoothData(data)
        if (data.frames.length > 0) {
          setSelectedFrame((prev) =>
            prev && data.frames.some((f) => f.id === prev.id) ? prev : data.frames[0],
          )
        }
      } catch (err: any) {
        if (mounted) {
          setLoadError(err?.response?.data?.message || 'Không thể tải cấu hình Booth cho đơn này')
        }
      } finally {
        if (mounted) setLoadingBooth(false)
      }
    }
    void init()
    return () => {
      mounted = false
    }
  }, [bookingId])

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const isWaitingForWindow = Boolean(
    boothData && !boothData.can_capture && boothData.capture_window?.is_before_window,
  )
  const opensAtStr = boothData?.capture_window?.opens_at

  useEffect(() => {
    if (!isWaitingForWindow) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (opensAtStr && !autoUnlockedRef.current && current >= new Date(opensAtStr).getTime()) {
        autoUnlockedRef.current = true
        void loadBoothConfig()
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isWaitingForWindow, loadBoothConfig, opensAtStr])

  const processedPreviewUrl = useMemo(
    () => (processedPhotoBlob ? URL.createObjectURL(processedPhotoBlob) : null),
    [processedPhotoBlob],
  )

  useEffect(() => {
    return () => {
      if (processedPreviewUrl) {
        URL.revokeObjectURL(processedPreviewUrl)
      }
    }
  }, [processedPreviewUrl])

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      message.info('Trình duyệt hiện tại không cho phép chuyển toàn màn hình tự động')
    }
  }

  const selectedPackage = useMemo(
    () => (selectedFrame ? resolvePackageForFrame(selectedFrame) : null),
    [selectedFrame],
  )

  const performUpload = useCallback(async () => {
    if (!bookingId || !processedPhotoBlob || !originalPhotoBlob || !selectedFrame) return
    setIsUploading(true)
    setUploadError(null)
    setUploadSuccess(false)
    setUploadProgress(15)
    setUploadStage('Đang tải ảnh ghép khung & ảnh gốc lên Cloud...')

    try {
      const photoPromise = savePhoto({
        bookingId,
        frameId: selectedFrame.id,
        processedBlob: processedPhotoBlob,
        originalBlob: originalPhotoBlob,
      }).then((res) => {
        setUploadProgress((p) => Math.max(p, 48))
        return res
      })

      const recordingPromise = recordingBlob
        ? saveRecording({ bookingId, videoBlob: recordingBlob }).then((res) => {
            setUploadProgress((p) => Math.max(p, 72))
            return res
          })
        : Promise.resolve(null)

      const gifPromise = gifBlob
        ? saveGif({ bookingId, gifType: 'standard', gifBlob }).then((res) => {
            setUploadProgress((p) => Math.max(p, 85))
            return res
          })
        : Promise.resolve(null)

      if (recordingBlob || gifBlob) {
        setUploadStage('Đang đồng bộ ảnh, video hậu trường và Live GIF...')
      }

      const [photoRes, recordingRes, gifRes] = await Promise.all([
        photoPromise,
        recordingPromise,
        gifPromise,
      ])

      setUploadProgress(92)
      setUploadStage('Đang gắn lượt chụp vào Album sự kiện & tạo mã QR...')

      await createSessionResult({
        bookingId,
        sessionType: 'single',
        photoId: photoRes?.id,
        recordingId: recordingRes ? recordingRes.id : undefined,
        gifId: gifRes ? gifRes.id : undefined,
      })

      setUploadedResults({
        photo: photoRes,
        recording: recordingRes,
        gif: gifRes,
      })
      setActiveMediaTab('photo')
      setUploadProgress(100)
      setUploadStage('Hoàn tất!')
      setUploadSuccess(true)

      void loadBoothConfig()
    } catch (err: any) {
      setUploadError(err?.response?.data?.message || err?.message || 'Tải kết quả lên server thất bại')
    } finally {
      setIsUploading(false)
    }
  }, [bookingId, gifBlob, loadBoothConfig, originalPhotoBlob, processedPhotoBlob, recordingBlob, selectedFrame])

  useEffect(() => {
    if (step === 'result' && processedPhotoBlob && originalPhotoBlob && !uploadStartedRef.current) {
      uploadStartedRef.current = true
      void performUpload()
    }
  }, [step, processedPhotoBlob, originalPhotoBlob, performUpload])

  const handleStartWithFrame = (frame: Frame) => {
    setSelectedFrame(frame)
    setCapturedPhotos([])
    setRecordingBlob(null)
    setGifBlob(null)
    setProcessedPhotoBlob(null)
    setOriginalPhotoBlob(null)
    setUploadSuccess(false)
    setUploadError(null)
    uploadStartedRef.current = false
    setStep('capturing')
  }

  const handleCaptureComplete = (photos: string[], videoBlob?: Blob, gifDataBlob?: Blob) => {
    setCapturedPhotos(photos)
    setRecordingBlob(videoBlob ?? null)
    setGifBlob(gifDataBlob ?? null)
    setStep('review')
  }

  const handleFilterComplete = (
    processedCanvas: HTMLCanvasElement,
    originalCanvas: HTMLCanvasElement,
    _filter: FilterPreset,
  ) => {
    setIsPreparingExport(true)
    processedCanvas.toBlob((pBlob) => {
      if (pBlob) setProcessedPhotoBlob(pBlob)
      originalCanvas.toBlob((oBlob) => {
        if (oBlob) setOriginalPhotoBlob(oBlob)
        setIsPreparingExport(false)
        uploadStartedRef.current = false
        setStep('result')
      }, 'image/png')
    }, 'image/png')
  }

  const handleResetSession = (targetStep: 'frame-select' | 'capturing') => {
    setCapturedPhotos([])
    setRecordingBlob(null)
    setGifBlob(null)
    setProcessedPhotoBlob(null)
    setOriginalPhotoBlob(null)
    setUploadedResults({ photo: null, recording: null, gif: null })
    setUploadSuccess(false)
    setUploadError(null)
    setUploadProgress(0)
    uploadStartedRef.current = false
    setStep(targetStep)
  }

  const handleDownloadLocalPng = () => {
    const url = uploadedResults.photo?.processed_file_url || processedPreviewUrl
    if (!url) return
    if (processedPreviewUrl) {
      const a = document.createElement('a')
      a.href = processedPreviewUrl
      a.download = `khbooth-${bookingId?.slice(0, 8)}-${Date.now()}.png`
      a.click()
      return
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleRequestExit = () => {
    if (step === 'capturing' || step === 'review' || step === 'filter' || isUploading) {
      setExitConfirmOpen(true)
      return
    }
    navigate('/admin/bookings')
  }

  const currentStepIdx = BOOTH_STEPS.findIndex((s) => s.key === step)
  const shareUrl = uploadedResults.photo?.processed_file_url || ''
  const totalSessionsInShift = boothData?.stats.total_sessions ?? 0

  if (loadingBooth) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="relative w-24 h-24 flex items-center justify-center mb-6">
          <div className="absolute inset-0 rounded-full border-2 border-fuchsia-500/30" />
          <div className="absolute inset-0 rounded-full border-t-2 border-r-2 border-fuchsia-500 animate-booth-orbit" />
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-purple-600 flex items-center justify-center shadow-lg shadow-fuchsia-500/30">
            <Camera className="w-8 h-8 text-white animate-pulse" />
          </div>
        </div>
        <h2 className="text-xl font-bold tracking-tight mb-1">Đang khởi động Booking Booth...</h2>
        <p className="text-sm text-slate-400 text-center max-w-sm">
          Đang đồng bộ danh sách frame sự kiện và kiểm tra trạng thái ca chụp.
        </p>
        <div className="mt-8 grid grid-cols-3 gap-4 w-full max-w-xl opacity-40">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-32 rounded-2xl bg-slate-800 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (loadError || !boothData || !boothData.can_capture) {
    const waitingBeforeOpen = Boolean(
      !loadError && boothData && boothData.capture_window?.is_before_window,
    )
    const remainingMs =
      waitingBeforeOpen && boothData?.capture_window?.opens_at
        ? Math.max(0, new Date(boothData.capture_window.opens_at).getTime() - nowMs)
        : 0

    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-3xl border border-slate-800 bg-slate-900/90 p-8 text-center shadow-2xl animate-booth-enter">
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto mb-5 ${
              waitingBeforeOpen
                ? 'bg-fuchsia-500/15 border-fuchsia-500/30 text-fuchsia-400'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
            }`}
          >
            {waitingBeforeOpen ? (
              <Clock className="w-8 h-8 animate-pulse" />
            ) : (
              <AlertTriangle className="w-8 h-8" />
            )}
          </div>
          <h2 className="text-xl font-bold mb-2">
            {waitingBeforeOpen
              ? 'Chưa đến giờ mở Booth cho đơn này'
              : 'Chưa thể mở Booth cho đơn này'}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed mb-5">
            {loadError || boothData?.capture_blocked_reason || 'Đơn đặt lịch chưa sẵn sàng để chụp.'}
          </p>

          {waitingBeforeOpen && boothData?.capture_window && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 mb-6 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                <Lock className="w-3.5 h-3.5" />
                Mở tự động trước giờ hẹn {boothData.capture_window.early_minutes} phút
              </div>
              <div className="text-3xl font-mono font-extrabold text-white tracking-tight">
                {formatTimeRemainingShort(remainingMs)}
              </div>
              <div className="text-xs text-slate-400">
                Giờ mở Booth: {dayjs(boothData.capture_window.opens_at).format('HH:mm DD/MM/YYYY')} • Giờ hẹn:{' '}
                {dayjs(boothData.booking.start_at).format('HH:mm DD/MM/YYYY')}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigate('/admin/bookings')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 text-white text-sm font-bold shadow-lg cursor-pointer border-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại Quản lý Booking
            </button>
            <button
              type="button"
              onClick={() => void loadBoothConfig()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer border border-slate-700"
            >
              <RefreshCw className="w-4 h-4" />
              Kiểm tra lại
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        className="booth-no-print min-h-screen flex flex-col"
        style={{
          backgroundColor: '#f5f6fa',
          backgroundImage: `
            radial-gradient(900px circle at 0% 0%, rgba(217, 70, 239, 0.08) 0%, transparent 55%),
            radial-gradient(900px circle at 100% 0%, rgba(56, 189, 248, 0.14) 0%, transparent 55%),
            radial-gradient(900px circle at 50% 100%, rgba(244, 63, 94, 0.06) 0%, transparent 55%)
          `,
        }}
      >
        {/* Top Studio Control Header */}
        <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 text-white px-4 sm:px-6 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Left: Exit + Booking info */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleRequestExit}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer border border-slate-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Thoát Booth</span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-fuchsia-400">
                    #{boothData.booking.id.slice(0, 8).toUpperCase()}
                  </span>
                  <span className="text-sm font-bold text-white truncate">
                    {boothData.booking.event_type}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Khách: {boothData.booking.contact_name} • {dayjs(boothData.booking.start_at).format('HH:mm')} -{' '}
                  {dayjs(boothData.booking.end_at).format('HH:mm DD/MM')}
                </div>
              </div>
            </div>

            {/* Center: Animated Stepper */}
            <div className="hidden lg:flex items-center gap-1 bg-slate-900/90 px-2.5 py-1.5 rounded-full border border-slate-800">
              {BOOTH_STEPS.map((item, idx) => {
                const isCurrent = idx === currentStepIdx
                const isPast = idx < currentStepIdx
                return (
                  <div key={item.key} className="flex items-center">
                    <div
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all duration-300 ${
                        isCurrent
                          ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white shadow-sm'
                          : isPast
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold border border-current">
                        {isPast ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    {idx < BOOTH_STEPS.length - 1 && (
                      <div className="w-4 h-[1px] bg-slate-700 mx-1" />
                    )}
                  </div>
                )
              })}
            </div>

            {/* Right: Shift counter, gallery, fullscreen */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSessionsDrawerOpen(true)
                  void loadBookingSessions()
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer border border-slate-700"
              >
                <ImageIcon className="w-3.5 h-3.5 text-fuchsia-400" />
                <span>Album ca ({totalSessionsInShift})</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình Kiosk'}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer border border-slate-700"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Studio Workspace */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 relative">
          {/* Exporting Canvas Overlay */}
          {isPreparingExport && (
            <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex flex-col items-center justify-center text-white animate-fadeIn">
              <Loader2 className="w-12 h-12 text-fuchsia-400 animate-spin mb-4" />
              <div className="text-lg font-bold">Đang xuất ảnh độ phân giải cao...</div>
              <div className="text-xs text-slate-300 mt-1">
                Vui lòng đợi trong giây lát
              </div>
            </div>
          )}

          {/* STEP 1: SELECT FRAME FROM BOOKING FRAMES */}
          {step === 'frame-select' && (
            <div className="animate-booth-enter space-y-6 pb-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-bold uppercase tracking-wider mb-2">
                    <Sparkles className="w-3.5 h-3.5" />
                    Booth Sự Kiện • {boothData.frames.length} Frame Khả Dụng
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    Chọn mẫu Frame cho lượt chụp này
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Chạm vào một khung hình đã chuẩn bị sẵn cho sự kiện để bắt đầu đếm ngược chụp ảnh.
                  </p>
                </div>

                {selectedFrame && (
                  <button
                    type="button"
                    onClick={() => handleStartWithFrame(selectedFrame)}
                    className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-600 to-purple-600 text-white text-sm sm:text-base font-bold shadow-xl shadow-fuchsia-500/25 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-0"
                  >
                    <Camera className="w-5 h-5" />
                    <span>Chụp Ngay Với &ldquo;{selectedFrame.name}&rdquo;</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {boothData.frames.map((frame, index) => {
                  const isSelected = selectedFrame?.id === frame.id
                  const slotsCount = frame.layout_config?.slots?.length || 4

                  return (
                    <div
                      key={frame.id}
                      onClick={() => setSelectedFrame(frame)}
                      style={{ animationDelay: `${index * 55}ms` }}
                      className={`animate-booth-card group rounded-3xl overflow-hidden border-2 transition-all duration-300 cursor-pointer bg-white flex flex-col justify-between ${
                        isSelected
                          ? 'border-fuchsia-600 shadow-2xl shadow-fuchsia-500/20 ring-4 ring-fuchsia-500/15 -translate-y-1'
                          : 'border-slate-200 hover:border-fuchsia-300 hover:shadow-lg'
                      }`}
                    >
                      <div className="relative h-72 bg-slate-900 p-4 flex items-center justify-center overflow-hidden">
                        <img
                          src={frame.thumbnail_url || frame.image_url}
                          alt={frame.name}
                          className="max-h-full max-w-full object-contain drop-shadow-2xl transition-transform duration-500 group-hover:scale-105"
                        />

                        <div
                          className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                            isSelected
                              ? 'bg-fuchsia-600 text-white scale-100 shadow-lg'
                              : 'bg-white/15 text-white/80 scale-90'
                          }`}
                        >
                          {isSelected ? <Check className="w-4 h-4" /> : index + 1}
                        </div>

                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-white">
                          <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md font-mono font-semibold">
                            {frame.aspect_ratio || 'Custom'}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md font-semibold">
                            {slotsCount} ảnh chụp
                          </span>
                        </div>
                      </div>

                      <div className="p-4 flex flex-col gap-3">
                        <div>
                          <h3 className="font-bold text-slate-900 text-base truncate" title={frame.name}>
                            {frame.name}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-1">
                            {frame.is_booking_only && (
                              <Tag color="purple" className="m-0 text-[10px]">
                                Thiết kế riêng sự kiện
                              </Tag>
                            )}
                            <span className="text-xs text-slate-500">
                              {frame.layout_config?.canvas_width}×{frame.layout_config?.canvas_height}px
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleStartWithFrame(frame)
                          }}
                          className={`w-full py-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer border-0 flex items-center justify-center gap-2 ${
                            isSelected
                              ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white shadow-md'
                              : 'bg-slate-100 hover:bg-fuchsia-50 text-slate-800 hover:text-fuchsia-700'
                          }`}
                        >
                          <Camera className="w-4 h-4" />
                          <span>Chọn &amp; Bắt Đầu Chụp</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* STEP 2: CAMERA CAPTURE */}
          {step === 'capturing' && selectedPackage && selectedFrame && (
            <div className="animate-booth-enter space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep('frame-select')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Đổi Frame khác
                </button>
                <div className="text-xs font-semibold text-slate-600 bg-white/80 px-3 py-1.5 rounded-full border border-slate-200">
                  Frame đang dùng: <span className="font-bold text-fuchsia-700">{selectedFrame.name}</span>
                </div>
              </div>

              <CameraCapture
                selectedPackage={selectedPackage}
                selectedFrame={selectedFrame}
                onComplete={handleCaptureComplete}
                onBack={() => setStep('frame-select')}
              />
            </div>
          )}

          {/* STEP 3: REVIEW PHOTOS */}
          {step === 'review' && selectedFrame && (
            <div className="animate-booth-enter">
              <ReviewScreen
                photos={capturedPhotos}
                frame={selectedFrame}
                onPhotosChange={setCapturedPhotos}
                onRetake={() => handleResetSession('capturing')}
                onNext={() => setStep('filter')}
              />
            </div>
          )}

          {/* STEP 4: FILTER & STICKERS */}
          {step === 'filter' && selectedFrame && (
            <div className="animate-booth-enter">
              <FilterScreen
                photos={capturedPhotos}
                frame={selectedFrame}
                enableBackgroundRemoval
                onBack={() => setStep('review')}
                onNext={handleFilterComplete}
              />
            </div>
          )}

          {/* STEP 5: UPLOAD LOADING / RESULT + INSTANT QR + PRINT */}
          {step === 'result' && (
            <div className="animate-booth-enter max-w-5xl mx-auto pb-12">
              {isUploading ? (
                <div className="rounded-3xl border border-slate-200 bg-white/95 backdrop-blur-md p-8 sm:p-12 shadow-xl text-center max-w-2xl mx-auto">
                  <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full border-4 border-fuchsia-100" />
                    <div className="absolute inset-0 rounded-full border-4 border-t-fuchsia-600 border-r-rose-500 animate-spin" />
                    <Sparkles className="w-8 h-8 text-fuchsia-600 animate-pulse" />
                  </div>

                  <h2 className="text-2xl font-extrabold text-slate-900 mb-2">
                    Đang hoàn tất &amp; lưu ảnh sự kiện...
                  </h2>
                  <p className="text-sm text-slate-600 mb-6">{uploadStage}</p>

                  {/* Progress bar */}
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden mb-3">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-sky-500 transition-all duration-500 rounded-full"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <div className="text-xs font-mono font-bold text-fuchsia-700 mb-6">
                    {uploadProgress}% hoàn thành
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-left text-xs">
                    {[
                      { label: 'Ảnh ghép PNG', threshold: 45 },
                      { label: 'Video hậu trường', threshold: 70, skipped: !recordingBlob },
                      { label: 'Live GIF', threshold: 85, skipped: !gifBlob },
                      { label: 'Tạo mã QR', threshold: 95 },
                    ].map((st) => {
                      const done = uploadProgress >= st.threshold
                      return (
                        <div
                          key={st.label}
                          className={`p-2.5 rounded-xl border flex items-center gap-2 transition-colors ${
                            st.skipped
                              ? 'bg-slate-50 border-slate-200 text-slate-400'
                              : done
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
                                : 'bg-purple-50/70 border-purple-200 text-purple-700'
                          }`}
                        >
                          {st.skipped ? (
                            <span className="text-[10px]">—</span>
                          ) : done ? (
                            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                          ) : (
                            <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                          )}
                          <span className="truncate">{st.label}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : uploadError ? (
                <div className="rounded-3xl border border-rose-200 bg-white p-8 sm:p-10 shadow-xl text-center max-w-xl mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
                    <AlertTriangle className="w-8 h-8" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mb-2">
                    Lưu ảnh lên Cloud gặp sự cố
                  </h2>
                  <p className="text-sm text-rose-600 mb-6">{uploadError}</p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => void performUpload()}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white text-sm font-bold shadow-md cursor-pointer border-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Thử tải lên lại
                    </button>
                    {processedPreviewUrl && (
                      <button
                        type="button"
                        onClick={handleDownloadLocalPng}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer border-0"
                      >
                        <Download className="w-4 h-4" />
                        Tải ảnh PNG dự phòng
                      </button>
                    )}
                  </div>
                </div>
              ) : uploadSuccess ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Final Media Viewer */}
                  <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                          <CheckCircle2 className="w-4 h-4" />
                          Đã lưu vào Album Booking
                        </span>
                        <h2 className="text-xl font-extrabold text-slate-900">
                          Ảnh kỷ niệm đã sẵn sàng!
                        </h2>
                      </div>

                      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setActiveMediaTab('photo')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                            activeMediaTab === 'photo'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'bg-transparent text-slate-600'
                          }`}
                        >
                          Ảnh ghép
                        </button>
                        {uploadedResults.gif?.image_url && (
                          <button
                            type="button"
                            onClick={() => setActiveMediaTab('gif')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                              activeMediaTab === 'gif'
                                ? 'bg-white text-fuchsia-700 shadow-xs'
                                : 'bg-transparent text-slate-600'
                            }`}
                          >
                            Live GIF
                          </button>
                        )}
                        {uploadedResults.recording?.file_url && (
                          <button
                            type="button"
                            onClick={() => setActiveMediaTab('video')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                              activeMediaTab === 'video'
                                ? 'bg-white text-sky-700 shadow-xs'
                                : 'bg-transparent text-slate-600'
                            }`}
                          >
                            Video BTS
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-slate-900 p-4 flex items-center justify-center min-h-[420px] max-h-[68vh]">
                      {activeMediaTab === 'photo' && (
                        <img
                          src={uploadedResults.photo?.processed_file_url || processedPreviewUrl || ''}
                          alt="Ảnh kết quả booking"
                          className="max-h-[62vh] w-auto object-contain rounded-xl shadow-2xl animate-fadeIn"
                        />
                      )}
                      {activeMediaTab === 'gif' && uploadedResults.gif?.image_url && (
                        <img
                          src={uploadedResults.gif.image_url}
                          alt="Live GIF"
                          className="max-h-[62vh] w-auto object-contain rounded-xl shadow-2xl animate-fadeIn"
                        />
                      )}
                      {activeMediaTab === 'video' && uploadedResults.recording?.file_url && (
                        <video
                          src={uploadedResults.recording.file_url}
                          controls
                          autoPlay
                          loop
                          className="max-h-[62vh] w-full rounded-xl animate-fadeIn"
                        />
                      )}
                    </div>
                  </div>

                  {/* Right: Instant QR + Print + Next guest loop */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl text-center">
                      <div className="inline-block p-4 rounded-2xl bg-white border-2 border-fuchsia-100 shadow-inner mb-3 animate-qr-reveal">
                        {shareUrl ? (
                          <QRCodeSVG
                            value={shareUrl}
                            size={188}
                            level="M"
                            includeMargin={false}
                          />
                        ) : (
                          <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                            Không có URL QR
                          </div>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Khách mời quét QR nhận ảnh ngay
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Mở Camera điện thoại quét mã để tải trực tiếp ảnh độ phân giải cao.
                      </p>

                      <div className="grid grid-cols-2 gap-2.5 mt-5">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer border-0"
                        >
                          <Printer className="w-4 h-4" />
                          <span>In Ảnh Ngay</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadLocalPng}
                          className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold transition-all cursor-pointer border-0"
                        >
                          <Download className="w-4 h-4" />
                          <span>Tải File PNG</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-3xl border border-purple-200 bg-gradient-to-br from-purple-50 to-fuchsia-50 p-5 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-purple-700">
                        Sẵn sàng cho lượt khách tiếp theo
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResetSession('capturing')}
                        className="w-full py-4 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-600 to-purple-600 text-white font-bold text-sm sm:text-base shadow-lg shadow-fuchsia-500/25 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer border-0 flex items-center justify-center gap-2"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Chụp Lượt Mới (Cùng Frame Này)</span>
                      </button>

                      {boothData.frames.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleResetSession('frame-select')}
                          className="w-full py-3 rounded-xl bg-white hover:bg-purple-100/60 text-purple-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer border border-purple-200 flex items-center justify-center gap-2"
                        >
                          <Layers className="w-4 h-4" />
                          <span>Chọn Frame Khác Trong Ca</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </main>
      </div>

      {/* Print-only Full Frame Area */}
      {(uploadedResults.photo?.processed_file_url || processedPreviewUrl) && (
        <div className="hidden booth-print-only">
          <img
            src={uploadedResults.photo?.processed_file_url || processedPreviewUrl || ''}
            alt="Print photobooth result"
            style={{ maxWidth: '100%', maxHeight: '100vh', objectFit: 'contain' }}
          />
        </div>
      )}

      {/* Drawer xem nhanh Album các lượt chụp trong ca */}
      <Drawer
        open={sessionsDrawerOpen}
        onClose={() => setSessionsDrawerOpen(false)}
        width={520}
        title={`Album ca chụp #${boothData.booking.id.slice(0, 8).toUpperCase()}`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
            <span className="font-semibold text-slate-700">
              Tổng cộng: <b>{sessionsData?.summary.total_sessions ?? totalSessionsInShift}</b> lượt chụp
            </span>
            <button
              type="button"
              onClick={() => void loadBookingSessions()}
              disabled={sessionsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>

          {sessionsLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : !sessionsData || sessionsData.data.length === 0 ? (
            <div className="py-14 text-center text-slate-500 text-xs">
              Chưa có lượt chụp nào trong ca booking này.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {sessionsData.data.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 flex flex-col"
                >
                  <div className="relative aspect-[3/4] p-1.5 flex items-center justify-center">
                    {item.photo?.processed_file_url && (
                      <img
                        src={item.photo.processed_file_url}
                        alt="Ảnh ca chụp"
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                    <div className="absolute top-2 left-2 flex gap-1">
                      {item.gif?.image_url && (
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-600 text-white text-[10px] font-bold flex items-center gap-0.5">
                          <Film className="w-2.5 h-2.5" /> GIF
                        </span>
                      )}
                      {item.recording?.file_url && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold flex items-center gap-0.5">
                          <Video className="w-2.5 h-2.5" /> BTS
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="bg-white p-2 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      {dayjs(item.created_at).format('HH:mm:ss')}
                    </span>
                    {item.photo?.processed_file_url && (
                      <a
                        href={item.photo.processed_file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-purple-700 hover:text-purple-800"
                      >
                        Mở <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Drawer>

      {/* Exit Booth confirmation */}
      <Modal
        open={exitConfirmOpen}
        onCancel={() => setExitConfirmOpen(false)}
        onOk={() => navigate('/admin/bookings')}
        okText="Thoát về Quản lý Booking"
        cancelText="Ở lại Booth"
        okButtonProps={{ danger: true }}
        centered
        title="Thoát khỏi màn hình Booth?"
      >
        <p className="text-sm text-slate-600">
          Lượt chụp hiện tại chưa lưu hoàn tất. Nếu thoát ra ngoài bây giờ, ảnh đang chụp dở sẽ bị hủy.
        </p>
      </Modal>
    </>
  )
}

export default BookingBoothPage
