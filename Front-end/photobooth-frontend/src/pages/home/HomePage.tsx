import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { message, Modal } from 'antd'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { useAuthStore } from '@/stores/auth.store'
import PublicLayout from '@/components/layouts/PublicLayout'
import './HomePage.css'

function getRoomCodeFromQr(value: string): string | null {
  try {
    const url = new URL(value.trim(), window.location.origin)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

    const match = url.pathname.match(/^\/group\/join\/([^/]+)\/?$/)
    if (!match?.[1]) return null

    const code = decodeURIComponent(match[1]).trim()
    return /^[a-z0-9]{6}$/i.test(code) ? code : null
  } catch {
    return null
  }
}

function getCameraErrorMessage(error: unknown, cameraPermissionGranted = false): string {
  const errorName = error instanceof Error ? error.name : ''

  if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
    if (cameraPermissionGranted) {
      return 'Camera đã được cấp quyền nhưng trình duyệt không phát được video. Hãy thử lại hoặc kiểm tra cài đặt phát video của trình duyệt.'
    }
    return 'Bạn chưa cấp quyền camera. Hãy cho phép truy cập camera trong trình duyệt rồi thử lại.'
  }
  if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
    return 'Không tìm thấy camera trên thiết bị này.'
  }
  if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
    return 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.'
  }
  if (errorName === 'SecurityError') {
    return 'Trình duyệt chỉ cho phép dùng camera trên kết nối HTTPS an toàn.'
  }
  if (errorName === 'OverconstrainedError') {
    return 'Camera sau không khả dụng. Hãy thử lại để dùng camera mặc định của thiết bị.'
  }
  if (errorName === 'AbortError') {
    return 'Yêu cầu mở camera bị gián đoạn. Hãy thử lại.'
  }
  if (error === false) {
    return 'Đã có quyền camera nhưng trình duyệt không phát được hình ảnh. Hãy thử lại hoặc đóng ứng dụng khác đang dùng camera.'
  }
  if (error instanceof Error) {
    return `Không thể mở camera (${error.name}): ${error.message || 'hãy thử lại.'}`
  }

  return 'Không thể mở camera. Hãy kiểm tra quyền truy cập và thử lại.'
}

async function requestQrCameraStream(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    })
  } catch (error) {
    const errorName = error instanceof Error ? error.name : ''
    if (errorName !== 'OverconstrainedError' && errorName !== 'NotFoundError') {
      throw error
    }

    return navigator.mediaDevices.getUserMedia({ audio: false, video: true })
  }
}

function getCameraAvailabilityError(): string | null {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return 'Camera cần trang HTTPS an toàn và trình duyệt hỗ trợ truy cập camera.'
  }
  return null
}

const HomePage: React.FC = () => {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [sessionCode, setSessionCode] = useState('')
  const [isModeChooserOpen, setIsModeChooserOpen] = useState(false)
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false)
  const [isScannerStarting, setIsScannerStarting] = useState(false)
  const [scannerError, setScannerError] = useState<string | null>(null)
  const [scannerAttempt, setScannerAttempt] = useState(0)

  const handleJoinSession = useCallback((event?: React.FormEvent, codeValue = sessionCode) => {
    event?.preventDefault()
    if (!codeValue.trim()) {
      message.warning('Vui lòng nhập mã phòng chụp!')
      return
    }
    const code = codeValue.trim().toUpperCase()
    message.success(`Đang tham gia phòng: ${code}`)
    navigate(isAuthenticated ? `/group/join/${code}` : `/login?redirect=/group/join/${code}`)
  }, [isAuthenticated, navigate, sessionCode])

  const openQrScanner = () => {
    const availabilityError = getCameraAvailabilityError()
    setScannerError(availabilityError)
    setIsScannerStarting(!availabilityError)
    setIsQrScannerOpen(true)
  }

  const retryQrScanner = () => {
    const availabilityError = getCameraAvailabilityError()
    setScannerError(availabilityError)
    setIsScannerStarting(!availabilityError)
    setScannerAttempt((attempt) => attempt + 1)
  }

  useEffect(() => {
    if (
      !isQrScannerOpen
      || !videoRef.current
      || !window.isSecureContext
      || !navigator.mediaDevices?.getUserMedia
    ) return

    let cancelled = false
    let scanHandled = false
    let controls: IScannerControls | undefined
    let mediaStream: MediaStream | null = null
    const video = videoRef.current

    const startScanner = async () => {
      try {
        mediaStream = await requestQrCameraStream()
        if (cancelled) {
          mediaStream.getTracks().forEach((track) => track.stop())
          return
        }

        video.srcObject = mediaStream
        await video.play()
        if (cancelled) return

        const reader = new BrowserMultiFormatReader()
        controls = await reader.decodeFromVideoElement(
          video,
          (result, _error, scannerControls) => {
            if (!result || cancelled || scanHandled) return
            scanHandled = true

            const roomCode = getRoomCodeFromQr(result.getText())
            if (!roomCode) {
              scannerControls.stop()
              mediaStream?.getTracks().forEach((track) => track.stop())
              video.srcObject = null
              setIsScannerStarting(false)
              setScannerError('Mã QR này không chứa liên kết tham gia phòng KH Booth.')
              return
            }

            scannerControls.stop()
            setIsScannerStarting(false)
            setIsQrScannerOpen(false)
            handleJoinSession(undefined, roomCode)
          },
        )

        if (cancelled) {
          controls.stop()
          return
        }
        setIsScannerStarting(false)
      } catch (error) {
        if (cancelled) return
        mediaStream?.getTracks().forEach((track) => track.stop())
        video.srcObject = null
        console.error('Không thể khởi động camera quét QR:', error)
        setIsScannerStarting(false)
        setScannerError(getCameraErrorMessage(error, Boolean(mediaStream)))
      }
    }

    void startScanner()
    return () => {
      cancelled = true
      controls?.stop()
      mediaStream?.getTracks().forEach((track) => track.stop())
      if (video.srcObject === mediaStream) video.srcObject = null
    }
  }, [handleJoinSession, isQrScannerOpen, scannerAttempt])

  const handleStartShooting = () => {
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    setIsModeChooserOpen(true)
  }

  const handleSelectCaptureMode = (mode: 'solo' | 'group') => {
    setIsModeChooserOpen(false)
    navigate(mode === 'solo' ? '/capture' : '/group/new')
  }

  const photos = [
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDwv1jhAhnycjTXdsehFjfc43uj9HbsutmtAvbrmdNxQEqrWCb6X-lYlqiUMR6BPkUUJBxFo2w3JEcekYJNUwHXdGtiv21WZNiMUgqhA38AbAVL4kHOH3XRYwkbKhRGia3sGTYMLmlQMB5YAXNG9UBZxQp8tWnQBOhgOxRaAOmQHTWaETml1yPBxi4zA9ABG0MRTCtJy8mC7w26UAn6TTFDj4_JA79RRoVL_2T8pDPQSMEhX_XaaWAoMg',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuAHFSVJUYohV6nmrsrm2FFpPzfXxEIGulLfyP8Ekmbn3HGoaXAxTsJjr0RYPwkqlZfK1wKwj5ILvja6Bc3hAtYH3tNglqsY-VGK2Hkv7RDdA1nNiz2MtuyxDS9w0nsZPu7x1U4WLf-o7UpvWUS7lsogWld0oEY7XQzJALcPYbWOkBR7HWWAMhYAXYlyY8n9qrCmOJ4piZnYxCAXeKCIoSMKRqBTj3XhYnVpEMyhBlSGMOIqjMeFfj6tfg',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuBlxZPVEVD1mxxzSZdEi4BJWGaReLt2nUM0BlRd0ciE9xX_2LbFrHuzfuASq1-251dAMXF0G8Zg6kRkBerVpFr6hw4q1Gzq6HpLM1tFMpHJAqAsz-Todsmf8LsL-2JflyxKtHk4qW4OWKLRslZllCCaY4Wa2K2lWVNkBCX59DsmZTm5wUP1XnCnvQPTpiRii9UaKWFtG0rj_D7kjVfcHNiIGarqZ8aUIsHOPZwFv8Gab9ELRS0MYHbUtw',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCl8EBGO33ADQJB0OfA-Q9Q23hCoRldVZ9qNPf1NKwWugmHX2_gxLIDvhRxdPh9yBQvAoVsrmNlPU5oWnFicxFgVjsjdG1MwJUfgh7yGClnhfHFlGgDHj1UZbpG3JC1AJz813lh6C_EQ-u9vbgCidfmVvIgbYm3dnHgBhO6-_2sKz_cqoTSTQcqEcJPc3lItCZbf85T1jiJvG-QlwyG6tZ5brS82fAjdYgDQYELaDF4sOfefpSWKBx9pg',
    'https://lh3.googleusercontent.com/aida-public/AB6AXuBuFmBnuH11MLMra2PMgYnkqDxHK_9DisbPslZ_djAzLGjP1Rr9LYCCGIRpVsAdKMesPhcOElbRUQ3B8jBnqGxUxpCMudwWgl5AGmA-OkPZ2HdegLck0azjFI4vC_yQk1HAh2ThRr1PUtGxlCDEpY1IZRQITJB21ZPnH5Qb2gCiXgx0hK9akFJ26ryR0Wc6tJ2_vqOUXmZmgk8G8xVuvEw1UVZy-Ajv2yo8Hardc8N7gkvg_wM0hs7lGw',
  ]

  return (
    <PublicLayout>
      <Modal
        open={isModeChooserOpen}
        onCancel={() => setIsModeChooserOpen(false)}
        footer={null}
        centered
        width={620}
        title={<span className="font-headline-lg-mobile text-xl">Bạn muốn chụp như thế nào?</span>}
      >
        <p className="mb-5 text-sm text-on-surface-variant">Chọn cách bắt đầu buổi chụp của bạn.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handleSelectCaptureMode('solo')}
            className="group flex min-h-40 flex-col items-start justify-between rounded-xl border border-sky-200 bg-sky-50 p-5 text-left transition hover:border-sky-400 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
          >
            <span className="material-symbols-outlined text-3xl text-sky-700">photo_camera</span>
            <span>
              <span className="block text-lg font-semibold text-slate-900">Chụp đơn</span>
              <span className="mt-1 block text-sm text-slate-600">Tự chọn khung và phong cách ảnh.</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectCaptureMode('group')}
            className="group flex min-h-40 flex-col items-start justify-between rounded-xl border border-pink-200 bg-pink-50 p-5 text-left transition hover:border-pink-400 hover:bg-pink-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500"
          >
            <span className="material-symbols-outlined text-3xl text-pink-700">groups</span>
            <span>
              <span className="block text-lg font-semibold text-slate-900">Chụp nhóm</span>
              <span className="mt-1 block text-sm text-slate-600">Tạo phòng và mời mọi người tham gia.</span>
            </span>
          </button>
        </div>
      </Modal>

      <Modal
        open={isQrScannerOpen}
        onCancel={() => setIsQrScannerOpen(false)}
        footer={null}
        centered
        forceRender
        width="min(560px, calc(100vw - 24px))"
        title="Quét mã QR vào phòng"
        className="home-qr-modal"
      >
        <div className="flex flex-col gap-4">
          <div className="home-qr-camera relative overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              aria-label="Hình ảnh camera để quét mã QR"
              autoPlay
              muted
              playsInline
              onPlaying={() => setIsScannerStarting(false)}
              className="aspect-[4/3] w-full object-cover"
            />
            {isScannerStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-sm font-medium text-white">
                Đang mở camera...
              </div>
            )}
            {!isScannerStarting && !scannerError && (
              <div aria-hidden="true" className="home-qr-frame">
                <span />
              </div>
            )}
          </div>
          <p className="text-center text-sm text-on-surface-variant">
            Đưa mã QR phòng chụp vào giữa khung hình. Camera chỉ bật sau khi bạn mở chức năng này.
          </p>
          {scannerError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {scannerError}
            </p>
          )}
          <div className="flex gap-3">
            {scannerError && (
              <button
                type="button"
                onClick={retryQrScanner}
                className="min-h-11 flex-1 rounded-full border border-sky-200 bg-sky-50 px-4 font-semibold text-sky-800 transition hover:bg-sky-100"
              >
                Thử lại
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsQrScannerOpen(false)}
              className="min-h-11 flex-1 rounded-full bg-sky-700 px-4 font-semibold text-white transition hover:bg-sky-800"
            >
              Đóng camera
            </button>
          </div>
        </div>
      </Modal>

      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <span className="material-symbols-outlined absolute top-[20%] left-[10%] text-secondary/50" style={{ fontSize: '48px', fontVariationSettings: "'FILL' 1" }}>flare</span>
        <span className="material-symbols-outlined absolute top-[60%] right-[15%] text-primary-fixed-dim/60" style={{ fontSize: '64px', fontVariationSettings: "'FILL' 1" }}>flare</span>
        <span className="material-symbols-outlined absolute bottom-[20%] left-[25%] text-secondary-fixed-dim/40" style={{ fontSize: '32px', fontVariationSettings: "'FILL' 1" }}>flare</span>
      </div>

      <main className="flex-grow flex flex-col items-center justify-start pt-32 pb-16 w-full max-w-container-max mx-auto z-10 relative">
        <section id="hero-section" className="home-welcome text-center mb-12 flex flex-col items-center px-4 md:px-margin-desktop">
          <h1 className="home-welcome-title">
            Chào mừng đến với <span>KHBooth</span>
          </h1>
          <p className="home-welcome-copy">
            Mỗi người một phong cách, mỗi người một gu. Nên cứ tự tin khoe cá tính thông qua các bức ảnh mà mình đã tạo ra. Và cùng nhau tạo ra thật nhiều khung ảnh mang nhiều ý nghĩa và tình cảm nhé.
          </p>
          <button onClick={handleStartShooting} className="home-start-button btn-glossy group relative overflow-hidden rounded-full py-5 flex items-center gap-4 transition-transform hover:scale-105 active:scale-95 cursor-pointer border border-white/50 shadow-xl">
            <div className="absolute inset-0 bg-gradient-to-b from-white/40 to-transparent h-1/2 rounded-t-full pointer-events-none" />
            <span aria-hidden="true" className="material-symbols-outlined text-white text-[32px] md:text-[40px]" style={{ fontVariationSettings: "'FILL' 1" }}>camera</span>
            <span className="font-headline-lg text-white text-2xl md:text-headline-lg tracking-tight">BẮT ĐẦU CHỤP</span>
          </button>
        </section>

        <form onSubmit={handleJoinSession} className="home-session-form bg-surface-container/60 backdrop-blur-2xl rounded-2xl p-6 border-2 border-white/50 shadow-[4px_0_15px_rgba(0,0,0,0.05)] flex flex-col gap-4 mb-16 relative">
          <div className="absolute top-0 left-0 right-0 h-6 bg-gradient-to-r from-white/40 to-surface-variant/20 rounded-t-xl border-b border-white/30 flex items-center px-3 gap-2"><div className="w-2.5 h-2.5 rounded-full bg-outline-variant" /><div className="w-2.5 h-2.5 rounded-full bg-outline-variant" /></div>
          <label className="font-label-mono text-label-mono text-on-surface-variant uppercase mt-4 tracking-widest pl-2">Join a Session</label>
          <div className="home-session-code-entry flex gap-2"><input value={sessionCode} onChange={(event) => setSessionCode(event.target.value)} className="min-w-0 flex-1 bg-surface-container-low border-none rounded-full py-3 px-6 text-on-surface outline-none" placeholder="Nhập Mã Phòng Chụp" type="text" /><button type="submit" className="bg-gradient-to-r from-secondary-fixed to-secondary-fixed-dim text-on-secondary-container font-headline-lg-mobile px-6 py-3 rounded-full border border-white/50 whitespace-nowrap">Tham Gia</button></div>
          <button
            type="button"
            onClick={openQrScanner}
            className="home-qr-scan md:hidden flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-white/70 bg-white/55 px-5 py-3 font-semibold text-secondary shadow-sm backdrop-blur transition hover:bg-white/80 active:scale-[0.99]"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-xl">qr_code_scanner</span>
            Quét mã QR để vào phòng
          </button>
        </form>

        <div className="home-film-strip w-full film-strip-container mt-4 mb-28 px-4"><div className="film-strip-inner w-full max-w-4xl mx-auto py-8">
          {photos.map((photo, index) => <div key={photo} className={`film-card bg-white p-3 pb-10 shadow-2xl border border-surface-variant rounded-sm flex-shrink-0 ${index === 2 ? 'w-48 md:w-56 mt-[-40px]' : 'w-44 md:w-48'} ${index === 1 || index === 3 ? 'mt-[-20px]' : ''}`}><div className={`${index === 2 ? 'h-60 md:h-64' : 'h-52 md:h-56'} w-full bg-cover bg-center bg-surface-container-highest`} style={{ backgroundImage: `url('${photo}')` }} /></div>)}
        </div></div>

        <section id="features-section" className="w-full px-4 md:px-margin-desktop mb-28 flex flex-col items-center"><h2 className="font-display-bubble text-3xl md:text-display-bubble text-secondary drop-shadow-md mb-12 text-center">TÍNH NĂNG NỔI BẬT</h2><div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-5xl">
          {[['auto_awesome', 'AI Filter Magic', 'Biến hình phong cách Y2K với các bộ lọc AI siêu thực, chuẩn vibe năm 2000s.'], ['groups', 'Real-time Group', 'Chụp cùng bạn bè trong phòng ảo theo thời gian thực, tương tác cực vui.'], ['download', 'Instant Download', 'Tải ảnh cực nhanh với độ phân giải cao, sẵn sàng khoe lên mạng xã hội.']].map(([icon, title, text]) => <article key={title} className="silver-card rounded-2xl p-8 flex flex-col items-center text-center gap-4"><div className="w-16 h-16 rounded-full bg-gradient-to-tr from-secondary-fixed to-primary-fixed flex items-center justify-center shadow-inner border border-white"><span className="material-symbols-outlined text-secondary text-3xl">{icon}</span></div><h3 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">{title}</h3><p className="text-on-surface-variant">{text}</p></article>)}
        </div></section>

        <section id="how-it-works-section" className="w-full px-4 md:px-margin-desktop mb-24 flex flex-col items-center"><h2 className="font-display-bubble text-3xl md:text-display-bubble text-on-surface drop-shadow-sm mb-16 text-center">CÁCH HOẠT ĐỘNG</h2><div className="flex flex-col md:flex-row gap-12 w-full max-w-4xl relative">
          {['Chọn Chế Độ', 'Chỉnh Style', 'Nhận Ảnh Xịn'].map((title, index) => <div key={title} className="flex-1 flex flex-col items-center text-center z-10"><div className="w-20 h-20 bg-primary rounded-full flex items-center justify-center text-white font-display-bubble text-3xl shadow-lg border-4 border-surface mb-6">{index + 1}</div><h3 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-2">{title}</h3><p className="text-on-surface-variant">{['Tạo phòng chụp đơn hoặc mời bạn bè tham gia cùng lúc.', 'Áp dụng các filter Y2K cực chất và tùy chỉnh sticker.', 'Lưu ảnh về máy nhanh chóng và khoe với mọi người.'][index]}</p></div>)}
        </div></section>
      </main>
    </PublicLayout>
  )
}

export default HomePage
