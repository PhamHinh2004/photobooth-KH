import React, { useEffect, useState } from 'react'
import { Button, Modal, Spin, Tag, message } from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CrownOutlined,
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
}) => {
  const [timeLeft, setTimeLeft] = useState(0)
  const [checking, setChecking] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [confirmed, setConfirmed] = useState(false)

  const subId = checkoutData?.subscription?.id

  useEffect(() => {
    setConfirmed(false)
  }, [subId])

  useEffect(() => {
    if (!open || !checkoutData?.expires_at || confirmed) return

    const calc = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(checkoutData.expires_at).getTime() - Date.now()) / 1000),
      )
      setTimeLeft(diff)
      return diff
    }
    calc()

    const timer = setInterval(() => {
      if (calc() <= 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [open, checkoutData?.expires_at, confirmed])

  useEffect(() => {
    if (!open || !subId || confirmed) return

    const poll = setInterval(async () => {
      try {
        const res = await subscriptionApi.getOrderStatus(subId)
        if (res.is_confirmed) {
          clearInterval(poll)
          setConfirmed(true)
          message.success('Kích hoạt gói thành viên thành công!')
          onActivated()
        }
      } catch {
        // silent polling error
      }
    }, 3000)

    return () => clearInterval(poll)
  }, [open, subId, confirmed, onActivated])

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
        setConfirmed(true)
        message.success('Thanh toán đã được xác nhận! Gói thành viên đã hoạt động.')
        onActivated()
      } else {
        message.info('Hệ thống đang chờ Webhook ZaloPay xác nhận giao dịch.')
      }
    } catch {
      message.error('Không thể kiểm tra trạng thái đơn hàng.')
    } finally {
      setChecking(false)
    }
  }

  const handleSimulateWebhook = async () => {
    if (!subId) return
    setSimulating(true)
    try {
      const res = await subscriptionApi.simulateSuccess(subId)
      if (res.success || res.return_code === 1) {
        setConfirmed(true)
        message.success('Webhook ZaloPay (HMAC key2) đã xác thực & kích hoạt gói thành công!')
        onActivated()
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

  const { pricing, subscription, qr_code_url, payment_url, app_trans_id, idempotent_replayed } =
    checkoutData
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
              Thanh toán Gói Thành Viên qua ZaloPay
            </div>
            <div className="text-xs text-slate-400 font-normal">
              Mã GD: <span className="font-mono">{app_trans_id}</span>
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
          ) : (
            <>
              <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                {qr_code_url ? (
                  <QRCodeSVG value={qr_code_url} size={184} level="M" />
                ) : (
                  <Spin />
                )}
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                <QrcodeOutlined className="text-blue-600" />
                <span>Quét mã bằng ứng dụng ZaloPay hoặc Ngân hàng (Sandbox)</span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                <ClockCircleOutlined />
                <span>Hết hạn sau: {formatTime(timeLeft)}</span>
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        {!confirmed && (
          <div className="space-y-2.5">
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
          </div>
        )}
      </div>
    </Modal>
  )
}
