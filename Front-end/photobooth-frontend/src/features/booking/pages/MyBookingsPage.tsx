import React, { useEffect, useState } from 'react'
import { message, Modal, Input, Spin } from 'antd'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Download, ExternalLink, Film, FolderOpen, Image as ImageIcon, Loader2, Video } from 'lucide-react'
import { useAuthStore } from '@/shared/stores/auth.store'
import {
  formatCurrency,
  isEnglishLang,
  localizeBookingAddOnSummary,
  localizeBookingEventType,
} from '@/shared/i18n/backend-i18n'
import { bookingApi, type BankTransferInfo, type BookingResponse, type BookingSessionItem } from '@/features/booking/api/booking.api'
import { getBookingSessionResults } from '@/features/capture-studio/api/capture.api'
import { ZaloPayPaymentModal } from '@/features/booking/components/ZaloPayPaymentModal'

export const MyBookingsPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const dateLocale = isEn ? 'en-US' : 'vi-VN'
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()

  const [bookings, setBookings] = useState<BookingResponse[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  // State cho Modal Thanh toán lại
  const [payModalOpen, setPayModalOpen] = useState<boolean>(false)
  const [selectedBooking, setSelectedBooking] = useState<BookingResponse | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string>('')
  const [qrCodeUrl, setQrCodeUrl] = useState<string | undefined>()
  const [expiresAt, setExpiresAt] = useState<string>('')
  const [paymentMeta, setPaymentMeta] = useState<{
    qrType?: 'image_url' | 'raw_text'
    paymentProvider?: 'sepay' | 'zalopay'
    paymentAmount?: number
    originalAmount?: number
    isTestAmountOverride?: boolean
    orderCode?: string
    bankInfo?: BankTransferInfo | null
  }>({})

  // State cho Modal Hủy đơn
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false)
  const [cancelingBookingId, setCancelingBookingId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState<string>('')
  const [canceling, setCanceling] = useState<boolean>(false)

  // State cho Modal Xem Album ảnh của booking
  const [albumBooking, setAlbumBooking] = useState<BookingResponse | null>(null)
  const [albumSessions, setAlbumSessions] = useState<BookingSessionItem[]>([])
  const [albumLoading, setAlbumLoading] = useState<boolean>(false)

  const fetchBookings = async () => {
    try {
      setLoading(true)
      const res = await bookingApi.getMyBookings()
      setBookings(res.data || [])
    } catch {
      message.error(t('myBookings.toast.loadError'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login?redirect=/my-bookings')
      return
    }
    fetchBookings()
  }, [isAuthenticated])

  // Polling nhẹ nếu khách có đơn đang đồng bộ Google Drive (PENDING / UPLOADING)
  useEffect(() => {
    const hasPendingDrive = bookings.some(
      (b) => b.drive_export?.status === 'PENDING' || b.drive_export?.status === 'UPLOADING',
    )
    if (!hasPendingDrive) return

    const timer = window.setInterval(() => {
      void bookingApi
        .getMyBookings()
        .then((res) => setBookings(res.data || []))
        .catch(() => undefined)
    }, 4000)

    return () => window.clearInterval(timer)
  }, [bookings])

  const handleOpenAlbumModal = async (booking: BookingResponse) => {
    setAlbumBooking(booking)
    setAlbumSessions([])
    setAlbumLoading(true)
    try {
      const list = await getBookingSessionResults(booking.id)
      setAlbumSessions(Array.isArray(list) ? list : [])
    } catch {
      message.error(t('myBookings.toast.albumError'))
    } finally {
      setAlbumLoading(false)
    }
  }

  // Lọc theo status tab
  const filteredBookings = bookings.filter((b) => {
    if (statusFilter === 'all') return true
    return b.status === statusFilter
  })

  // Mở thanh toán lại SePay / VietQR
  const handlePayNow = async (booking: BookingResponse) => {
    try {
      setSelectedBooking(booking)
      const res = await bookingApi.recreatePaymentUrl(booking.id)
      setPaymentUrl(res.payment_url)
      setQrCodeUrl(res.qr_code_url)
      setExpiresAt(res.expires_at)
      setPaymentMeta({
        qrType: res.qr_type,
        paymentProvider: res.payment_provider,
        paymentAmount: res.payment_amount,
        originalAmount: res.original_amount,
        isTestAmountOverride: res.is_test_amount_override,
        orderCode: res.order_code,
        bankInfo: res.bank_info || null,
      })
      setPayModalOpen(true)
    } catch (err: any) {
      message.error(err.response?.data?.message || t('myBookings.toast.payLinkError'))
    }
  }

  // Mở popup xác nhận hủy
  const handleOpenCancel = (bookingId: string) => {
    setCancelingBookingId(bookingId)
    setCancelReason('')
    setCancelModalOpen(true)
  }

  // Thực thi hủy
  const handleConfirmCancel = async () => {
    if (!cancelingBookingId) return
    if (!cancelReason.trim()) {
      message.warning(t('myBookings.toast.reasonRequired'))
      return
    }

    try {
      setCanceling(true)
      await bookingApi.cancelBooking(cancelingBookingId, cancelReason)
      message.success(t('myBookings.toast.cancelSuccess'))
      setCancelModalOpen(false)
      fetchBookings()
    } catch (err: any) {
      message.error(err.response?.data?.message || t('myBookings.toast.cancelError'))
    } finally {
      setCanceling(false)
    }
  }

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">{t('myBookings.status.confirmed')}</span>
      case 'pending_payment':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">{t('myBookings.status.pending_payment')}</span>
      case 'in_progress':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200 animate-pulse">{t('myBookings.status.in_progress')}</span>
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">{t('myBookings.status.completed')}</span>
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">{t('myBookings.status.cancelled')}</span>
      case 'expired':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-500 border border-gray-200">{t('myBookings.status.expired')}</span>
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-600">{status}</span>
    }
  }

  return (
    <div className="bg-[#FAF9FB] min-h-screen text-gray-800 font-body pt-24 pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black font-headline text-gray-900">
              {t('myBookings.title')}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              {t('myBookings.subtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/booking')}
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold rounded-2xl shadow-sm hover:shadow-md transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer border-0 w-fit"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>{t('myBookings.newBookingBtn')}</span>
          </button>
        </div>

        {/* Status Filters */}
        <div className="bg-white rounded-2xl p-2 border border-gray-100 shadow-sm mb-6 flex overflow-x-auto gap-1 text-xs font-semibold">
          {[
            { key: 'all', label: t('myBookings.tabs.all') },
            { key: 'pending_payment', label: t('myBookings.tabs.pending_payment') },
            { key: 'confirmed', label: t('myBookings.tabs.confirmed') },
            { key: 'in_progress', label: t('myBookings.tabs.in_progress') },
            { key: 'completed', label: t('myBookings.tabs.completed') },
            { key: 'cancelled', label: t('myBookings.tabs.cancelled') },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap cursor-pointer border-0 ${
                statusFilter === tab.key
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Booking Cards List */}
        {loading ? (
          <div className="py-20 text-center">
            <Spin size="large" />
            <p className="text-xs text-gray-400 mt-3">{t('myBookings.loading')}</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 shadow-sm">
            <div className="w-16 h-16 bg-purple-50 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="material-symbols-outlined text-3xl">event_busy</span>
            </div>
            <h3 className="font-bold text-base text-gray-800 mb-1">{t('myBookings.emptyTitle')}</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mb-5">
              {t('myBookings.emptyDesc')}
            </p>
            <button
              type="button"
              onClick={() => navigate('/booking')}
              className="px-5 py-2.5 bg-purple-600 text-white font-bold rounded-2xl shadow-sm hover:bg-purple-700 text-xs cursor-pointer border-0"
            >
              {t('myBookings.emptyCta')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((b) => {
              const start = new Date(b.start_at)
              const end = new Date(b.end_at)
              const isHoldValid = b.status === 'pending_payment' && new Date(b.expires_at).getTime() > Date.now()

              return (
                <div
                  key={b.id}
                  className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">📸</span>
                      <div>
                        <h3 className="font-bold text-sm text-gray-900 font-headline">{localizeBookingEventType(b.event_type, isEn)}</h3>
                        <p className="text-[11px] text-gray-400 font-mono">{t('myBookings.orderCode', { code: b.id.slice(0, 8).toUpperCase() })}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderStatusBadge(b.status)}
                      {b.album_delivered_at && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-50 text-pink-700 border border-pink-200">
                          {t('myBookings.driveDelivered')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 text-xs">
                    <div className="space-y-1.5 text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-sm text-purple-600">calendar_today</span>
                        <span><b>{t('myBookings.timeLabel')}</b> {start.toLocaleDateString(dateLocale)} ({start.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })} - {end.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })})</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="material-symbols-outlined text-sm text-purple-600 shrink-0">location_on</span>
                        <span><b>{t('myBookings.locationLabel')}</b> {b.address}</span>
                      </div>
                      {b.add_on && (
                        <div className="flex items-start gap-1.5">
                          <span className="material-symbols-outlined text-sm text-purple-600 shrink-0">style</span>
                          <span className="text-gray-500"><b>{t('myBookings.detailsLabel')}</b> {localizeBookingAddOnSummary(b.add_on, isEn)}</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 text-gray-600 sm:text-right">
                      <div className="text-[11px] text-gray-400">{t('myBookings.estimatedTotal')}</div>
                      <div className="text-xl font-black font-headline text-purple-700">
                        {formatCurrency(b.total, isEn)}
                      </div>
                      {b.payment && (
                        <div className="text-[11px]">
                          {t('myBookings.paymentLabel')} <b className="text-[#0068FF]">SePay / VietQR</b> ({b.payment.status === 'paid' ? t('myBookings.paid') : t('myBookings.unpaid')})
                        </div>
                      )}
                      {b.refund && (
                        <div className="text-[11px] text-rose-600 font-medium">
                          {t('myBookings.refundInfo', {
                            amount: new Intl.NumberFormat(isEn ? 'en-US' : 'vi-VN').format(b.refund.amount),
                            status: b.refund.status === 'processed' ? t('myBookings.refundProcessed') : t('myBookings.refundPending'),
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-gray-400">
                      {t('myBookings.createdAt', { time: new Date(b.created_at).toLocaleString(dateLocale) })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Link Google Drive hoặc trạng thái đồng bộ Drive */}
                      {b.drive_export?.driveFolderUrl && (
                        <a
                          href={b.drive_export.driveFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{t('myBookings.openDriveBtn')}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {(b.drive_export?.status === 'PENDING' ||
                        b.drive_export?.status === 'UPLOADING') && (
                        <span className="px-3 py-1.5 bg-sky-50 text-sky-700 border border-sky-200 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{t('myBookings.syncingDrive')}</span>
                        </span>
                      )}

                      {/* Nút xem bộ ảnh đã chụp trên web */}
                      {(b.sessions_count || 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleOpenAlbumModal(b)}
                          className="px-3.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>{t('myBookings.viewAlbumBtn', { count: b.sessions_count })}</span>
                        </button>
                      )}

                      {/* Nút thanh toán lại nếu đang pending */}
                      {isHoldValid && (
                        <button
                          type="button"
                          onClick={() => handlePayNow(b)}
                          className="px-3.5 py-1.5 bg-[#0068FF] hover:bg-[#0052cc] text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-sm cursor-pointer border-0 transition-colors"
                        >
                          <span>{t('myBookings.payNowBtn')}</span>
                          <span className="material-symbols-outlined text-sm">payments</span>
                        </button>
                      )}

                      {/* Nút hủy đơn nếu confirmed */}
                      {b.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleOpenCancel(b.id)}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-rose-50 hover:text-rose-600 text-gray-600 font-medium rounded-xl text-xs cursor-pointer border-0 transition-colors"
                        >
                          {t('myBookings.cancelBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Xem Album ảnh sự kiện */}
      <Modal
        open={Boolean(albumBooking)}
        onCancel={() => setAlbumBooking(null)}
        footer={null}
        width={820}
        centered
        title={
          albumBooking
            ? t('myBookings.albumModal.titleWithBooking', { eventType: localizeBookingEventType(albumBooking.event_type, isEn), code: albumBooking.id.slice(0, 8).toUpperCase() })
            : t('myBookings.albumModal.titleDefault')
        }
      >
        {albumBooking && (
          <div className="space-y-4 pt-2">
            {albumBooking.drive_export?.driveFolderUrl && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-emerald-900">
                  <div className="font-bold">{t('myBookings.albumModal.driveReadyTitle')}</div>
                  <div className="text-emerald-700 mt-0.5">
                    {t('myBookings.albumModal.driveReadyDesc')}
                  </div>
                </div>
                <a
                  href={albumBooking.drive_export.driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex-shrink-0"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>{t('myBookings.albumModal.openDriveFolderBtn')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {albumLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="aspect-[3/4] rounded-2xl bg-gray-100 animate-pulse" />
                ))}
              </div>
            ) : albumSessions.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-500">
                {t('myBookings.albumModal.empty')}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto pr-1">
                {albumSessions.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{ animationDelay: `${Math.min(idx, 12) * 35}ms` }}
                    className="animate-booth-card rounded-2xl overflow-hidden border border-gray-200 bg-slate-900 flex flex-col"
                  >
                    <div className="relative aspect-[3/4] p-2 flex items-center justify-center">
                      {item.photo?.processed_file_url ? (
                        <img
                          src={item.photo.processed_file_url}
                          alt={t('myBookings.albumModal.imgAlt')}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain rounded-lg"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">{t('myBookings.albumModal.noImg')}</span>
                      )}
                    </div>
                    <div className="bg-white p-2.5 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        {item.photo?.processed_file_url && (
                          <a
                            href={item.photo.processed_file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-50 text-purple-700 font-bold hover:bg-purple-100"
                          >
                            <Download className="w-3 h-3" /> {t('myBookings.albumModal.downloadPhoto')}
                          </a>
                        )}
                        {item.gif?.image_url && (
                          <a
                            href={item.gif.image_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-fuchsia-50 text-fuchsia-700 font-bold hover:bg-fuchsia-100"
                          >
                            <Film className="w-3 h-3" /> {t('myBookings.albumModal.downloadGif')}
                          </a>
                        )}
                        {item.recording?.file_url && (
                          <a
                            href={item.recording.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold hover:bg-sky-100"
                          >
                            <Video className="w-3 h-3" /> {t('myBookings.albumModal.downloadVideo')}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Thanh toán SePay / VietQR */}
      <ZaloPayPaymentModal
        open={payModalOpen}
        onClose={() => {
          setPayModalOpen(false)
          fetchBookings()
        }}
        booking={selectedBooking}
        paymentUrl={paymentUrl}
        qrCodeUrl={qrCodeUrl}
        qrType={paymentMeta.qrType}
        paymentProvider={paymentMeta.paymentProvider}
        paymentAmount={paymentMeta.paymentAmount}
        originalAmount={paymentMeta.originalAmount}
        isTestAmountOverride={paymentMeta.isTestAmountOverride}
        orderCode={paymentMeta.orderCode}
        bankInfo={paymentMeta.bankInfo}
        expiresAt={expiresAt}
      />

      {/* Modal Xác nhận Hủy lịch */}
      <Modal
        open={cancelModalOpen}
        onCancel={() => setCancelModalOpen(false)}
        onOk={handleConfirmCancel}
        confirmLoading={canceling}
        title={t('myBookings.cancelModal.title')}
        okText={t('myBookings.cancelModal.okText')}
        cancelText={t('myBookings.cancelModal.cancelText')}
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3 py-2 text-xs text-gray-600">
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800">
            <p className="font-bold mb-1">{t('myBookings.cancelModal.policyTitle')}</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>{t('myBookings.cancelModal.policy1')}</li>
              <li>{t('myBookings.cancelModal.policy2')}</li>
              <li>{t('myBookings.cancelModal.policy3')}</li>
            </ul>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              {t('myBookings.cancelModal.reasonLabel')}
            </label>
            <Input.TextArea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder={t('myBookings.cancelModal.reasonPlaceholder')}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default MyBookingsPage
