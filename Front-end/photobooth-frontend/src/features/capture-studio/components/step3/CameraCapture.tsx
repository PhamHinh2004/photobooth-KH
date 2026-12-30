import { useEffect, useRef, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Spin } from 'antd'
import { BulbOutlined, VideoCameraOutlined } from '@ant-design/icons'
import gifshot from 'gifshot'
import type { PackageOption, Frame } from '@/shared/types/capture.types'
import baseFramesData from '@/shared/data/base_frames.json'
import { findBaseFrameConfig } from '@/shared/types/frame-aspect-ratio'

interface CameraCaptureProps {
  selectedPackage: PackageOption
  selectedFrame: Frame
  onComplete: (photos: string[], recordingBlob?: Blob, gifBlob?: Blob) => void
  onBack: () => void
}

// Sound Synthesizer using Web Audio API
const playBeep = (freq = 880, duration = 0.1) => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const audioCtx = new AudioCtx()
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime)
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start()
    osc.stop(audioCtx.currentTime + duration)
  } catch {}
}

const playShutterSound = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const audioCtx = new AudioCtx()
    const bufferSize = audioCtx.sampleRate * 0.08
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1
    }
    const noise = audioCtx.createBufferSource()
    noise.buffer = buffer
    const gain = audioCtx.createGain()
    gain.gain.setValueAtTime(0.25, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08)
    noise.connect(gain)
    gain.connect(audioCtx.destination)
    noise.start()
  } catch {}
}

export default function CameraCapture({
  selectedPackage,
  selectedFrame,
  onComplete,
}: CameraCaptureProps) {
  const { t } = useTranslation()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [stream, setStream] = useState<MediaStream | null>(null)
  const [cameraDeviceName, setCameraDeviceName] = useState<string>('Webcam')
  const [error, setError] = useState<string | null>(null)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true)

  // MediaRecorder for video BTS
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<BlobPart[]>([])

  // Capture State Machine
  const [isCapturing, setIsCapturing] = useState(false)
  const [currentShotIndex, setCurrentShotIndex] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'snap' | 'break' | 'finishing'>('idle')
  const [countdown, setCountdown] = useState<number | null>(null)
  const [flash, setFlash] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [recordingWarning, setRecordingWarning] = useState<string | null>(null)

  const [photos, setPhotos] = useState<string[]>([])
  const shotsRequired = selectedPackage.shotsCount || 4

  // Determine slot aspect ratio
  const baseFramesList = Array.isArray(baseFramesData) ? baseFramesData : [baseFramesData]
  const fallbackBaseFrame =
    findBaseFrameConfig(baseFramesList, selectedFrame.aspect_ratio) ||
    baseFramesList.find((b: any) => b.id === '1x4')
  const layoutToUse =
    selectedFrame.layout_config && selectedFrame.layout_config.slots?.length > 0
      ? selectedFrame.layout_config
      : fallbackBaseFrame?.layout_config

  const firstSlot = layoutToUse?.slots?.[0]
  const slotRatio = firstSlot ? firstSlot.width / firstSlot.height : 3 / 4
  const slotRows: Array<{ y: number; count: number }> = []
  layoutToUse?.slots?.forEach((slot) => {
    const row = slotRows.find((candidate) => Math.abs(candidate.y - slot.y) <= 1)
    if (row) {
      row.count += 1
    } else {
      slotRows.push({ y: slot.y, count: 1 })
    }
  })
  const dimensionMatch = /^(\d+)x(\d+)$/i.exec(selectedFrame.aspect_ratio?.trim() ?? '')
  const previewGridColumns = slotRows.length
    ? Math.max(...slotRows.map((row) => row.count))
    : Math.max(1, Number(dimensionMatch?.[1]) || 1)
  const previewGridRows =
    slotRows.length || Math.max(1, Number(dimensionMatch?.[2]) || 1)

  // Initialize Camera
  useEffect(() => {
    let activeStream: MediaStream | null = null

    const startCamera = async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            facingMode: 'user',
          },
          audio: false,
        })
        setStream(mediaStream)
        activeStream = mediaStream

        const track = mediaStream.getVideoTracks()[0]
        if (track && track.label) {
          setCameraDeviceName(track.label)
        }

        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream
        }
      } catch (err) {
        console.error('Lỗi truy cập camera:', err)
        setError(t('studioFull.step3.cameraError'))
      }
    }

    startCamera()

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  // Capture frame from video element
  const captureFrame = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current
      const canvas = canvasRef.current

      canvas.width = video.videoWidth || 1280
      canvas.height = video.videoHeight || 720

      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.translate(canvas.width, 0)
        ctx.scale(-1, 1)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

        const dataUrl = canvas.toDataURL('image/png')
        setPhotos((prev) => [...prev, dataUrl])
      }
    }
  }, [])

  const stopRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current
    if (!recorder) return undefined

    const createVideoBlob = () => {
      if (recordedChunksRef.current.length === 0) return undefined
      const firstBlob = recordedChunksRef.current.find((chunk) => chunk instanceof Blob)
      const mimeType = recorder.mimeType || (firstBlob instanceof Blob ? firstBlob.type : '') || 'video/webm'
      return new Blob(recordedChunksRef.current, { type: mimeType })
    }

    if (recorder.state === 'inactive') return createVideoBlob()

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        recorder.removeEventListener('stop', handleStop)
        recorder.removeEventListener('error', handleError)
      }
      const handleStop = () => {
        cleanup()
        resolve()
      }
      const handleError = () => {
        cleanup()
        reject(new Error('MediaRecorder could not finish recording.'))
      }

      recorder.addEventListener('stop', handleStop, { once: true })
      recorder.addEventListener('error', handleError, { once: true })
      try {
        recorder.stop()
      } catch (error) {
        cleanup()
        reject(error)
      }
    })

    return createVideoBlob()
  }, [])

  // Finish capture sequence: stop video, create GIF, navigate to Review
  const finishCaptureSequence = useCallback(async () => {
    setIsCapturing(false)
    setPhase('finishing')
    setIsProcessing(true)

    let videoBlob: Blob | undefined
    try {
      videoBlob = await stopRecording()
    } catch (error) {
      console.error('Không thể hoàn tất video hậu trường:', error)
      setRecordingWarning(t('studioFull.step3.recordingFinishWarning'))
    }

    setPhotos((currentPhotos) => {
      gifshot.createGIF(
        {
          images: currentPhotos,
          gifWidth: 400,
          gifHeight: Math.round(400 / slotRatio),
          interval: 0.5,
          numFrames: shotsRequired,
        },
        (obj) => {
          let gifBlob: Blob | undefined = undefined
          if (!obj.error) {
            const byteString = atob(obj.image.split(',')[1])
            const mimeString = obj.image.split(',')[0].split(':')[1].split(';')[0]
            const ab = new ArrayBuffer(byteString.length)
            const ia = new Uint8Array(ab)
            for (let i = 0; i < byteString.length; i++) {
              ia[i] = byteString.charCodeAt(i)
            }
            gifBlob = new Blob([ab], { type: mimeString })
          } else {
            console.error('Tạo GIF lỗi:', obj.errorMsg)
          }

          setIsProcessing(false)
          onComplete(currentPhotos, videoBlob, gifBlob)
        }
      )

      return currentPhotos
    })
  }, [onComplete, shotsRequired, slotRatio, stopRecording])

  // Countdown timer for taking a shot (5 seconds)
  const runShotCountdown = useCallback(
    (shotIdx: number) => {
      setCurrentShotIndex(shotIdx)
      setPhase('snap')
      let timeLeft = 5
      setCountdown(timeLeft)
      if (soundEnabled) playBeep(880, 0.1)

      const timer = setInterval(() => {
        timeLeft -= 1
        if (timeLeft > 0) {
          setCountdown(timeLeft)
          if (soundEnabled) playBeep(timeLeft === 1 ? 1100 : 880, 0.12)
        } else {
          clearInterval(timer)
          setCountdown(null)

          // Flash screen + Sound
          setFlash(true)
          if (soundEnabled) playShutterSound()
          setTimeout(() => setFlash(false), 220)

          // Snapshot frame
          captureFrame()

          // Check if more shots required
          if (shotIdx + 1 < shotsRequired) {
            // Run 3s preparation interval before next shot
            runBreakCountdown(shotIdx + 1)
          } else {
            finishCaptureSequence()
          }
        }
      }, 1000)
    },
    [captureFrame, finishCaptureSequence, shotsRequired, soundEnabled]
  )

  // Countdown timer for break / preparing new pose (3 seconds)
  const runBreakCountdown = useCallback(
    (nextShotIdx: number) => {
      setPhase('break')
      let timeLeft = 3
      setCountdown(timeLeft)
      if (soundEnabled) playBeep(660, 0.1)

      const breakTimer = setInterval(() => {
        timeLeft -= 1
        if (timeLeft > 0) {
          setCountdown(timeLeft)
          if (soundEnabled) playBeep(660, 0.1)
        } else {
          clearInterval(breakTimer)
          setCountdown(null)
          // Proceed to next shot with 5s countdown
          runShotCountdown(nextShotIdx)
        }
      }, 1000)
    },
    [runShotCountdown, soundEnabled]
  )

  // Start the entire capture sequence
  const startSequence = () => {
    if (isCapturing || photos.length >= shotsRequired || !stream) return
    setIsCapturing(true)
    setPhotos([])
    setRecordingWarning(null)

    recordedChunksRef.current = []
    if (typeof MediaRecorder === 'undefined') {
      setRecordingWarning(t('studioFull.step3.recordingUnsupported'))
    } else {
      const mimeTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ]
      const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
        ? mimeTypes.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined
      try {
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream)
        mediaRecorderRef.current = recorder

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            recordedChunksRef.current.push(e.data)
          }
        }
        recorder.start()
      } catch (error) {
        mediaRecorderRef.current = null
        console.warn('MediaRecorder error:', error)
        setRecordingWarning(t('studioFull.step3.recordingStartError'))
      }
    }

    // Begin first shot with 5s countdown
    runShotCountdown(0)
  }

  // Render mockup grid slot in right sidebar
  const renderMockupSlot = (slotIdx: number) => {
    const photo = photos[slotIdx]
    if (photo) {
      return (
        <div
          key={slotIdx}
          className="w-full aspect-square rounded-lg overflow-hidden bg-black shadow-inner relative"
        >
          <img src={photo} alt={t('studioFull.step3.slotAlt', { index: slotIdx + 1 })} className="w-full h-full object-cover" />
          <span className="absolute bottom-1 right-1 text-[9px] bg-black/60 text-white font-mono px-1 rounded">
            #{slotIdx + 1}
          </span>
        </div>
      )
    }
    return (
      <div
        key={slotIdx}
        className="w-full aspect-square rounded-lg bg-[#8c8c94] px-1 text-center text-[10px] font-semibold leading-tight text-white/90 flex items-center justify-center shadow-inner"
      >
        {t('studioFull.step3.slotPlaceholder', { index: String(slotIdx + 1).padStart(2, '0') })}
      </div>
    )
  }

  return (
    <div className="solo-capture-font w-full max-w-6xl mx-auto animate-fadeIn pb-16">
      {/* Hidden processing canvas */}
      <canvas ref={canvasRef} className="hidden" />

      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-3xl p-8 text-center max-w-md mx-auto my-8">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 rounded-xl bg-red-500 text-white font-bold text-sm shadow-lg hover:bg-red-600 transition-all cursor-pointer"
          >
            {t('studioFull.step3.reloadPage')}
          </button>
        </div>
      ) : (
        <>
          {/* Main 2-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* ── Left Column: Live Webcam Preview ── */}
            <div className="lg:col-span-8 flex flex-col">
              <div className="relative mx-auto w-full max-w-[640px] rounded-[28px] overflow-hidden bg-black shadow-xl aspect-[4/3] flex items-center justify-center border-2 border-white/60">
                {/* Live Webcam Video (Mirrored) */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover transform -scale-x-100"
                />

                <div className="absolute inset-x-3 top-3 z-20 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="inline-flex max-w-full items-center gap-2 self-start rounded-full border border-white/80 bg-white/90 px-3 py-1.5 text-[10px] font-semibold text-emerald-600 shadow-sm backdrop-blur-md sm:text-[11px]">
                    <span aria-hidden="true" className="h-2 w-2 flex-shrink-0 rounded-full bg-red-500 animate-ping" />
                    <span className="whitespace-nowrap">
                      {recordingWarning || t('studioFull.step3.recBtsLabel')}
                    </span>
                  </div>
                  <div className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full bg-gradient-to-r from-[#FF00FF] to-[#9333ea] px-3 py-1.5 text-[10px] font-semibold text-white shadow-md sm:self-auto sm:text-[11px]">
                    <span className="whitespace-nowrap">
                      {t('studioFull.step3.currentShotBadge', {
                        current: Math.min(currentShotIndex + 1, shotsRequired),
                        total: shotsRequired,
                      })}
                    </span>
                  </div>
                </div>

                {/* Flash Overlay Effect */}
                {flash && (
                  <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-200" />
                )}

                {/* Countdown Overlay (5s Snap Countdown) */}
                {phase === 'snap' && countdown !== null && (
                  <div className="absolute inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex flex-col items-center justify-center animate-fadeIn">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full border-4 border-[#89CFF0] flex items-center justify-center shadow-[0_0_50px_rgba(137,207,240,0.6)] bg-black/40">
                      <span className="text-6xl sm:text-7xl font-black text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] animate-pulse">
                        {countdown}
                      </span>
                    </div>
                    <span className="mt-3 px-4 py-1 rounded-full bg-black/60 text-white font-bold text-xs uppercase tracking-widest backdrop-blur-md border border-white/20">
                      {t('studioFull.step3.prepareShot', { index: currentShotIndex + 1 })}
                    </span>
                  </div>
                )}

                {/* Break Overlay (3s Preparation Interval) */}
                {phase === 'break' && countdown !== null && (
                  <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-[2px] flex flex-col items-center justify-center animate-fadeIn">
                    <div className="text-center">
                      <div className="text-base sm:text-lg font-black text-[#FF00FF] drop-shadow-md mb-1 uppercase tracking-wider">
                        {t('studioFull.step3.prepareNewPose')}
                      </div>
                      <div className="w-24 h-24 rounded-full border-4 border-[#FF00FF] flex items-center justify-center shadow-[0_0_40px_rgba(255,0,255,0.6)] bg-black/40 mx-auto my-2">
                        <span className="text-5xl sm:text-6xl font-black text-white animate-bounce">
                          {countdown}
                        </span>
                      </div>
                      <span className="px-4 py-1 rounded-full bg-black/60 text-pink-200 font-bold text-xs uppercase tracking-wider backdrop-blur-md border border-white/20">
                        {t('studioFull.step3.breakPoseHint')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Processing Overlay */}
                {isProcessing && (
                  <div className="absolute inset-0 z-50 bg-black/70 backdrop-blur-md flex flex-col items-center justify-center text-white">
                    <Spin size="large" />
                    <h3 className="mt-4 text-xl font-black text-white animate-pulse">
                      {t('studioFull.step3.creatingStripTitle')}
                    </h3>
                    <p className="text-gray-400 text-xs mt-1">{t('studioFull.step3.creatingStripDesc')}</p>
                  </div>
                )}
              </div>

              {!isProcessing && (
                <div className="mt-3 lg:hidden">
                  {isCapturing ? (
                    <div className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white/90 px-4 text-sm font-semibold text-slate-700">
                      {t('studioFull.step3.autoCapturingMobile')}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startSequence}
                      disabled={!stream}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#177292] via-[#5264aa] to-[#b314b9] px-4 text-sm font-semibold text-white shadow-md transition-opacity active:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <VideoCameraOutlined aria-hidden="true" />
                      {stream ? t('studioFull.step3.startCaptureMobile') : t('studioFull.step3.connectingCameraMobile')}
                    </button>
                  )}
                </div>
              )}

              {/* Tips Bar below Webcam */}
              <div className="mt-3 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50/70 p-3 sm:p-4">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm">
                  <BulbOutlined aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
                    {t('studioFull.step3.tipTitle')}
                  </div>
                  <div className="mt-1 text-xs leading-relaxed text-gray-600">
                    {t('studioFull.step3.tipDesc')}
                  </div>
                </div>
              </div>
            </div>

            {/* ── Right Column: Sidebar Tiến Trình Dải Ảnh ── */}
            <div className="lg:col-span-4 bg-white/90 backdrop-blur-sm rounded-[28px] p-6 border border-[#E5E4E2] shadow-sm flex flex-col justify-between">
              <div>
                {/* Header */}
                <div className="flex items-center gap-2 mb-2 pb-3 border-b border-gray-100">
                  <span className="text-[#c026d3] text-lg font-bold">⊟</span>
                  <h3 className="font-semibold text-sm text-gray-800 tracking-normal uppercase">
                    {t('studioFull.step3.stripProgressTitle')}
                  </h3>
                </div>

                {/* Mockup Frame Preview Container */}
                <div className="bg-[#f4f4f6] rounded-2xl p-4 my-3 flex flex-col items-center border border-gray-200/60 shadow-inner">
                  {/* Slots Grid */}
                  <div
                    className={`mx-auto grid w-full gap-2 ${
                      previewGridColumns === 1
                        ? 'max-w-[64px]'
                        : previewGridRows >= 4
                          ? 'max-w-[144px]'
                          : previewGridRows === 3
                            ? 'max-w-[176px]'
                            : 'max-w-[240px]'
                    }`}
                    style={{
                      gridTemplateColumns: `repeat(${previewGridColumns}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: shotsRequired }).map((_, i) => renderMockupSlot(i))}
                  </div>

                  {/* KH Booth Branding */}
                  <div className="mt-4 font-black text-gray-900 tracking-tight text-base">
                    KH Booth
                  </div>
                </div>
              </div>

              {/* Action Button & Note */}
              <div className="mt-4">
                <div className="hidden lg:block">
                  {!isCapturing && !isProcessing ? (
                    <button
                      onClick={startSequence}
                      disabled={!stream}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#177292] via-[#5264aa] to-[#b314b9] hover:opacity-95 text-white font-semibold text-sm md:text-base shadow-[0_6px_25px_rgba(179,20,185,0.4)] transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>{stream ? t('studioFull.step3.startAutoCapture') : t('studioFull.step3.connectingCamera')}</span>
                    </button>
                  ) : (
                    <button
                      disabled
                      className="w-full py-3.5 rounded-2xl bg-gray-200 text-gray-500 font-semibold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <span>{t('studioFull.step3.autoCapturingDesktop')}</span>
                    </button>
                  )}
                </div>

                {/* Info Note */}
                <div className="bg-fuchsia-50/70 border border-fuchsia-100 rounded-2xl p-3 text-xs text-gray-600 mt-3 flex items-start gap-2.5">
                  <span className="text-base">⏱️</span>
                  <div className="leading-relaxed">
                    {t('studioFull.step3.autoCaptureNoteBefore', { count: shotsRequired })}
                    <span className="text-[#d946ef] font-bold">{t('studioFull.step3.autoCaptureNoteHighlight')}</span>
                    {t('studioFull.step3.autoCaptureNoteAfter')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sound Toggle (Right Aligned) */}
          <div className="flex justify-end mt-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 bg-white/70 px-4 py-1.5 rounded-full border border-gray-200 shadow-2xs">
              <span>{t('studioFull.step3.shutterSoundLabel')}</span>
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                  soundEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-gray-100 text-gray-500 border-gray-300'
                }`}
              >
                {soundEnabled ? t('studioFull.step3.soundOn') : t('studioFull.step3.soundOff')}
              </button>
            </div>
          </div>

          {/* Device Webcam Status Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E4E2] bg-white/90 p-3 shadow-sm sm:p-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <VideoCameraOutlined aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  {t('studioFull.step3.connectedWebcamLabel')}
                </div>
                <div className="truncate text-sm font-medium text-gray-900" title={cameraDeviceName}>
                  {cameraDeviceName}
                </div>
              </div>
            </div>
            <div className={`inline-flex flex-shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
              stream ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
            }`}>
              <span className={`h-2 w-2 rounded-full ${
                stream ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`} />
              {stream ? t('studioFull.step3.statusReady') : t('studioFull.step3.statusConnecting')}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
