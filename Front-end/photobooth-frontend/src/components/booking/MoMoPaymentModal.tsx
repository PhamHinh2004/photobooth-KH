import React, { useEffect, useState } from 'react'
import { Modal, Button, Spin, message } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import { useNavigate } from 'react-router-dom'
import { bookingApi, type BookingResponse } from '@/api/booking.api'

interface MoMoPaymentModalProps {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
  booking: BookingResponse | null
  paymentUrl: string
  qrCodeUrl?: string
  expiresAt: string
}

export const MoMoPaymentModal: React.FC<MoMoPaymentModalProps> = ({
  open,
  onClose,
  onSuccess,
  booking,
  paymentUrl,
  qrCodeUrl,
  expiresAt,
}) => {
  const navigate = useNavigate()
  const [timeLeft, setTimeLeft] = useState<number>(0)
  const [checking, setChecking] = useState<boolean>(false)

  // Đếm ngược thời gian giữ chỗ 15 phút
  useEffect(() => {
    if (!open || !expiresAt) return

    const calculateDiff = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
      setTimeLeft(diff)
      return diff
    }

    calculateDiff()
    const timer = setInterval(() => {
      const diff = calculateDiff()
      if (diff <= 0) {
        clearInterval(timer)
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [open, expiresAt])

  // Polling kiểm tra trạng thái thanh toán
  useEffect(() => {
    if (!open || !booking?.id || timeLeft <= 0) return

    const interval = setInterval(async () => {
      try {
        const updated = await bookingApi.getBookingDetail(booking.id)
        if (updated.status === 'confirmed') {
          clearInterval(interval)
          message.success('Thanh toán MoMo thành công! Lịch hẹn của bạn đã được xác nhận.')
          onClose()
          onSuccess?.()
          navigate('/my-bookings')
        }
      } catch (err) {
        // silent polling error
      }
    }, 4000)

    return () => clearInterval(interval)
  }, [open, booking?.id, timeLeft])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleManualCheck = async () => {
    if (!booking?.id) return
    setChecking(true)
    try {
      const updated = await bookingApi.getBookingDetail(booking.id)
      if (updated.status === 'confirmed') {
        message.success('Thanh toán thành công! Lịch chụp đã được xác nhận.')
        onClose()
        onSuccess?.()
        navigate('/my-bookings')
      } else {
        message.info('Hệ thống đang chờ tín hiệu từ MoMo. Vui lòng hoàn tất thanh toán trên ứng dụng.')
      }
    } catch {
      message.error('Không thể kiểm tra trạng thái. Vui lòng thử lại sau.')
    } finally {
      setChecking(false)
    }
  }

  const qrValue = qrCodeUrl || paymentUrl

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={460}
      className="rounded-3xl overflow-hidden font-body"
    >
      <div className="text-center pt-2 pb-4">
        {/* Header with MoMo Logo & Badge */}
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-10 h-10 rounded-xl bg-[#A50064] flex items-center justify-center text-white font-extrabold text-xs shadow-md">
            MoMo
          </div>
          <span className="font-headline font-bold text-lg text-gray-800">
            Thanh Toán Qua Ví MoMo
          </span>
        </div>

        {/* Countdown Alert */}
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-4 ${
          timeLeft > 180 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-rose-50 text-rose-700 border border-rose-200 animate-pulse'
        }`}>
          <span className="material-symbols-outlined text-sm">schedule</span>
          <span>Khung giờ được giữ trong: <b className="font-mono text-sm">{formatTime(timeLeft)}</b></span>
        </div>

        {timeLeft <= 0 ? (
          <div className="p-6 bg-rose-50 rounded-2xl border border-rose-200 text-rose-800 mb-4">
            <span className="material-symbols-outlined text-4xl mb-2 text-rose-600">timer_off</span>
            <p className="font-bold text-base mb-1">Thời gian giữ chỗ đã hết hạn!</p>
            <p className="text-xs text-rose-600">Khung giờ đã được nhả ra cho khách khác. Vui lòng tạo lại đơn đặt lịch mới.</p>
          </div>
        ) : (
          <>
            {/* QR Code Container */}
            <div className="bg-gradient-to-b from-pink-50/50 to-purple-50/50 p-6 rounded-3xl border border-pink-100/80 shadow-inner inline-block mb-4 relative">
              {qrValue ? (
                <div className="p-3 bg-white rounded-2xl shadow-sm border border-gray-100">
                  <QRCodeSVG value={qrValue} size={180} level="M" />
                </div>
              ) : (
                <div className="w-[180px] h-[180px] flex items-center justify-center">
                  <Spin size="large" />
                </div>
              )}

              <p className="text-[11px] text-gray-500 mt-3 font-medium">
                Mở ứng dụng <b>MoMo</b> quét mã để thanh toán tức thì
              </p>
            </div>

            {/* Bill Details */}
            <div className="bg-gray-50/80 p-4 rounded-2xl border border-gray-100 text-left text-xs space-y-2 mb-4">
              <div className="flex justify-between items-center text-gray-600">
                <span>Mã đơn đặt lịch:</span>
                <span className="font-mono font-bold text-gray-800">{booking?.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between items-center text-gray-600">
                <span>Loại sự kiện:</span>
                <span className="font-medium text-gray-800">{booking?.event_type}</span>
              </div>
              <div className="flex justify-between items-center text-gray-600">
                <span>Người liên hệ:</span>
                <span className="font-medium text-gray-800">{booking?.contact_name} ({booking?.phone})</span>
              </div>
              <div className="border-t border-dashed border-gray-200 pt-2 flex justify-between items-center font-bold">
                <span className="text-gray-800">Số tiền thanh toán:</span>
                <span className="text-base text-[#A50064] font-headline">
                  {booking?.total.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              {paymentUrl && (
                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full py-3 bg-[#A50064] hover:bg-[#8e0056] text-white font-bold rounded-2xl transition-all shadow-md hover:shadow-lg text-sm text-center"
                >
                  <span className="flex items-center justify-center gap-1.5">
                    <span>Mở Ví MoMo để thanh toán</span>
                    <span className="material-symbols-outlined text-base">open_in_new</span>
                  </span>
                </a>
              )}

              <Button
                onClick={handleManualCheck}
                loading={checking}
                className="w-full h-11 rounded-2xl border-gray-200 text-gray-700 font-medium text-xs hover:border-[#A50064] hover:text-[#A50064]"
              >
                Tôi đã hoàn tất thanh toán
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
