import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Modal, Spin, Tag, message } from 'antd'
import {
  CalendarOutlined,
  CheckOutlined,
  CrownOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  StarFilled,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  subscriptionApi,
  type CheckoutSubscriptionResponse,
  type MySubscriptionOverview,
  type SubscriptionPlan,
  type SubscriptionQuoteResponse,
} from '@/features/subscription/api/subscription.api'
import { useAuthStore } from '@/shared/stores/auth.store'
import { useAccountCacheStore } from '@/features/auth/stores/account-cache.store'
import { formatCurrency, isEnglishLang, localizeSubscriptionPlan } from '@/shared/i18n/backend-i18n'
import { SubscriptionPaymentModal } from '@/features/subscription/components/SubscriptionPaymentModal'

const TIER_RANK: Record<string, number> = { free: 0, plus: 1, pro: 2 }

const STATUS_BADGE: Record<string, { labelKey: string; color: string }> = {
  active: { labelKey: 'pricingFull.status.active', color: 'green' },
  pending_payment: { labelKey: 'pricingFull.status.pending_payment', color: 'gold' },
  superseded: { labelKey: 'pricingFull.status.superseded', color: 'purple' },
  expired: { labelKey: 'pricingFull.status.expired', color: 'default' },
  cancelled: { labelKey: 'pricingFull.status.cancelled', color: 'red' },
}

const generateIdemKey = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`

export default function SubscriptionPlansPage() {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const dateLocale = isEn ? 'en-US' : 'vi-VN'
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuthStore()
  const ensureSubscription = useAccountCacheStore((s) => s.ensureSubscription)
  const invalidateSubscription = useAccountCacheStore((s) => s.invalidateSubscription)

  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [overview, setOverview] = useState<MySubscriptionOverview | null>(null)
  const [loading, setLoading] = useState(true)

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null)
  const [quote, setQuote] = useState<SubscriptionQuoteResponse | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [checkingOut, setCheckingOut] = useState(false)

  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false)
  const [checkoutData, setCheckoutData] = useState<CheckoutSubscriptionResponse | null>(null)
  const [lifecycleLoading, setLifecycleLoading] = useState(false)

  const idempotencyMapRef = useRef<Record<string, string>>({})

  const loadData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true)
      const [plansData, myData] = await Promise.all([
        subscriptionApi.getPlans(),
        isAuthenticated && user?.id
          ? forceRefresh
            ? invalidateSubscription(String(user.id))
            : ensureSubscription(String(user.id))
          : Promise.resolve(null),
      ])
      setPlans(plansData)
      setOverview(myData)
    } catch {
      message.error(t('pricingFull.toast.loadError'))
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, user?.id, ensureSubscription, invalidateSubscription])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSelectPlan = async (plan: SubscriptionPlan) => {
    if (!isAuthenticated) {
      message.info(t('pricingFull.toast.loginRequired'))
      navigate('/login')
      return
    }

    setSelectedPlan(plan)
    setQuote(null)
    setQuoteLoading(true)
    try {
      const q = await subscriptionApi.previewCheckout(plan.id)
      setQuote(q)
    } catch (err: any) {
      setSelectedPlan(null)
      message.warning(err?.response?.data?.message || t('pricingFull.toast.selectError'))
    } finally {
      setQuoteLoading(false)
    }
  }

  const handleProceedCheckout = async () => {
    if (!selectedPlan || checkingOut) return

    // Khi tạo giao dịch cho gói đang chọn, backend sẽ hủy các phiên pending cũ khác;
    // xóa khóa idempotency của các gói khác để tránh dùng lại cache đã bị hủy.
    for (const key of Object.keys(idempotencyMapRef.current)) {
      if (key !== selectedPlan.id) {
        delete idempotencyMapRef.current[key]
      }
    }

    if (!idempotencyMapRef.current[selectedPlan.id]) {
      idempotencyMapRef.current[selectedPlan.id] = generateIdemKey()
    }
    const idemKey = idempotencyMapRef.current[selectedPlan.id]

    setCheckingOut(true)
    try {
      const res = await subscriptionApi.checkout(selectedPlan.id, idemKey)
      setSelectedPlan(null)
      setQuote(null)
      setCheckoutData(res)
      setCheckoutModalOpen(true)
    } catch (err: any) {
      const status = err?.response?.status
      if (status === 409) {
        message.warning(
          err?.response?.data?.message ||
            t('pricingFull.toast.lockConflict'),
        )
      } else {
        delete idempotencyMapRef.current[selectedPlan.id]
        message.error(err?.response?.data?.message || t('pricingFull.toast.checkoutError'))
      }
    } finally {
      setCheckingOut(false)
    }
  }

  const handleCancelRenewal = () => {
    Modal.confirm({
      title: t('pricingFull.cancelConfirm.title'),
      icon: <ExclamationCircleOutlined />,
      content:
        t('pricingFull.cancelConfirm.content'),
      okText: t('pricingFull.cancelConfirm.okText'),
      okButtonProps: { danger: true },
      cancelText: t('pricingFull.cancelConfirm.cancelText'),
      onOk: async () => {
        try {
          setLifecycleLoading(true)
          await subscriptionApi.cancelAtPeriodEnd(t('pricingFull.cancelConfirm.reason'))
          message.success(t('pricingFull.toast.cancelSuccess'))
          await loadData(true)
        } catch (err: any) {
          message.error(err?.response?.data?.message || t('pricingFull.toast.cancelError'))
        } finally {
          setLifecycleLoading(false)
        }
      },
    })
  }

  const handleResume = async () => {
    try {
      setLifecycleLoading(true)
      await subscriptionApi.resumeSubscription()
      message.success(t('pricingFull.toast.reactivateSuccess'))
      await loadData(true)
    } catch (err: any) {
      message.error(err?.response?.data?.message || t('pricingFull.toast.reactivateError'))
    } finally {
      setLifecycleLoading(false)
    }
  }

  const currentTier = overview?.current_tier || 'free'
  const activeSub = overview?.active_subscription

  const groupedPlans = useMemo(() => {
    const plus = plans.filter((p) => p.tier === 'plus')
    const pro = plans.filter((p) => p.tier === 'pro')
    return { plus, pro }
  }, [plans])

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 pt-24">
        <Spin size="large" />
        <p className="text-sm text-slate-500 font-medium">{t('pricingFull.loading')}</p>
      </div>
    )
  }

  const renderPlanCard = (rawPlan: SubscriptionPlan) => {
    const plan = localizeSubscriptionPlan(rawPlan, isEn)
    const isPro = plan.tier === 'pro'
    const isCurrentTier = currentTier === plan.tier
    const isDowngradeBlocked = (TIER_RANK[plan.tier] ?? 0) < (TIER_RANK[currentTier] ?? 0)
    const isUpgrade =
      (TIER_RANK[plan.tier] ?? 0) > (TIER_RANK[currentTier] ?? 0) && currentTier !== 'free'

    return (
      <div
        key={plan.id}
        className={`relative rounded-[28px] p-6 flex flex-col justify-between transition-all duration-300 ${
          isPro
            ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-white border-2 border-amber-400/70 shadow-xl shadow-indigo-950/20'
            : 'bg-white text-slate-900 border border-slate-200 shadow-sm hover:shadow-lg hover:border-fuchsia-300'
        }`}
      >
        {isPro && (
          <div className="absolute -top-3.5 right-6 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-md">
            <CrownOutlined /> {t('pricingFull.card.vipBadge')}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${
                isPro ? 'bg-amber-400/20 text-amber-300' : 'bg-fuchsia-100 text-fuchsia-700'
              }`}
            >
              {t('pricingFull.card.tierDays', { tier: plan.tier.toUpperCase(), days: plan.duration_days })}
            </span>
            {isCurrentTier && (
              <Tag color="green" className="!m-0 !rounded-full !font-bold">
                {t('pricingFull.card.inUse')}
              </Tag>
            )}
          </div>

          <h3 className={`text-xl font-extrabold mb-1.5 ${isPro ? 'text-white' : 'text-slate-900'}`}>
            {plan.name}
          </h3>
          <p className={`text-xs leading-relaxed mb-5 ${isPro ? 'text-slate-300' : 'text-slate-500'}`}>
            {plan.description}
          </p>

          <div className="mb-6">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-black font-mono tracking-tight">
                {formatCurrency(plan.price, isEn)}
              </span>
              <span className={`text-xs ${isPro ? 'text-slate-400' : 'text-slate-500'}`}>
                {t('pricingFull.card.perDays', { days: plan.duration_days })}
              </span>
            </div>
            <div
              className={`text-[11px] mt-1 ${isPro ? 'text-amber-300/90' : 'text-fuchsia-600 font-semibold'}`}
            >
              {t('pricingFull.card.dailyRate', {
                price: new Intl.NumberFormat(isEn ? 'en-US' : 'vi-VN').format(
                  Math.round(Number(plan.price) / plan.duration_days)
                ),
              })}
            </div>
          </div>

          <ul className="space-y-2.5 mb-7">
            {(plan.features || []).map((feat, i) => (
              <li key={i} className="flex items-start gap-2.5 text-xs leading-relaxed">
                <span
                  className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    isPro ? 'bg-amber-400/20 text-amber-300' : 'bg-fuchsia-100 text-fuchsia-600'
                  }`}
                >
                  <CheckOutlined className="text-[10px]" />
                </span>
                <span className={isPro ? 'text-slate-200' : 'text-slate-700'}>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        <Button
          size="large"
          block
          disabled={isDowngradeBlocked}
          onClick={() => handleSelectPlan(plan)}
          icon={isUpgrade ? <RocketOutlined /> : <ThunderboltOutlined />}
          className={`!h-12 !rounded-2xl !font-extrabold !border-none ${
            isDowngradeBlocked
              ? '!bg-slate-200 !text-slate-400'
              : isPro
                ? '!bg-gradient-to-r !from-amber-400 !to-orange-500 !text-slate-950 hover:!opacity-95'
                : '!bg-gradient-to-r !from-fuchsia-600 !to-purple-600 !text-white hover:!opacity-95'
          }`}
        >
          {isDowngradeBlocked
            ? t('pricingFull.card.higherProBtn')
            : isUpgrade
              ? t('pricingFull.card.upgradeBtn')
              : isCurrentTier
                ? t('pricingFull.card.extendBtn')
                : t('pricingFull.card.subscribeBtn', { tier: plan.tier.toUpperCase() })}
        </Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-fuchsia-50/40 via-white to-slate-50 pt-24 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Hero Header */}
        <div className="rounded-[32px] bg-white border border-slate-200/80 shadow-sm p-6 sm:p-10 relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-fuchsia-200/35 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-16 w-72 h-72 rounded-full bg-amber-200/30 blur-3xl pointer-events-none" />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-fuchsia-50 border border-fuchsia-200 px-3.5 py-1 text-xs font-bold text-fuchsia-700">
                <CrownOutlined /> {t('pricing.badge')}
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
                {t('pricing.heroTitle')}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('pricing.heroDescPrefix')}{' '}
                <b>{t('pricing.heroDescAccumulate')}</b> {t('pricing.heroDescMiddle')} <b>{t('pricing.heroDescProration')}</b> {t('pricing.heroDescSuffix')}
              </p>
            </div>

            {/* Active Tier Card */}
            <div className="rounded-2xl bg-slate-900 text-white p-5 min-w-[290px] shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 uppercase tracking-wider font-bold">
                  {t('pricing.currentTierLabel')}
                </span>
                <Tag
                  color={currentTier === 'pro' ? 'gold' : currentTier === 'plus' ? 'magenta' : 'default'}
                  className="!m-0 !font-black !uppercase"
                >
                  {currentTier}
                </Tag>
              </div>
              {activeSub ? (
                <>
                  <div className="text-base font-bold text-white">
                    {activeSub.plan ? localizeSubscriptionPlan(activeSub.plan, isEn).name : ''}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <CalendarOutlined />
                    <span>
                      {t('pricingFull.banner.expiresLabel')}{' '}
                      <b>
                        {activeSub.current_period_end
                          ? new Date(activeSub.current_period_end).toLocaleDateString(dateLocale)
                          : '—'}
                      </b>{' '}
                      {t('pricingFull.banner.remainingDays', { days: overview?.remaining_days ?? 0 })}
                    </span>
                  </div>
                  {activeSub.cancel_at_period_end ? (
                    <div className="space-y-2 pt-1">
                      <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                        {t('pricing.cancelNotice')}
                      </div>
                      <Button
                        size="small"
                        block
                        icon={<ReloadOutlined />}
                        loading={lifecycleLoading}
                        onClick={handleResume}
                        className="!bg-emerald-500 !text-white !border-none !font-bold"
                      >
                        {t('pricingFull.banner.reactivateBtn')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="small"
                      danger
                      ghost
                      block
                      loading={lifecycleLoading}
                      onClick={handleCancelRenewal}
                    >
                      {t('pricingFull.banner.cancelRenewalBtn')}
                    </Button>
                  )}
                </>
              ) : (
                <div className="text-xs text-slate-300 leading-relaxed">
                  {t('pricingFull.banner.freePrefix')}<b>Free</b>{t('pricingFull.banner.freeSuffix')}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="space-y-8">
          {groupedPlans.plus.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <StarFilled className="text-fuchsia-600 text-lg" />
                <h2 className="text-xl font-extrabold text-slate-900 m-0">{t('pricingFull.sections.plusTitle')}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {groupedPlans.plus.map(renderPlanCard)}
              </div>
            </section>
          )}

          {groupedPlans.pro.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <CrownOutlined className="text-amber-500 text-lg" />
                <h2 className="text-xl font-extrabold text-slate-900 m-0">
                  {t('pricingFull.sections.proTitle')}
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {groupedPlans.pro.map(renderPlanCard)}
              </div>
            </section>
          )}
        </div>

        {/* Subscription History */}
        {isAuthenticated && overview && overview.history.length > 0 && (
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 m-0">
              {t('pricing.historyTitle')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">{t('pricing.colPlan')}</th>
                    <th className="py-2.5 pr-4">{t('pricing.colTier')}</th>
                    <th className="py-2.5 pr-4">{t('pricing.colStatus')}</th>
                    <th className="py-2.5 pr-4">{t('pricing.colPeriod')}</th>
                    <th className="py-2.5">{t('pricing.colCreated')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.history.map((item) => {
                    const st = STATUS_BADGE[item.status]
                    const statusLabel = st ? t(st.labelKey) : item.status
                    const statusColor = st ? st.color : 'default'
                    return (
                      <tr key={item.id}>
                        <td className="py-3 pr-4 font-bold text-slate-800">
                          {item.plan ? localizeSubscriptionPlan(item.plan, isEn).name : item.plan_id}
                        </td>
                        <td className="py-3 pr-4 uppercase font-bold text-fuchsia-700">
                          {item.tier}
                        </td>
                        <td className="py-3 pr-4">
                          <Tag color={statusColor}>{statusLabel}</Tag>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {item.current_period_start && item.current_period_end
                            ? `${new Date(item.current_period_start).toLocaleDateString(dateLocale)} → ${new Date(
                                item.current_period_end,
                              ).toLocaleDateString(dateLocale)}`
                            : '—'}
                        </td>
                        <td className="py-3 text-slate-500">
                          {new Date(item.created_at).toLocaleString(dateLocale)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Quote Confirmation Modal */}
      <Modal
        open={Boolean(selectedPlan)}
        onCancel={() => {
          setSelectedPlan(null)
          setQuote(null)
        }}
        footer={null}
        width={480}
        title={
          <span className="font-bold text-base">
            {t('pricingFull.quoteModal.title', {
              planName: selectedPlan ? localizeSubscriptionPlan(selectedPlan, isEn).name : '',
            })}
          </span>
        }
      >
        {quoteLoading ? (
          <div className="py-10 flex flex-col items-center gap-3">
            <Spin />
            <span className="text-xs text-slate-500">
              {t('pricingFull.quoteModal.calculating')}
            </span>
          </div>
        ) : quote ? (
          <div className="space-y-4 pt-2">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('pricingFull.quoteModal.modeLabel')}</span>
                <Tag color={quote.mode === 'UPGRADE' ? 'gold' : quote.mode === 'EXTEND' ? 'purple' : 'blue'}>
                  {quote.mode === 'UPGRADE'
                    ? t('pricingFull.quoteModal.modeUpgrade')
                    : quote.mode === 'EXTEND'
                      ? t('pricingFull.quoteModal.modeExtend')
                      : t('pricingFull.quoteModal.modeNew')}
                </Tag>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('pricingFull.quoteModal.basePriceLabel')}</span>
                <span className="font-mono font-bold text-slate-800">
                  {formatCurrency(quote.base_price, isEn)}
                </span>
              </div>
              {quote.prorated_credit > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>{t('pricingFull.quoteModal.prorationLabel', { days: quote.unused_days })}</span>
                  <span className="font-mono">-{formatCurrency(quote.prorated_credit, isEn)}</span>
                </div>
              )}
              {quote.mode === 'EXTEND' && quote.unused_days > 0 && (
                <div className="flex justify-between text-purple-700 font-semibold">
                  <span>{t('pricingFull.quoteModal.accumulateLabel')}</span>
                  <span>{t('pricingFull.quoteModal.accumulateVal', { days: quote.unused_days })}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{t('pricingFull.quoteModal.newExpiryLabel')}</span>
                <span className="font-bold text-slate-900">
                  {new Date(quote.estimated_period_end).toLocaleDateString(dateLocale)}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2.5 flex justify-between items-center">
                <span className="text-sm font-bold text-slate-900">{t('pricingFull.quoteModal.totalLabel')}</span>
                <span className="text-xl font-black font-mono text-fuchsia-600">
                  {formatCurrency(quote.payable_amount, isEn)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-800 flex items-center gap-2">
              <SafetyCertificateOutlined className="text-emerald-600 text-sm" />
              <span>
                {t('pricingFull.quoteModal.lockNotePrefix')}<b>Redis Distributed Lock & Idempotency-Key</b>{t('pricingFull.quoteModal.lockNoteSuffix')}
              </span>
            </div>

            <Button
              type="primary"
              size="large"
              block
              loading={checkingOut}
              onClick={handleProceedCheckout}
              className="!h-11 !rounded-xl !bg-gradient-to-r !from-fuchsia-600 !to-purple-600 !border-none !font-bold"
            >
              {quote.payment_provider === 'zalopay'
                ? t('pricingFull.quoteModal.proceedZaloBtn')
                : t('pricingFull.quoteModal.proceedSepayBtn')}
            </Button>
          </div>
        ) : null}
      </Modal>

      <SubscriptionPaymentModal
        open={checkoutModalOpen}
        checkoutData={checkoutData}
        onClose={() => setCheckoutModalOpen(false)}
        onExpired={() => {
          if (checkoutData?.subscription?.plan_id) {
            delete idempotencyMapRef.current[checkoutData.subscription.plan_id]
          }
        }}
        onActivated={() => {
          if (checkoutData?.subscription?.plan_id) {
            delete idempotencyMapRef.current[checkoutData.subscription.plan_id]
          }
          setCheckoutModalOpen(false)
          void loadData(true)
        }}
      />
    </div>
  )
}
