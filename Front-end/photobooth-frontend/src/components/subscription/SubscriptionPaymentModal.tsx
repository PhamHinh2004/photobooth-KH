import React, { useEffect, useRef, useState } from 'react'
import { Button, Modal, Spin, Tag, message } from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CrownOutlined,
  ExclamationCircleOutlined,
  QrcodeOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { QRCodeSVG } from 'qrcode.react'
import {
  subscriptionApi,
  type CheckoutSubscriptionResponse,
} from '@/api/subscription.api'

interface SubscriptionPaymentModalProps {
  open: boolean
  checkoutData: CheckoutSubscriptionResponse | null
  onClose: () => void
  onActivated: () => void
  onExpired?: () => void
}

const MODE_LABELS: Record<string, { label: string; color: string }> = {
  NEW: { label: 'Đăng ký mới', color: 'blue' },
  EXTEND: { label: 'Gia hạn cộng dồn ngày', color: 'purple' },
  UPGRADE: { label: 'Nâng cấp Proration', color: 'gold' },
}

export const SubscriptionPaymentModal: React.FC<SubscriptionPaymentModalProps> = ({
  open,
  checkoutData,
  onClose,
  onActivated,
  onExpired,
}) => {
  const [timeLeft, setTimeLeft] = useState(0)
  const [checking, setChecking] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [confirmedSubId, setConfirmedSubId] = useState<string | null>(null)
  const [expiredState, setExpiredState] = useState<{ subId: string; reason: string } | null>(null)

  const subId = checkoutData?.subscription?.id
  const confirmed = Boolean(subId && confirmedSubId === subId)
  const expiredReason = subId && expiredState?.subId === subId ? expiredState.reason : null

  const onActivatedRef = useRef(onActivated)
  const onExpiredRef = useRef(onExpired)

  useEffect(() => {
    onActivatedRef.current = onActivated
    onExpiredRef.current = onExpired
  }, [onActivated, onExpired])

  useEffect(() => {
    if (!open || !checkoutData?.expires_at || confirmed) return

    const calcRemaining = () =>
      Math.max(
        0,
        Math.floor((new Date(checkoutData.expires_at).getTime() - Date.now()) / 1000),
      )

    let timer: ReturnType<typeof setInterval> | null = null
    const initTimer = setTimeout(() => {
      const diff = calcRemaining()
      setTimeLeft(diff)
      if (diff <= 0) {
        if (subId) {
          setExpiredState((prev) =>
            prev?.subId === subId
              ? prev
              : {
                  subId,
                  reason:
                    'Đã hết thời gian 15 phút giữ phiên thanh toán. Nếu bạn vừa chuyển khoản xong, hãy bấm "Kiểm tra lại" hoặc đóng để tạo mã QR mới.',
                },
          )
          onExpiredRef.current?.()
        }
        return
      }

      timer = setInterval(() => {
        const nextDiff = calcRemaining()
        setTimeLeft(nextDiff)
        if (nextDiff <= 0) {
          if (timer) clearInterval(timer)
          if (subId) {
            setExpiredState((prev) =>
              prev?.subId === subId
                ? prev
                : {
                    subId,
                    reason:
                      'Đã hết thời gian 15 phút giữ phiên thanh toán. Nếu bạn vừa chuyển khoản xong, hãy bấm "Kiểm tra lại" hoặc đóng để tạo mã QR mới.',
                  },
            )
            onExpiredRef.current?.()
          }
        }
      }, 1000)
    }, 0)

    return () => {
      clearTimeout(initTimer)
      if (timer) clearInterval(timer)
    }
  }, [open, checkoutData?.expires_at, confirmed, subId])

  useEffect(() => {
    if (!open || !subId || confirmed || expiredReason) return

    const poll = setInterval(async () => {
      try {
        const res = await subscriptionApi.getOrderStatus(subId)
        if (res.is_confirmed) {
          clearInterval(poll)
          setConfirmedSubId(subId)
          message.success('Kích hoạt gói thành viên thành công!')
          onActivatedRef.current()
        } else if (
          res.subscription?.status === 'cancelled' ||
          res.subscription?.status === 'expired'
        ) {
          clearInterval(poll)
          setExpiredState({
            subId,
            reason:
              res.subscription?.cancel_reason ||
              'Phiên thanh toán đã bị hủy hoặc hết hạn. Vui lòng tạo mã QR mới.',
          })
          onExpiredRef.current?.()
        }
      } catch {
        // silent polling error
      }
    }, 3000)

    return () => clearInterval(poll)
  }, [open, subId, confirmed, expiredReason])

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const handleManualCheck = async () => {
    if (!subId) return
    setChecking(true)
    try {
      const res = await subscriptionApi.getOrderStatus(subId)
      if (res.is_confirmed) {
        setConfirmedSubId(subId)
        message.success('Thanh toán đã được xác nhận! Gói thành viên đã hoạt động.')
        onActivatedRef.current()
      } else if (
        res.subscription?.status === 'cancelled' ||
        res.subscription?.status === 'expired'
      ) {
        const reason =
          res.subscription?.cancel_reason ||
          'Phiên thanh toán đã bị hủy hoặc hết hạn. Vui lòng đóng và tạo mã mới.'
        setExpiredState({ subId, reason })
        onExpiredRef.current?.()
        message.warning(reason)
      } else {
        message.info(
          isSePay
            ? 'Hệ thống chưa ghi nhận giao dịch chuyển khoản. Nếu bạn vừa chuyển, vui lòng đợi 2–5 giây rồi thử lại.'
            : 'Hệ thống đang chờ Webhook ZaloPay xác nhận giao dịch.',
        )
      }
    } catch {
      message.error('Không thể kiểm tra trạng thái đơn hàng.')
    } finally {
      setChecking(false)
    }
  }

  const handleCopyText = async (label: string, value: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      message.success(`Đã sao chép ${label}`)
    } catch {
      message.warning('Không thể sao chép tự động, vui lòng bôi đen và copy thủ công.')
    }
  }

  const isSePay =
    checkoutData?.payment_provider === 'sepay' ||
    checkoutData?.qr_type === 'image_url' ||
    Boolean(checkoutData?.bank_info) ||
    Boolean(checkoutData?.qr_code_url && checkoutData.qr_code_url.includes('qr.sepay.vn'))

  const handleSimulateWebhook = async () => {
    if (!subId) return
    setSimulating(true)
    try {
      const res = await subscriptionApi.simulateSuccess(subId)
      if (res.success || res.return_code === 1) {
        setConfirmedSubId(subId)
        message.success('Webhook ZaloPay (HMAC key2) đã xác thực & kích hoạt gói thành công!')
        onActivatedRef.current()
      } else {
        message.error(res.return_message || 'Giả lập thất bại')
      }
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi kích hoạt giả lập Webhook')
    } finally {
      setSimulating(false)
    }
  }

  if (!checkoutData) return null

  const {
    pricing,
    subscription,
    qr_code_url,
    payment_url,
    app_trans_id,
    order_code,
    bank_info,
    idempotent_replayed,
  } = checkoutData
  const displayOrderCode = bank_info?.transfer_content || order_code || app_trans_id
  const modeMeta = MODE_LABELS[pricing.mode] || MODE_LABELS.NEW

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={520}
      destroyOnHidden
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-600 to-amber-500 text-white flex items-center justify-center">
            <CrownOutlined />
          </div>
          <div>
            <div className="font-bold text-slate-900 text-base">
              {isSePay
                ? 'Thanh toán Gói Thành Viên qua VietQR (SePay • ACB)'
                : 'Thanh toán Gói Thành Viên qua ZaloPay'}
            </div>
            <div className="text-xs text-slate-400 font-normal">
              Mã GD: <span className="font-mono">{displayOrderCode}</span>
            </div>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pt-2">
        {idempotent_replayed && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2 text-xs text-sky-800 flex items-center gap-2">
            <SafetyCertificateOutlined className="text-sky-600 text-sm" />
            <span>
              <b>Phiên an toàn (Idempotency):</b> Khôi phục lại đúng mã QR đang chờ từ Redis để chống tạo trùng đơn.
            </span>
          </div>
        )}

        {/* Chi tiết khấu trừ & số tiền */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800">{subscription.plan?.name}</span>
            <Tag color={modeMeta.color}>{modeMeta.label}</Tag>
          </div>
          <div className="flex justify-between text-xs text-slate-500">
            <span>Giá niêm yết gói</span>
            <span className="font-mono">{pricing.base_price.toLocaleString('vi-VN')}đ</span>
          </div>
          {pricing.prorated_credit > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 font-semibold">
              <span>Khấu trừ Proration ({pricing.unused_days} ngày còn lại gói cũ)</span>
              <span className="font-mono">-{pricing.prorated_credit.toLocaleString('vi-VN')}đ</span>
            </div>
          )}
          <div className="border-t border-slate-200 pt-2 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-900">Số tiền thanh toán</span>
            <span className="text-xl font-black font-mono text-fuchsia-600">
              {pricing.payable_amount.toLocaleString('vi-VN')}đ
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            Hiệu lực sau kích hoạt đến:{' '}
            <strong className="text-slate-700">
              {new Date(pricing.estimated_period_end).toLocaleDateString('vi-VN')}
            </strong>
          </div>
        </div>

        {/* QR Code */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-5">
          {confirmed ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircleOutlined className="text-5xl text-emerald-500" />
              <div className="text-base font-bold text-emerald-700">
                Gói thành viên đã được kích hoạt!
              </div>
            </div>
          ) : expiredReason ? (
            <div className="py-5 text-center space-y-2.5 max-w-sm">
              <ExclamationCircleOutlined className="text-4xl text-amber-500" />
              <div className="text-base font-bold text-slate-900">
                Phiên thanh toán đã hết hạn hoặc bị hủy
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{expiredReason}</p>
            </div>
          ) : (
            <>
              <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                {qr_code_url ? (
                  isSePay ? (
                    <img
                      src={bank_info?.qr_image_url || qr_code_url}
                      alt="Mã VietQR SePay ACB"
                      className="w-[210px] h-[210px] object-contain rounded-lg block"
                    />
                  ) : (
                    <QRCodeSVG value={qr_code_url} size={184} level="M" />
                  )
                ) : (
                  <Spin />
                )}
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                <QrcodeOutlined className="text-blue-600" />
                <span>
                  {isSePay
                    ? 'Quét mã VietQR bằng bất kỳ ứng dụng Ngân hàng nào (xác nhận tự động 1–2s)'
                    : 'Quét mã bằng ứng dụng ZaloPay hoặc Ngân hàng (Sandbox)'}
                </span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                <ClockCircleOutlined />
                <span>Hết hạn sau: {formatTime(timeLeft)}</span>
              </div>
            </>
          )}
        </div>

        {/* Thông tin chuyển khoản thủ công SePay / ACB */}
        {!confirmed && !expiredReason && isSePay && (
          <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-3.5 text-xs space-y-1.5">
            <div className="font-bold text-sky-900 flex items-center justify-between">
              <span>Thông tin chuyển khoản thủ công</span>
              <span className="text-[10px] font-mono bg-white text-sky-700 px-2 py-0.5 rounded-full border border-sky-200">
                {bank_info?.bank_code || 'ACB'} • Napas 24/7
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Ngân hàng:</span>
              <span className="font-semibold text-slate-800">
                {bank_info?.bank_name || 'ACB - Ngân hàng TMCP Á Châu'}
              </span>
            </div>
            {bank_info?.account_name && (
              <div className="flex justify-between text-slate-600">
                <span>Chủ tài khoản:</span>
                <span className="font-semibold text-slate-800">{bank_info.account_name}</span>
              </div>
            )}
            {bank_info?.account_number && (
              <div className="flex justify-between items-center text-slate-600">
                <span>Số tài khoản:</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-900 select-all">
                    {bank_info.account_number}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('số tài khoản', bank_info.account_number)}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600">
              <span>Số tiền cần chuyển:</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-[#0057B8]">
                  {(bank_info?.amount ?? pricing.payable_amount).toLocaleString('vi-VN')} đ
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'số tiền',
                      String(Math.round(bank_info?.amount ?? pricing.payable_amount)),
                    )
                  }
                  className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center text-slate-600 pt-1 border-t border-sky-200/70">
              <span>Nội dung CK:</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-rose-600 bg-white px-2 py-0.5 rounded border border-rose-200 select-all">
                  {displayOrderCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText('nội dung chuyển khoản', displayOrderCode)}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
            <p className="text-[11px] text-sky-800/90 pt-0.5 leading-relaxed">
              * Giữ nguyên <b>nội dung chuyển khoản</b> để hệ thống tự động kích hoạt gói sau 1–2 giây.
            </p>
          </div>
        )}

        {/* Actions */}
        {!confirmed && (
          <div className="space-y-2.5">
            {expiredReason ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button size="large" loading={checking} onClick={handleManualCheck}>
                  Kiểm tra lại
                </Button>
                <Button
                  type="primary"
                  size="large"
                  onClick={onClose}
                  className="!bg-[#0057B8] hover:!bg-[#004494] !border-none !font-bold"
                >
                  Đóng & tạo mã mới
                </Button>
              </div>
            ) : isSePay ? (
              <Button
                type="primary"
                size="large"
                block
                loading={checking}
                onClick={handleManualCheck}
                className="!bg-[#0057B8] hover:!bg-[#004494] !border-none !font-bold"
              >
                Tôi đã chuyển khoản — Kiểm tra trạng thái
              </Button>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {payment_url && (
                    <Button
                      size="large"
                      onClick={() => window.open(payment_url, '_blank', 'noopener,noreferrer')}
                    >
                      Mở cổng ZaloPay
                    </Button>
                  )}
                  <Button
                    size="large"
                    loading={checking}
                    onClick={handleManualCheck}
                    className={!payment_url ? 'col-span-2' : ''}
                  >
                    Kiểm tra trạng thái
                  </Button>
                </div>

                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<ThunderboltOutlined />}
                  loading={simulating}
                  onClick={handleSimulateWebhook}
                  className="!bg-gradient-to-r !from-emerald-600 !to-teal-600 !border-none !font-bold"
                >
                  Giả lập ZaloPay Webhook Thành Công (Sandbox Demo)
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
