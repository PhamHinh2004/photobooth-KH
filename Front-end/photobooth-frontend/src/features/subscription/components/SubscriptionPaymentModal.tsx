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
import { useTranslation } from 'react-i18next'
import { formatCurrency, isEnglishLang, localizeSubscriptionPlan } from '@/shared/i18n/backend-i18n'
import {
  subscriptionApi,
  type CheckoutSubscriptionResponse,
} from '@/features/subscription/api/subscription.api'

interface SubscriptionPaymentModalProps {
  open: boolean
  checkoutData: CheckoutSubscriptionResponse | null
  onClose: () => void
  onActivated: () => void
  onExpired?: () => void
}

const MODE_LABELS: Record<string, { labelKey: string; color: string }> = {
  NEW: { labelKey: 'pricingFull.paymentModal.modes.NEW', color: 'blue' },
  EXTEND: { labelKey: 'pricingFull.paymentModal.modes.EXTEND', color: 'purple' },
  UPGRADE: { labelKey: 'pricingFull.paymentModal.modes.UPGRADE', color: 'gold' },
}

export const SubscriptionPaymentModal: React.FC<SubscriptionPaymentModalProps> = ({
  open,
  checkoutData,
  onClose,
  onActivated,
  onExpired,
}) => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const dateLocale = isEn ? 'en-US' : 'vi-VN'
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
                    t('pricingFull.paymentModal.expiredTimeoutReason'),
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
                      t('pricingFull.paymentModal.expiredTimeoutReason'),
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
          message.success(t('pricingFull.paymentModal.toast.activated'))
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
              t('pricingFull.paymentModal.expiredCancelledReason'),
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
        message.success(t('pricingFull.paymentModal.toast.checkActivated'))
        onActivatedRef.current()
      } else if (
        res.subscription?.status === 'cancelled' ||
        res.subscription?.status === 'expired'
      ) {
        const reason =
          res.subscription?.cancel_reason ||
          t('pricingFull.paymentModal.expiredCheckReason')
        setExpiredState({ subId, reason })
        onExpiredRef.current?.()
        message.warning(reason)
      } else {
        message.info(
          isSePay
            ? t('pricingFull.paymentModal.toast.checkPendingSepay')
            : t('pricingFull.paymentModal.toast.checkPendingZalo'),
        )
      }
    } catch {
      message.error(t('pricingFull.paymentModal.toast.checkError'))
    } finally {
      setChecking(false)
    }
  }

  const handleCopyText = async (label: string, value: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      message.success(t('pricingFull.paymentModal.toast.copySuccess', { label }))
    } catch {
      message.warning(t('pricingFull.paymentModal.toast.copyFail'))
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
        message.success(t('pricingFull.paymentModal.toast.simSuccess'))
        onActivatedRef.current()
      } else {
        message.error(res.return_message || t('pricingFull.paymentModal.toast.simFail'))
      }
    } catch (err: any) {
      message.error(err?.response?.data?.message || t('pricingFull.paymentModal.toast.simError'))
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
                ? t('pricingFull.paymentModal.titleSepay')
                : t('pricingFull.paymentModal.titleZalo')}
            </div>
            <div className="text-xs text-slate-400 font-normal">
              {t('pricingFull.paymentModal.orderCodeLabel')} <span className="font-mono">{displayOrderCode}</span>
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
              <b>{t('pricingFull.paymentModal.idempotentBold')}</b> {t('pricingFull.paymentModal.idempotentDesc')}
            </span>
          </div>
        )}

        {/* Chi tiết khấu trừ & số tiền */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800">
              {subscription.plan ? localizeSubscriptionPlan(subscription.plan, isEn).name : ''}
            </span>
            <Tag color={modeMeta.color}>{t(modeMeta.labelKey)}</Tag>
          </div>
          <div className="flex justify-between text-xs text-slate-500">
            <span>{t('pricingFull.paymentModal.basePriceLabel')}</span>
            <span className="font-mono">{formatCurrency(pricing.base_price, isEn)}</span>
          </div>
          {pricing.prorated_credit > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 font-semibold">
              <span>{t('pricingFull.paymentModal.prorationLabel', { days: pricing.unused_days })}</span>
              <span className="font-mono">-{formatCurrency(pricing.prorated_credit, isEn)}</span>
            </div>
          )}
          <div className="border-t border-slate-200 pt-2 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-900">{t('pricingFull.paymentModal.payableLabel')}</span>
            <span className="text-xl font-black font-mono text-fuchsia-600">
              {formatCurrency(pricing.payable_amount, isEn)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {t('pricingFull.paymentModal.validUntilLabel')}{' '}
            <strong className="text-slate-700">
              {new Date(pricing.estimated_period_end).toLocaleDateString(dateLocale)}
            </strong>
          </div>
        </div>

        {/* QR Code */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-5">
          {confirmed ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircleOutlined className="text-5xl text-emerald-500" />
              <div className="text-base font-bold text-emerald-700">
                {t('pricingFull.paymentModal.activatedTitle')}
              </div>
            </div>
          ) : expiredReason ? (
            <div className="py-5 text-center space-y-2.5 max-w-sm">
              <ExclamationCircleOutlined className="text-4xl text-amber-500" />
              <div className="text-base font-bold text-slate-900">
                {t('pricingFull.paymentModal.expiredTitle')}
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
                      alt={t('pricingFull.paymentModal.qrAlt')}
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
                    ? t('pricingFull.paymentModal.scanHintSepay')
                    : t('pricingFull.paymentModal.scanHintZalo')}
                </span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                <ClockCircleOutlined />
                <span>{t('pricingFull.paymentModal.expiresIn', { time: formatTime(timeLeft) })}</span>
              </div>
            </>
          )}
        </div>

        {/* Thông tin chuyển khoản thủ công SePay / ACB */}
        {!confirmed && !expiredReason && isSePay && (
          <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-3.5 text-xs space-y-1.5">
            <div className="font-bold text-sky-900 flex items-center justify-between">
              <span>{t('pricingFull.paymentModal.manualTransferTitle')}</span>
              <span className="text-[10px] font-mono bg-white text-sky-700 px-2 py-0.5 rounded-full border border-sky-200">
                {bank_info?.bank_code || 'ACB'} • Napas 24/7
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>{t('pricingFull.paymentModal.bankLabel')}</span>
              <span className="font-semibold text-slate-800">
                {bank_info?.bank_name || t('pricingFull.paymentModal.defaultBankName')}
              </span>
            </div>
            {bank_info?.account_name && (
              <div className="flex justify-between text-slate-600">
                <span>{t('pricingFull.paymentModal.accountNameLabel')}</span>
                <span className="font-semibold text-slate-800">{bank_info.account_name}</span>
              </div>
            )}
            {bank_info?.account_number && (
              <div className="flex justify-between items-center text-slate-600">
                <span>{t('pricingFull.paymentModal.accountNumberLabel')}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-900 select-all">
                    {bank_info.account_number}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText(t('pricingFull.paymentModal.copyLabelAccount'), bank_info.account_number)}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded cursor-pointer"
                  >
                    {t('pricingFull.paymentModal.copyBtn')}
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600">
              <span>{t('pricingFull.paymentModal.transferAmountLabel')}</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-[#0057B8]">
                  {formatCurrency(bank_info?.amount ?? pricing.payable_amount, isEn)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      t('pricingFull.paymentModal.copyLabelAmount'),
                      String(Math.round(bank_info?.amount ?? pricing.payable_amount)),
                    )
                  }
                  className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded cursor-pointer"
                >
                  {t('pricingFull.paymentModal.copyBtn')}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center text-slate-600 pt-1 border-t border-sky-200/70">
              <span>{t('pricingFull.paymentModal.transferContentLabel')}</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-rose-600 bg-white px-2 py-0.5 rounded border border-rose-200 select-all">
                  {displayOrderCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText(t('pricingFull.paymentModal.copyLabelContent'), displayOrderCode)}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded cursor-pointer"
                >
                  {t('pricingFull.paymentModal.copyBtn')}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-sky-800/90 pt-0.5 leading-relaxed">
              {t('pricingFull.paymentModal.keepContentPrefix')}<b>{t('pricingFull.paymentModal.keepContentBold')}</b>{t('pricingFull.paymentModal.keepContentSuffix')}
            </p>
          </div>
        )}

        {/* Actions */}
        {!confirmed && (
          <div className="space-y-2.5">
            {expiredReason ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button size="large" loading={checking} onClick={handleManualCheck}>
                  {t('pricingFull.paymentModal.recheckBtn')}
                </Button>
                <Button
                  type="primary"
                  size="large"
                  onClick={onClose}
                  className="!bg-[#0057B8] hover:!bg-[#004494] !border-none !font-bold"
                >
                  {t('pricingFull.paymentModal.closeNewQrBtn')}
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
                {t('pricingFull.paymentModal.transferredCheckBtn')}
              </Button>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {payment_url && (
                    <Button
                      size="large"
                      onClick={() => window.open(payment_url, '_blank', 'noopener,noreferrer')}
                    >
                      {t('pricingFull.paymentModal.openZaloBtn')}
                    </Button>
                  )}
                  <Button
                    size="large"
                    loading={checking}
                    onClick={handleManualCheck}
                    className={!payment_url ? 'col-span-2' : ''}
                  >
                    {t('pricingFull.paymentModal.checkStatusBtn')}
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
                  {t('pricingFull.paymentModal.simulateBtn')}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
