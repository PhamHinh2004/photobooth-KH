import React, { useEffect, useState } from 'react'
import { Modal, Button, Spin, message } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatCurrency, isEnglishLang, localizeBookingEventType } from '@/shared/i18n/backend-i18n'
import { bookingApi, type BankTransferInfo, type BookingResponse } from '@/features/booking/api/booking.api'

export interface ZaloPayPaymentModalProps {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
  booking: BookingResponse | null
  paymentUrl: string
  qrCodeUrl?: string
  qrType?: 'image_url' | 'raw_text'
  paymentProvider?: 'sepay' | 'zalopay'
  paymentAmount?: number
  originalAmount?: number
  isTestAmountOverride?: boolean
  orderCode?: string
  bankInfo?: BankTransferInfo | null
  expiresAt: string
}

export const ZaloPayPaymentModal: React.FC<ZaloPayPaymentModalProps> = ({
  open,
  onClose,
  onSuccess,
  booking,
  paymentUrl,
  qrCodeUrl,
  qrType,
  paymentProvider,
  paymentAmount,
  originalAmount,
  isTestAmountOverride,
  orderCode,
  bankInfo,
  expiresAt,
}) => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const navigate = useNavigate()
  const [timeLeft, setTimeLeft] = useState<number>(0)
  const [checking, setChecking] = useState<boolean>(false)
  const [simulating, setSimulating] = useState<boolean>(false)

  const isConfirmed = booking?.status === 'confirmed'
  const isSePay =
    paymentProvider === 'sepay' ||
    qrType === 'image_url' ||
    Boolean(bankInfo) ||
    Boolean(qrCodeUrl && qrCodeUrl.includes('qr.sepay.vn'))

  const payableAmount =
    bankInfo?.amount ?? paymentAmount ?? booking?.payment?.amount ?? booking?.total ?? 0
  const originalBookingTotal = originalAmount ?? booking?.total ?? payableAmount
  const showTestAmountNotice =
    Boolean(isTestAmountOverride) ||
    (isSePay && payableAmount > 0 && originalBookingTotal > payableAmount)
  const transferContent =
    bankInfo?.transfer_content || orderCode || booking?.payment?.payment_link_id || ''

  const handleCopyText = async (label: string, value: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      message.success(t('bookingFull.paymentModal.copySuccess', { label }))
    } catch {
      message.warning(t('bookingFull.paymentModal.copyFail'))
    }
  }

  // Đếm ngược thời gian giữ chỗ 15 phút (nếu chưa confirmed)
  useEffect(() => {
    if (!open || !expiresAt || isConfirmed) return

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
  }, [open, expiresAt, isConfirmed])

  // Polling tự động kiểm tra trạng thái thanh toán từ Backend Webhook
  useEffect(() => {
    if (!open || !booking?.id || isConfirmed) return

    const interval = setInterval(async () => {
      try {
        const updated = await bookingApi.getBookingDetail(booking.id)
        if (updated.status === 'confirmed') {
          clearInterval(interval)
          message.success(
            isSePay
              ? t('bookingFull.paymentModal.pollConfirmedSepay')
              : t('bookingFull.paymentModal.pollConfirmedZalo'),
          )
          onClose()
          onSuccess?.()
          navigate('/my-bookings')
        }
      } catch {
        // silent polling error
      }
    }, 3000)

    return () => clearInterval(interval)
  }, [open, booking?.id, isConfirmed, isSePay])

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
        message.success(t('bookingFull.paymentModal.checkConfirmed'))
        onClose()
        onSuccess?.()
        navigate('/my-bookings')
      } else {
        message.info(
          isSePay
            ? t('bookingFull.paymentModal.checkPendingSepay')
            : t('bookingFull.paymentModal.checkPendingZalo'),
        )
      }
    } catch {
      message.error(t('bookingFull.paymentModal.checkError'))
    } finally {
      setChecking(false)
    }
  }

  const handleSimulateSuccess = async () => {
    if (!booking?.id) return
    setSimulating(true)
    try {
      const res = await bookingApi.simulateZaloPaySuccess(booking.id)
      if (res.return_code === 1 || res.success) {
        message.success(t('bookingFull.paymentModal.simSuccess'))
        onClose()
        onSuccess?.()
        navigate('/my-bookings')
      } else {
        message.error(t('bookingFull.paymentModal.simFail', { msg: res.return_message || res.message }))
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || t('bookingFull.paymentModal.simError'))
    } finally {
      setSimulating(false)
    }
  }

  const effectivePayUrl = isSePay
    ? ''
    : paymentUrl ||
      (qrCodeUrl && qrCodeUrl.startsWith('http') ? qrCodeUrl : '') ||
      (booking?.id ? `https://qcgateway.zalopay.vn/pay?order=${booking.id}` : '')

  const qrValue =
    bankInfo?.qr_image_url ||
    qrCodeUrl ||
    paymentUrl ||
    effectivePayUrl ||
    (booking?.id ? `https://qcgateway.zalopay.vn/pay?order=${booking.id}` : '')

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={500}
      className="rounded-3xl overflow-hidden font-body"
    >
      <div className="text-center pt-2 pb-4">
        {/* Header Brand */}
        <div className="flex items-center justify-center gap-2.5 mb-2">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-xs shadow-md ${
              isSePay
                ? 'bg-gradient-to-br from-[#0057B8] to-[#00A8E8]'
                : 'bg-[#0068FF]'
            }`}
          >
            {isSePay ? 'QR' : 'ZP'}
          </div>
          <div className="text-left">
            <span className="font-headline font-bold text-lg text-gray-800 block leading-tight">
              {isSePay ? t('bookingFull.paymentModal.headerSepay') : t('bookingFull.paymentModal.headerZalo')}
            </span>
            <span className="text-[11px] text-gray-500 font-medium">
              {isSePay
                ? t('bookingFull.paymentModal.subSepay')
                : t('bookingFull.paymentModal.subZalo')}
            </span>
          </div>
        </div>

        {isConfirmed ? (
          /* TRƯỜNG HỢP ĐÃ XÁC NHẬN THÀNH CÔNG (SANDBOX HOẶC WEBHOOK VỀ) */
          <div className="py-4">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-inner">
              <span className="material-symbols-outlined text-3xl">check_circle</span>
            </div>

            <h3 className="font-bold text-lg text-gray-800 mb-1">
              {t('bookingFull.paymentModal.confirmedTitle')}
            </h3>
            <p className="text-xs text-gray-500 mb-4 px-4 leading-relaxed">
              {t('bookingFull.paymentModal.confirmedDesc')}
            </p>

            {/* Chi tiết đơn */}
            <div className="bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 text-left text-xs space-y-1.5 mb-4">
              <div className="flex justify-between items-center text-gray-600">
                <span>{t('bookingFull.paymentModal.bookingCodeLabel')}</span>
                <span className="font-mono font-bold text-gray-800">{booking?.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between items-center text-gray-600">
                <span>{t('bookingFull.paymentModal.eventTypeLabel')}</span>
                <span className="font-medium text-gray-800">{localizeBookingEventType(booking?.event_type, isEn)}</span>
              </div>
              <div className="flex justify-between items-center text-gray-600">
                <span>{t('bookingFull.paymentModal.statusLabel')}</span>
                <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {t('bookingFull.paymentModal.confirmedBadge')}
                </span>
              </div>
              <div className="border-t border-dashed border-gray-200 pt-1.5 flex justify-between items-center font-bold">
                <span className="text-gray-800">{t('bookingFull.paymentModal.paidAmountLabel')}</span>
                <span className="text-base text-emerald-600 font-headline">
                  {formatCurrency(payableAmount, isEn)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose()
                navigate('/my-bookings')
              }}
              className="w-full py-3 bg-[#0068FF] hover:bg-[#0052cc] text-white font-bold rounded-2xl shadow-md transition-all text-xs cursor-pointer border-0"
            >
              {t('bookingFull.paymentModal.viewBookingsBtn')}
            </button>
          </div>
        ) : (
          /* TRƯỜNG HỢP CHỜ THANH TOÁN (PENDING) */
          <>
            {/* Countdown Alert */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-3 ${
                timeLeft > 180
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200 animate-pulse'
              }`}
            >
              <span className="material-symbols-outlined text-sm">schedule</span>
              <span>
                {t('bookingFull.paymentModal.holdCountdown')} <b className="font-mono text-sm">{formatTime(timeLeft)}</b>
              </span>
            </div>

            {timeLeft <= 0 ? (
              <div className="p-6 bg-rose-50 rounded-2xl border border-rose-200 text-rose-800 mb-4">
                <span className="material-symbols-outlined text-4xl mb-2 text-rose-600">timer_off</span>
                <p className="font-bold text-base mb-1">{t('bookingFull.paymentModal.expiredTitle')}</p>
                <p className="text-xs text-rose-600">
                  {t('bookingFull.paymentModal.expiredDesc')}
                </p>
              </div>
            ) : (
              <>
                {/* Thông báo chế độ kiểm thử 1.000đ ở đợt deploy 1 */}
                {showTestAmountNotice && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl px-3.5 py-2 text-left text-[11px] text-amber-800 mb-3">
                    <b>{t('bookingFull.paymentModal.testModeBold')}</b> {t('bookingFull.paymentModal.testModeMid1')}{' '}
                    <b className="font-mono">{formatCurrency(payableAmount, isEn)}</b> {t('bookingFull.paymentModal.testModeMid2')}{' '}
                    <span className="line-through font-mono">
                      {formatCurrency(originalBookingTotal, isEn)}
                    </span>
                    ).
                  </div>
                )}

                {/* QR Code Container */}
                <div className="bg-gradient-to-b from-blue-50/60 to-indigo-50/40 p-4 rounded-3xl border border-blue-100 shadow-inner inline-block mb-3 relative">
                  {qrValue ? (
                    <div className="p-2.5 bg-white rounded-2xl shadow-sm border border-gray-100">
                      {isSePay ? (
                        <img
                          src={qrValue}
                          alt={t('bookingFull.paymentModal.qrAlt')}
                          className="w-[210px] h-[210px] object-contain rounded-xl mx-auto block"
                        />
                      ) : (
                        <QRCodeSVG value={qrValue} size={170} level="M" />
                      )}
                    </div>
                  ) : (
                    <div className="w-[180px] h-[180px] flex items-center justify-center">
                      <Spin size="large" />
                    </div>
                  )}

                  <p className="text-[11px] text-gray-500 mt-2 font-medium">
                    {isSePay ? (
                      <>
                        {t('bookingFull.paymentModal.scanHintSepayPrefix')}<b>{t('bookingFull.paymentModal.scanHintSepayBold')}</b>{t('bookingFull.paymentModal.scanHintSepaySuffix')}
                      </>
                    ) : (
                      <>
                        {t('bookingFull.paymentModal.scanHintZaloPrefix')}<b>{t('bookingFull.paymentModal.scanHintZaloBold')}</b>{t('bookingFull.paymentModal.scanHintZaloSuffix')}
                      </>
                    )}
                  </p>
                </div>

                {isSePay ? (
                  /* Thông tin chuyển khoản thủ công ACB / SePay có nút Copy */
                  <div className="bg-sky-50/80 border border-sky-200/80 rounded-2xl p-3.5 text-left text-xs mb-3 space-y-2">
                    <div className="font-bold text-sky-900 flex items-center justify-between">
                      <span>{t('bookingFull.paymentModal.manualTransferTitle')}</span>
                      <span className="text-[10px] font-mono bg-white text-sky-700 px-2 py-0.5 rounded-full border border-sky-200">
                        {bankInfo?.bank_code || 'ACB'} • Napas 24/7
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px] text-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">{t('bookingFull.paymentModal.bankLabel')}</span>
                        <span className="font-semibold text-slate-800 text-right">
                          {bankInfo?.bank_name || t('bookingFull.paymentModal.defaultBankName')}
                        </span>
                      </div>

                      {bankInfo?.account_name && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">{t('bookingFull.paymentModal.accountNameLabel')}</span>
                          <span className="font-semibold text-slate-800 text-right">
                            {bankInfo.account_name}
                          </span>
                        </div>
                      )}

                      {bankInfo?.account_number && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">{t('bookingFull.paymentModal.accountNumberLabel')}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 select-all">
                              {bankInfo.account_number}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(t('bookingFull.paymentModal.copyLabelAccount'), bankInfo.account_number)}
                              className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-md cursor-pointer"
                            >
                              {t('bookingFull.paymentModal.copyBtn')}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">{t('bookingFull.paymentModal.transferAmountLabel')}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#0057B8]">
                            {formatCurrency(payableAmount, isEn)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(t('bookingFull.paymentModal.copyLabelAmount'), String(Math.round(payableAmount)))}
                            className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-md cursor-pointer"
                          >
                            {t('bookingFull.paymentModal.copyBtn')}
                          </button>
                        </div>
                      </div>

                      {transferContent && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-200/70">
                          <span className="text-slate-500">{t('bookingFull.paymentModal.transferContentLabel')}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-extrabold text-rose-600 bg-white px-2 py-0.5 rounded border border-rose-200 select-all">
                              {transferContent}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(t('bookingFull.paymentModal.copyLabelContent'), transferContent)}
                              className="px-2 py-0.5 text-[10px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md cursor-pointer"
                            >
                              {t('bookingFull.paymentModal.copyBtn')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <p className="text-[10px] text-sky-800/90 leading-relaxed pt-0.5">
                      {t('bookingFull.paymentModal.keepContentNotePrefix')}<b>{t('bookingFull.paymentModal.keepContentNoteBold')}</b>{t('bookingFull.paymentModal.keepContentNoteSuffix')}
                    </p>
                  </div>
                ) : (
                  /* Hộp hướng dẫn thẻ ATM Test Sandbox tiện lợi (chỉ hiển thị khi chạy ZaloPay Sandbox) */
                  <div className="bg-sky-50/80 border border-sky-200/80 rounded-2xl p-3 text-left text-xs mb-3 shadow-xs">
                    <div className="font-bold text-sky-900 mb-1 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-sky-600">credit_card</span>
                      <span>{t('bookingFull.paymentModal.sandboxCardTitle')}</span>
                    </div>
                    <div className="text-[11px] text-sky-800 space-y-0.5 leading-relaxed">
                      <p>
                        {t('bookingFull.paymentModal.sandboxChooseAtm')}<b>{t('bookingFull.paymentModal.sandboxAtmBold')}</b>{t('bookingFull.paymentModal.sandboxBankText')}<b>NCB</b>
                      </p>
                      <p>
                        {t('bookingFull.paymentModal.sandboxCardNumber')}{' '}
                        <b className="font-mono bg-white px-1.5 py-0.5 rounded border border-sky-200 select-all">
                          9704198526191432198
                        </b>
                      </p>
                      <p>
                        {t('bookingFull.paymentModal.sandboxCardHolder')} <b className="select-all">NGUYEN VAN A</b> | {t('bookingFull.paymentModal.sandboxCardDate')} <b>03/20</b> | OTP:{' '}
                        <b className="font-mono bg-white px-1.5 py-0.5 rounded border border-sky-200">111111</b>
                      </p>
                    </div>
                  </div>
                )}

                {/* Chi tiết đơn */}
                <div className="bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 text-left text-xs space-y-1.5 mb-3.5">
                  <div className="flex justify-between items-center text-gray-600">
                    <span>{t('bookingFull.paymentModal.bookingCodeLabel')}</span>
                    <span className="font-mono font-bold text-gray-800">{booking?.id.slice(0, 8).toUpperCase()}</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-600">
                    <span>{t('bookingFull.paymentModal.eventTypeLabel')}</span>
                    <span className="font-medium text-gray-800">{localizeBookingEventType(booking?.event_type, isEn)}</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-600">
                    <span>{t('bookingFull.paymentModal.contactLabel')}</span>
                    <span className="font-medium text-gray-800">
                      {booking?.contact_name} ({booking?.phone})
                    </span>
                  </div>
                  <div className="border-t border-dashed border-gray-200 pt-1.5 flex justify-between items-center font-bold">
                    <span className="text-gray-800">{t('bookingFull.paymentModal.payableAmountLabel')}</span>
                    <span className="text-base text-[#0068FF] font-headline">
                      {formatCurrency(payableAmount, isEn)}
                    </span>
                  </div>
                </div>

                {/* Các nút hành động */}
                <div className="space-y-2">
                  {!isSePay && effectivePayUrl && (
                    <a
                      href={effectivePayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full py-3 bg-[#0068FF] hover:bg-[#0052cc] text-white font-bold rounded-2xl transition-all shadow-md hover:shadow-lg text-sm text-center no-underline cursor-pointer"
                    >
                      <span className="flex items-center justify-center gap-1.5">
                        <span>{t('bookingFull.paymentModal.openZaloBtn')}</span>
                        <span className="material-symbols-outlined text-base">open_in_new</span>
                      </span>
                    </a>
                  )}

                  <Button
                    type={isSePay ? 'primary' : 'default'}
                    onClick={handleManualCheck}
                    loading={checking}
                    className={`w-full h-10 rounded-2xl font-semibold text-xs ${
                      isSePay
                        ? '!bg-[#0057B8] hover:!bg-[#004494] !border-none'
                        : 'border-gray-200 text-gray-700 hover:border-[#0068FF] hover:text-[#0068FF]'
                    }`}
                  >
                    {isSePay ? t('bookingFull.paymentModal.checkSepayBtn') : t('bookingFull.paymentModal.checkZaloBtn')}
                  </Button>

                  {!isSePay && (
                    /* Nút giả lập thanh toán tức thì cho môi trường Sandbox Test */
                    <button
                      type="button"
                      onClick={handleSimulateSuccess}
                      disabled={simulating}
                      className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer border-0 disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-sm">bolt</span>
                      <span>{simulating ? t('bookingFull.paymentModal.simulatingBtn') : t('bookingFull.paymentModal.simulateBtn')}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

export default ZaloPayPaymentModal
