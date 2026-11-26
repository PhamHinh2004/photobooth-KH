import React, { useEffect, useState } from 'react'
import { message, Modal, Input, Spin } from 'antd'
import { useNavigate } from 'react-router-dom'
import { Download, ExternalLink, Film, FolderOpen, Image as ImageIcon, Loader2, Video } from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { bookingApi, type BankTransferInfo, type BookingResponse, type BookingSessionItem } from '@/api/booking.api'
import { getBookingSessionResults } from '@/api/capture.api'
import { ZaloPayPaymentModal } from '@/components/booking/ZaloPayPaymentModal'

export const MyBookingsPage: React.FC = () => {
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
      message.error('Không thể tải danh sách đơn đặt chỗ.')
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
      message.error('Không thể tải danh sách ảnh sự kiện lúc này.')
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
      message.error(err.response?.data?.message || 'Không thể tạo mã thanh toán VietQR.')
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
      message.warning('Vui lòng nhập lý do hủy lịch.')
      return
    }

    try {
      setCanceling(true)
      await bookingApi.cancelBooking(cancelingBookingId, cancelReason)
      message.success('Đã hủy lịch chụp thành công.')
      setCancelModalOpen(false)
      fetchBookings()
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể hủy đơn đặt lịch.')
    } finally {
      setCanceling(false)
    }
  }

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Đã Xác Nhận</span>
      case 'pending_payment':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Chờ Thanh Toán</span>
      case 'in_progress':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200 animate-pulse">Đang Diễn Ra</span>
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">Đã Hoàn Tất</span>
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Đã Hủy</span>
      case 'expired':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-500 border border-gray-200">Quá Hạn</span>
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
              Lịch Hẹn & Đơn Đặt Photobooth
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Quản lý danh sách các sự kiện đã đặt chỗ, theo dõi tiến trình và thanh toán qua ZaloPay / VietQR.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/booking')}
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold rounded-2xl shadow-sm hover:shadow-md transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer border-0 w-fit"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>Đặt Lịch Mới</span>
          </button>
        </div>

        {/* Status Filters */}
        <div className="bg-white rounded-2xl p-2 border border-gray-100 shadow-sm mb-6 flex overflow-x-auto gap-1 text-xs font-semibold">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'pending_payment', label: 'Chờ thanh toán' },
            { key: 'confirmed', label: 'Đã xác nhận' },
            { key: 'in_progress', label: 'Đang diễn ra' },
            { key: 'completed', label: 'Đã hoàn tất' },
            { key: 'cancelled', label: 'Đã hủy' },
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
            <p className="text-xs text-gray-400 mt-3">Đang tải lịch hẹn của bạn...</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 shadow-sm">
            <div className="w-16 h-16 bg-purple-50 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="material-symbols-outlined text-3xl">event_busy</span>
            </div>
            <h3 className="font-bold text-base text-gray-800 mb-1">Chưa có lịch đặt nào</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mb-5">
              Bạn chưa có sự kiện nào trong danh mục này. Hãy lên kế hoạch cho bữa tiệc đáng nhớ tiếp theo cùng KH BOOTH ngay!
            </p>
            <button
              type="button"
              onClick={() => navigate('/booking')}
              className="px-5 py-2.5 bg-purple-600 text-white font-bold rounded-2xl shadow-sm hover:bg-purple-700 text-xs cursor-pointer border-0"
            >
              Khám Phá Bảng Giá & Đặt Lịch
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
                        <h3 className="font-bold text-sm text-gray-900 font-headline">{b.event_type}</h3>
                        <p className="text-[11px] text-gray-400 font-mono">Mã đơn: #{b.id.slice(0, 8).toUpperCase()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderStatusBadge(b.status)}
                      {b.album_delivered_at && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-50 text-pink-700 border border-pink-200">
                          ☁️ Đã giao Album
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 text-xs">
                    <div className="space-y-1.5 text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-sm text-purple-600">calendar_today</span>
                        <span><b>Thời gian:</b> {start.toLocaleDateString('vi-VN')} ({start.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} - {end.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="material-symbols-outlined text-sm text-purple-600 shrink-0">location_on</span>
                        <span><b>Địa điểm:</b> {b.address}</span>
                      </div>
                      {b.add_on && (
                        <div className="flex items-start gap-1.5">
                          <span className="material-symbols-outlined text-sm text-purple-600 shrink-0">style</span>
                          <span className="text-gray-500"><b>Chi tiết:</b> {b.add_on}</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 text-gray-600 sm:text-right">
                      <div className="text-[11px] text-gray-400">Tổng chi phí dự kiến:</div>
                      <div className="text-xl font-black font-headline text-purple-700">
                        {b.total.toLocaleString('vi-VN')} đ
                      </div>
                      {b.payment && (
                        <div className="text-[11px]">
                          Thanh toán: <b className="text-[#0068FF]">SePay / VietQR</b> ({b.payment.status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'})
                        </div>
                      )}
                      {b.refund && (
                        <div className="text-[11px] text-rose-600 font-medium">
                          Yêu cầu hoàn tiền: {b.refund.amount.toLocaleString('vi-VN')}đ ({b.refund.status === 'processed' ? 'Đã xử lý' : 'Đang duyệt'})
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-gray-400">
                      Tạo lúc: {new Date(b.created_at).toLocaleString('vi-VN')}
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
                          <span>Mở Google Drive</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {(b.drive_export?.status === 'PENDING' ||
                        b.drive_export?.status === 'UPLOADING') && (
                        <span className="px-3 py-1.5 bg-sky-50 text-sky-700 border border-sky-200 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang đồng bộ Drive...</span>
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
                          <span>Xem Album ({b.sessions_count})</span>
                        </button>
                      )}

                      {/* Nút thanh toán lại nếu đang pending */}
                      {isHoldValid && (
                        <button
                          type="button"
                          onClick={() => handlePayNow(b)}
                          className="px-3.5 py-1.5 bg-[#0068FF] hover:bg-[#0052cc] text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-sm cursor-pointer border-0 transition-colors"
                        >
                          <span>Thanh toán VietQR ngay</span>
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
                          Hủy lịch chụp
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
            ? `Album sự kiện ${albumBooking.event_type} (#${albumBooking.id.slice(0, 8).toUpperCase()})`
            : 'Album sự kiện'
        }
      >
        {albumBooking && (
          <div className="space-y-4 pt-2">
            {albumBooking.drive_export?.driveFolderUrl && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-emerald-900">
                  <div className="font-bold">Thư mục Google Drive đã sẵn sàng!</div>
                  <div className="text-emerald-700 mt-0.5">
                    Toàn bộ ảnh, Live GIF và video hậu trường đã được đồng bộ lên Google Drive.
                  </div>
                </div>
                <a
                  href={albumBooking.drive_export.driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex-shrink-0"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Mở thư mục Drive</span>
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
                Chưa có ảnh chụp nào được lưu cho đơn đặt lịch này.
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
                          alt="Ảnh sự kiện"
                          loading="lazy"
                          className="max-h-full max-w-full object-contain rounded-lg"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">Không có ảnh</span>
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
                            <Download className="w-3 h-3" /> Ảnh
                          </a>
                        )}
                        {item.gif?.image_url && (
                          <a
                            href={item.gif.image_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-fuchsia-50 text-fuchsia-700 font-bold hover:bg-fuchsia-100"
                          >
                            <Film className="w-3 h-3" /> GIF
                          </a>
                        )}
                        {item.recording?.file_url && (
                          <a
                            href={item.recording.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold hover:bg-sky-100"
                          >
                            <Video className="w-3 h-3" /> Video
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
        title="Xác nhận Hủy Đơn Đặt Chỗ"
        okText="Xác nhận hủy"
        cancelText="Đóng"
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3 py-2 text-xs text-gray-600">
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800">
            <p className="font-bold mb-1">Chính sách hoàn tiền sự kiện:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>Hủy trước &ge; 7 ngày: Hoàn 100% số tiền.</li>
              <li>Hủy từ 3 - 7 ngày: Hoàn 50% số tiền.</li>
              <li>Hủy dưới 3 ngày: Không hoàn tiền.</li>
            </ul>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Lý do bạn muốn hủy lịch chụp: *
            </label>
            <Input.TextArea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="VD: Thay đổi thời gian tổ chức tiệc, sự cố thời tiết..."
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default MyBookingsPage
