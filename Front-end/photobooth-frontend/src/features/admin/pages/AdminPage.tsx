import React, { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  Activity,
  AlertTriangle,
  Aperture,
  ArrowUpRight,
  CalendarClock,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Flame,
  FolderKanban,
  Headphones,
  Heart,
  LayoutGrid,
  PackagePlus,
  Pin,
  PinOff,
  Receipt,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Store,
  UserCheck,
  Users,
} from 'lucide-react'
import { Switch } from 'antd'
import { useAuthStore } from '@/shared/stores/auth.store'
import { useAdminThemeStore } from '@/shared/stores/admin-theme.store'
import { accountsApi } from '@/features/auth/api/accounts.api'
import { customersAdminApi } from '@/features/admin/api/customers.admin.api'
import { bookingApi, type BookingResponse } from '@/features/booking/api/booking.api'
import { subscriptionApi } from '@/features/subscription/api/subscription.api'
import { framesAdminApi } from '@/features/frame-studio/api/frames.admin.api'
import { reviewsAdminApi } from '@/features/admin/api/reviews.admin.api'

type WidgetId = 'revenue' | 'booking_funnel' | 'frames_vip' | 'community_tasks'
type FocusScope = 'all' | 'finance' | 'ops'

interface PersonalDashboardPrefs {
  visibleWidgets: Record<WidgetId, boolean>
  pinnedShortcuts: string[]
  focusScope: FocusScope
  focusNote: string
}

const DEFAULT_PREFS: PersonalDashboardPrefs = {
  visibleWidgets: {
    revenue: true,
    booking_funnel: true,
    frames_vip: true,
    community_tasks: true,
  },
  pinnedShortcuts: [
    '/admin/bookings',
    '/admin/transactions',
    '/admin/moderation',
    '/admin/frames',
    '/admin/subscriptions',
    '/admin/merchant',
  ],
  focusScope: 'all',
  focusNote: '',
}

const ADMIN_DIRECTORY = [
  { path: '/admin/frames', code: '02', label: 'Kho Frame & Style', desc: 'Upload, đục lỗ, editor', icon: Aperture },
  { path: '/admin/accounts', code: '03', label: 'Tài khoản hệ thống', desc: 'Phân quyền & mở/khóa', icon: UserCheck },
  { path: '/admin/customers', code: '04', label: 'Hồ sơ khách hàng', desc: 'Lịch sử chụp & liên kết', icon: Users },
  { path: '/admin/chat', code: '05', label: 'Hỗ trợ trực tuyến', desc: 'Live handoff & CSKH', icon: Headphones },
  { path: '/admin/drive-folders', code: '06', label: 'Thư mục Google Drive', desc: 'Album nhóm, gia hạn & dọn 7 ngày', icon: FolderKanban },
  { path: '/admin/subscriptions', code: '06', label: 'Gói Plus / Pro', desc: 'Bảng giá & hội viên VIP', icon: Crown },
  { path: '/admin/bookings', code: '07', label: 'Đặt lịch Booking', desc: 'Xác nhận & bàn giao album', icon: CalendarClock },
  { path: '/admin/addons', code: '08', label: 'Dịch vụ Add-ons', desc: 'Thiết bị & phụ kiện sự kiện', icon: PackagePlus },
  { path: '/admin/transactions', code: '09', label: 'Giao dịch ZaloPay', desc: 'Tra soát chứng từ thanh toán', icon: Receipt },
  { path: '/admin/merchant', code: '10', label: 'Merchant & Hoàn tiền', desc: 'Đối soát Gross/Net & refund', icon: Store },
  { path: '/admin/reviews', code: '11', label: 'Bài viết & Đánh giá', desc: 'Quản lý review & ghim bài', icon: Star },
  { path: '/admin/moderation', code: '12', label: 'Kiểm duyệt nội dung', desc: 'Xử lý báo cáo vi phạm', icon: ShieldAlert },
  { path: '/admin/trending', code: '13', label: 'Bảng xu hướng', desc: 'Điểm thuật toán Top bài', icon: Flame },
]

const WIDGET_META: { id: WidgetId; label: string }[] = [
  { id: 'revenue', label: 'Biểu đồ dòng tiền 7 ngày' },
  { id: 'booking_funnel', label: 'Cơ cấu nguồn thu & Trạng thái đặt lịch' },
  { id: 'frames_vip', label: 'Kho Frame phổ biến & Hội viên VIP' },
  { id: 'community_tasks', label: 'Đơn đặt lịch mới & Sức khỏe cộng đồng' },
]

const BOOKING_STATUS_META: Record<
  string,
  { label: string; color: string; pillClass: string }
> = {
  confirmed: {
    label: 'Đã xác nhận',
    color: '#10b981',
    pillClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600',
  },
  in_progress: {
    label: 'Đang diễn ra',
    color: '#0ea5e9',
    pillClass: 'border-sky-500/30 bg-sky-500/10 text-sky-600',
  },
  completed: {
    label: 'Hoàn thành',
    color: '#6366f1',
    pillClass: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600',
  },
  pending_payment: {
    label: 'Chờ thanh toán',
    color: '#f59e0b',
    pillClass: 'border-amber-500/30 bg-amber-500/10 text-amber-600',
  },
  cancelled: {
    label: 'Đã hủy',
    color: '#f43f5e',
    pillClass: 'border-rose-500/30 bg-rose-500/10 text-rose-600',
  },
  expired: {
    label: 'Quá hạn',
    color: '#94a3b8',
    pillClass: 'border-slate-400/30 bg-slate-500/10 text-slate-500',
  },
}

const formatCurrency = (value: number) =>
  `${Math.round(Number(value || 0)).toLocaleString('vi-VN')}đ`

const formatCompact = (value: number) => {
  const num = Number(value || 0)
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`
  return `${num}`
}

const AdminPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { mode } = useAdminThemeStore()
  const isDarkroom = mode === 'darkroom'

  const storageKey = `photobooth-telemetry-prefs-${user?.id || 'default'}`

  const [prefs, setPrefs] = useState<PersonalDashboardPrefs>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        return {
          ...DEFAULT_PREFS,
          ...parsed,
          visibleWidgets: { ...DEFAULT_PREFS.visibleWidgets, ...(parsed.visibleWidgets || {}) },
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PREFS
  })

  const [customizerOpen, setCustomizerOpen] = useState(false)
  const [directoryExpanded, setDirectoryExpanded] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs))
    } catch {
      // ignore storage errors
    }
  }, [prefs, storageKey])

  const accountsQuery = useQuery({
    queryKey: ['dashboard-accounts-metrics'],
    queryFn: accountsApi.getMetrics,
  })
  const customersQuery = useQuery({
    queryKey: ['dashboard-customers-metrics'],
    queryFn: customersAdminApi.getMetrics,
  })
  const bookingStatsQuery = useQuery({
    queryKey: ['dashboard-booking-stats'],
    queryFn: bookingApi.getAdminBookingStats,
  })
  const recentBookingsQuery = useQuery({
    queryKey: ['dashboard-recent-bookings'],
    queryFn: () => bookingApi.getAdminBookings({ page: 1, limit: 6 }),
  })
  const merchantQuery = useQuery({
    queryKey: ['dashboard-merchant-overview'],
    queryFn: bookingApi.getAdminMerchantOverview,
  })
  const transactionsQuery = useQuery({
    queryKey: ['dashboard-recent-transactions'],
    queryFn: () => bookingApi.getAdminTransactions({ page: 1, limit: 50 }),
  })
  const subscriptionQuery = useQuery({
    queryKey: ['dashboard-subscription-analytics'],
    queryFn: subscriptionApi.getAdminAnalytics,
  })
  const frameStatsQuery = useQuery({
    queryKey: ['dashboard-frame-stats'],
    queryFn: framesAdminApi.getStats,
  })
  const reviewsMetricsQuery = useQuery({
    queryKey: ['dashboard-reviews-metrics'],
    queryFn: reviewsAdminApi.getMetrics,
  })
  const moderationQueueQuery = useQuery({
    queryKey: ['dashboard-moderation-queue'],
    queryFn: reviewsAdminApi.getModerationQueue,
  })

  const isRefreshing =
    accountsQuery.isFetching ||
    customersQuery.isFetching ||
    bookingStatsQuery.isFetching ||
    merchantQuery.isFetching ||
    transactionsQuery.isFetching ||
    subscriptionQuery.isFetching ||
    frameStatsQuery.isFetching

  const handleRefreshAll = async () => {
    await queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0] || '').startsWith('dashboard-'),
    })
    setLastUpdated(new Date())
  }

  // 7-day telemetry data for Recharts ComposedChart
  const dailyTelemetry = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, idx) => {
      const d = dayjs().subtract(6 - idx, 'day')
      return {
        key: d.format('YYYY-MM-DD'),
        label: d.format('DD/MM'),
        booking: 0,
        subscription: 0,
        total: 0,
        txCount: 0,
      }
    })
    const bucketMap = new Map(days.map((d) => [d.key, d]))
    const txs = transactionsQuery.data?.data || []

    for (const tx of txs as any[]) {
      if (tx.status !== 'paid') continue
      const key = dayjs(tx.paid_at || tx.created_at).format('YYYY-MM-DD')
      const bucket = bucketMap.get(key)
      if (!bucket) continue
      const amt = Number(tx.amount || 0)
      if (tx.target_type === 'subscription') {
        bucket.subscription += amt
      } else {
        bucket.booking += amt
      }
      bucket.total += amt
      bucket.txCount += 1
    }
    return days
  }, [transactionsQuery.data])

  const revenueSummary = useMemo(() => {
    const gross = Number(merchantQuery.data?.reconciliation?.gross_revenue || 0)
    const net = Number(merchantQuery.data?.reconciliation?.net_revenue || 0)
    const refunded = Number(merchantQuery.data?.reconciliation?.total_refunded || 0)
    const subRev = Number(subscriptionQuery.data?.total_subscription_revenue || 0)
    const bookingRev = Math.max(gross - subRev, 0)
    const total = Math.max(bookingRev + subRev, 1)
    const bookingPct = Math.round((bookingRev / total) * 100)
    const subPct = gross + subRev === 0 ? 0 : 100 - bookingPct

    return {
      gross,
      net,
      refunded,
      bookingRev,
      subRev,
      bookingPct,
      subPct,
      pieData: [
        { name: 'Đặt lịch Booking', value: bookingRev || 0, color: '#e94560' },
        { name: 'Gói Plus / Pro', value: subRev || 0, color: '#2563eb' },
      ],
    }
  }, [merchantQuery.data, subscriptionQuery.data])

  const bookingFunnelData = useMemo(() => {
    const s = bookingStatsQuery.data
    if (!s) return []
    const total = Math.max(s.total, 1)
    return (['confirmed', 'in_progress', 'completed', 'pending_payment', 'cancelled', 'expired'] as const).map(
      (key) => {
        const count = s[key] || 0
        return {
          key,
          count,
          pct: Math.round((count / total) * 1000) / 10,
          meta: BOOKING_STATUS_META[key],
        }
      },
    )
  }, [bookingStatsQuery.data])

  const topFramesData = useMemo(() => {
    return (frameStatsQuery.data?.topFrames || []).slice(0, 5).map((f) => ({
      id: f.id,
      name: f.name,
      shortName: f.name.length > 16 ? `${f.name.slice(0, 15)}…` : f.name,
      usage: Number(f.usage_count || 0),
      rating: Number(f.rating || 0),
      tier: (f.required_tier || 'free').toUpperCase(),
      thumb: f.thumbnail_url || f.image_url,
    }))
  }, [frameStatsQuery.data])

  const urgentCounts = {
    pendingPay: bookingStatsQuery.data?.pending_payment || 0,
    pendingMod: moderationQueueQuery.data?.total || 0,
    pendingRefund: merchantQuery.data?.reconciliation?.pending_refund_requests || 0,
  }

  const toggleWidget = (id: WidgetId) =>
    setPrefs((prev) => ({
      ...prev,
      visibleWidgets: { ...prev.visibleWidgets, [id]: !prev.visibleWidgets[id] },
    }))

  const togglePin = (path: string) =>
    setPrefs((prev) => {
      const exists = prev.pinnedShortcuts.includes(path)
      return {
        ...prev,
        pinnedShortcuts: exists
          ? prev.pinnedShortcuts.filter((p) => p !== path)
          : [...prev.pinnedShortcuts, path].slice(0, 6),
      }
    })

  const showFinance = prefs.focusScope === 'all' || prefs.focusScope === 'finance'
  const showOps = prefs.focusScope === 'all' || prefs.focusScope === 'ops'

  const chartGridStroke = isDarkroom ? '#262b36' : '#e5e3dc'
  const chartTickColor = isDarkroom ? '#94a3b8' : '#5e6472'
  const operatorName = user?.name?.trim() || 'Administrator'
  const txSummary = transactionsQuery.data?.summary
  const pinnedModules = ADMIN_DIRECTORY.filter((m) => prefs.pinnedShortcuts.includes(m.path))

  return (
    <div className="max-w-[1440px] mx-auto space-y-5">
      {/* 1. OPERATOR TELEMETRY HEADER & TRIAGE RADAR */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 7 cols: Operator Session Plate */}
        <div className="xl:col-span-7 telemetry-panel telemetry-corner-tl telemetry-corner-tr p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-[var(--adm-accent-soft)] text-[var(--adm-accent)] font-semibold">
                  <Activity className="w-3.5 h-3.5" />
                  Xin chào, {operatorName}
                </span>
                <span className="text-[var(--adm-muted)]">
                  Cập nhật lúc{' '}
                  <span className="font-mono-tech font-semibold text-[var(--adm-ink-soft)]">
                    {dayjs(lastUpdated).format('HH:mm:ss')}
                  </span>{' '}
                  · {dayjs().format('DD/MM/YYYY')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-600 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  ZaloPay: {merchantQuery.data?.merchant?.environment === 'PRODUCTION' ? 'Chính thức' : 'Sandbox'}
                </span>
              </div>

              <h1 className="font-display-tech text-2xl lg:text-[26px] font-bold tracking-tight text-[var(--adm-ink)]">
                Tổng quan điều hành hệ thống
              </h1>
              <p className="text-xs text-[var(--adm-muted)] max-w-xl">
                Theo dõi dòng tiền ZaloPay, điều phối lịch chụp sự kiện, hiệu suất kho Frame và kiểm duyệt cộng đồng.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setCustomizerOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-xs font-semibold transition-colors cursor-pointer ${
                  customizerOpen
                    ? 'bg-[var(--adm-ink)] text-[var(--adm-bg)] border-[var(--adm-ink)]'
                    : 'bg-[var(--adm-surface-alt)] text-[var(--adm-ink)] border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Tùy chỉnh hiển thị
              </button>

              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--adm-accent)] hover:opacity-90 text-white text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            </div>
          </div>

          {/* Scope Tabs + Inline Scratchpad */}
          <div className="pt-3 border-t border-[var(--adm-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] p-0.5 w-fit">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'finance', label: 'Tài chính & VIP' },
                  { id: 'ops', label: 'Vận hành & Frame' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, focusScope: tab.id }))}
                  className={`px-2.5 py-1 rounded-[3px] text-[11px] font-semibold transition-colors cursor-pointer ${
                    prefs.focusScope === tab.id
                      ? 'bg-[var(--adm-surface)] text-[var(--adm-ink)] border border-[var(--adm-border)]'
                      : 'text-[var(--adm-muted)] hover:text-[var(--adm-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-1 sm:max-w-sm">
              <span className="text-xs font-medium text-[var(--adm-muted)] flex-shrink-0">
                Ghi chú:
              </span>
              <input
                type="text"
                value={prefs.focusNote}
                onChange={(e) => setPrefs((p) => ({ ...p, focusNote: e.target.value }))}
                placeholder="Ghi chú ca trực nhanh (lưu tự động)..."
                className="w-full px-2.5 py-1 rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] text-xs text-[var(--adm-ink)] placeholder:text-[var(--adm-muted)] focus:outline-none focus:border-[var(--adm-accent)]"
              />
            </div>
          </div>
        </div>

        {/* Right 5 cols: Priority Actions */}
        <div className="xl:col-span-5 telemetry-panel p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-[var(--adm-ink)]">
              Việc cần xử lý ngay
            </span>
            <span className="font-mono-tech text-xs font-semibold text-[var(--adm-accent)]">
              {urgentCounts.pendingPay + urgentCounts.pendingMod + urgentCounts.pendingRefund} đầu việc
            </span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/admin/bookings')}
              className="w-full group flex items-center justify-between px-3.5 py-2.5 rounded-[6px] border border-[var(--adm-border)] border-l-[3px] border-l-amber-500 bg-[var(--adm-surface-alt)] hover:bg-[var(--adm-surface-hover)] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[var(--adm-ink)]">
                    Đơn Booking chờ thanh toán
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)]">
                    Kiểm tra giữ chỗ & QR hết hạn
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-base font-bold text-[var(--adm-ink)]">
                  {urgentCounts.pendingPay}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--adm-muted)] group-hover:text-[var(--adm-accent)]" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/moderation')}
              className="w-full group flex items-center justify-between px-3.5 py-2.5 rounded-[6px] border border-[var(--adm-border)] border-l-[3px] border-l-[var(--adm-accent)] bg-[var(--adm-surface-alt)] hover:bg-[var(--adm-surface-hover)] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-4 h-4 text-[var(--adm-accent)] flex-shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[var(--adm-ink)]">
                    Hàng chờ kiểm duyệt cộng đồng
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)]">
                    {moderationQueueQuery.data?.posts?.length ?? 0} bài viết ·{' '}
                    {moderationQueueQuery.data?.comments?.length ?? 0} bình luận
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-base font-bold text-[var(--adm-ink)]">
                  {urgentCounts.pendingMod}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--adm-muted)] group-hover:text-[var(--adm-accent)]" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/merchant')}
              className="w-full group flex items-center justify-between px-3.5 py-2.5 rounded-[6px] border border-[var(--adm-border)] border-l-[3px] border-l-blue-500 bg-[var(--adm-surface-alt)] hover:bg-[var(--adm-surface-hover)] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-blue-500 flex-shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[var(--adm-ink)]">
                    Yêu cầu hoàn tiền Merchant
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)]">
                    Đối soát hoàn tiền ZaloPay
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-base font-bold text-[var(--adm-ink)]">
                  {urgentCounts.pendingRefund}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--adm-muted)] group-hover:text-[var(--adm-accent)]" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* EXPANDABLE DESK CUSTOMIZER */}
      {customizerOpen && (
        <section className="telemetry-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--adm-border)]">
            <div>
              <h2 className="text-sm font-bold text-[var(--adm-ink)]">
                Cấu hình hiển thị & Ghim lối tắt cá nhân
              </h2>
              <p className="text-xs text-[var(--adm-muted)]">
                Tùy chỉnh các khối biểu đồ và lối tắt ghim riêng cho tài khoản {operatorName}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPrefs(DEFAULT_PREFS)}
              className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
            >
              Khôi phục mặc định
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--adm-muted)]">
                Bật / tắt khối biểu đồ
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {WIDGET_META.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between px-3 py-2 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]"
                  >
                    <span className="text-xs font-medium text-[var(--adm-ink)] flex items-center gap-2 truncate pr-2">
                      {prefs.visibleWidgets[w.id] ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-[var(--adm-muted)] flex-shrink-0" />
                      )}
                      <span className="truncate">{w.label}</span>
                    </span>
                    <Switch
                      size="small"
                      checked={prefs.visibleWidgets[w.id]}
                      onChange={() => toggleWidget(w.id)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--adm-muted)]">
                Ghim lối tắt truy cập nhanh (tối đa 6)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ADMIN_DIRECTORY.map((m) => {
                  const pinned = prefs.pinnedShortcuts.includes(m.path)
                  return (
                    <button
                      key={m.path}
                      type="button"
                      onClick={() => togglePin(m.path)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border text-xs font-medium transition-colors cursor-pointer ${
                        pinned
                          ? 'bg-[var(--adm-accent-soft)] text-[var(--adm-accent)] border-[var(--adm-accent)]/40 font-semibold'
                          : 'bg-[var(--adm-surface-alt)] text-[var(--adm-ink-soft)] border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]'
                      }`}
                    >
                      {pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3 opacity-50" />}
                      {m.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. ASYMMETRIC TELEMETRY MATRIX: RECHARTS CASHFLOW (8 COLS) + STACKED KPI TELEMETRY (4 COLS) */}
      {(showFinance || showOps) && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* LEFT 8 COLS: Financial Signal & Recharts 7-Day ComposedChart */}
          {showFinance && prefs.visibleWidgets.revenue && (
            <div className="xl:col-span-8 telemetry-panel p-5 flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[var(--adm-border)]">
                <div>
                  <span className="text-xs font-semibold text-[var(--adm-muted)]">
                    Dòng tiền 7 ngày gần nhất
                  </span>
                  <div className="flex flex-wrap items-baseline gap-3 mt-1">
                    <span className="font-mono-tech text-3xl lg:text-4xl font-bold text-[var(--adm-ink)] tracking-tight">
                      {formatCurrency(revenueSummary.net)}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-[4px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 font-semibold">
                      Thực nhận ·{' '}
                      <span className="font-mono-tech">
                        {merchantQuery.data?.reconciliation?.success_rate ?? 0}%
                      </span>{' '}
                      thành công
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 text-right text-xs">
                  <div>
                    <div className="text-[11px] text-[var(--adm-muted)]">Tổng thu</div>
                    <div className="font-mono-tech font-bold text-[var(--adm-ink)]">
                      {formatCompact(revenueSummary.gross)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--adm-muted)]">Đang chờ</div>
                    <div className="font-mono-tech font-bold text-amber-600">
                      {formatCompact(txSummary?.pending_amount || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--adm-muted)]">Đã hoàn tiền</div>
                    <div className="font-mono-tech font-bold text-rose-600">
                      {formatCompact(revenueSummary.refunded)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Recharts ComposedChart */}
              <div className="h-[250px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={dailyTelemetry}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={chartGridStroke}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: chartTickColor, fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: chartGridStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCompact(Number(v))}
                      tick={{ fill: chartTickColor, fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      cursor={{ fill: isDarkroom ? 'rgba(255,255,255,0.04)' : 'rgba(17,19,24,0.04)' }}
                      contentStyle={{
                        backgroundColor: isDarkroom ? '#13161d' : '#ffffff',
                        borderColor: isDarkroom ? '#373f50' : '#c8c4b8',
                        borderRadius: 6,
                        fontSize: 12,
                        fontFamily: 'Be Vietnam Pro, sans-serif',
                        color: isDarkroom ? '#f3f4f6' : '#111318',
                      }}
                      formatter={(val: any, name: any) => [
                        formatCurrency(Number(val || 0)),
                        name === 'booking'
                          ? 'Booking'
                          : name === 'subscription'
                            ? 'Plus/Pro'
                            : 'Tổng ngày',
                      ]}
                    />
                    <Bar
                      dataKey="booking"
                      stackId="rev"
                      fill="#e94560"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="subscription"
                      stackId="rev"
                      fill="#2563eb"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                    />
                    <Line
                      type="monotone"
                      dataKey="total"
                      stroke={isDarkroom ? '#f59e0b' : '#111318'}
                      strokeWidth={2}
                      dot={{ r: 3, strokeWidth: 1.5 }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="pt-3 border-t border-[var(--adm-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--adm-ink-soft)]">
                    <span className="w-2.5 h-2.5 bg-[#e94560] rounded-[2px]" />
                    Đặt lịch Booking
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--adm-ink-soft)]">
                    <span className="w-2.5 h-2.5 bg-[#2563eb] rounded-[2px]" />
                    Gói Plus / Pro
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--adm-ink-soft)]">
                    <span
                      className="w-3 h-0.5"
                      style={{ backgroundColor: isDarkroom ? '#f59e0b' : '#111318' }}
                    />
                    Tổng theo ngày
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/admin/transactions')}
                  className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
                >
                  Xem sổ giao dịch &rarr;
                </button>
              </div>
            </div>
          )}

          {/* RIGHT 4 COLS: Revenue Mix Pie + Exposure Strip Booking Funnel */}
          {prefs.visibleWidgets.booking_funnel && (
            <div
              className={`${
                showFinance && prefs.visibleWidgets.revenue ? 'xl:col-span-4' : 'xl:col-span-12'
              } flex flex-col gap-4`}
            >
              {/* Revenue Split with Recharts Pie */}
              {showFinance && (
                <div className="telemetry-panel p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[var(--adm-ink)]">
                      Cơ cấu nguồn thu
                    </span>
                    <span className="font-mono-tech text-xs font-semibold text-[var(--adm-muted)]">
                      {txSummary?.paid_count ?? 0} giao dịch
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-28 h-28 flex-shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={
                              revenueSummary.gross + revenueSummary.subRev > 0
                                ? revenueSummary.pieData
                                : [{ name: 'Chưa có dữ liệu', value: 1, color: chartGridStroke }]
                            }
                            dataKey="value"
                            innerRadius={30}
                            outerRadius={46}
                            paddingAngle={2}
                            stroke="none"
                          >
                            {(revenueSummary.gross + revenueSummary.subRev > 0
                              ? revenueSummary.pieData
                              : [{ color: chartGridStroke }]
                            ).map((entry, i) => (
                              <Cell key={i} fill={entry.color} />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            contentStyle={{
                              backgroundColor: isDarkroom ? '#13161d' : '#ffffff',
                              borderColor: isDarkroom ? '#373f50' : '#c8c4b8',
                              borderRadius: 6,
                              fontSize: 11,
                              fontFamily: 'Be Vietnam Pro, sans-serif',
                            }}
                            formatter={(val: any) => formatCurrency(Number(val || 0))}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 text-xs">
                      <div>
                        <div className="flex justify-between font-semibold">
                          <span className="text-[var(--adm-ink-soft)] flex items-center gap-1.5">
                            <span className="w-2 h-2 bg-[#e94560] rounded-[2px]" />
                            Booking
                          </span>
                          <span className="font-mono-tech text-[var(--adm-ink)]">
                            {revenueSummary.bookingPct}%
                          </span>
                        </div>
                        <div className="font-mono-tech text-[11px] text-[var(--adm-muted)] pl-3.5">
                          {formatCurrency(revenueSummary.bookingRev)}
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between font-semibold">
                          <span className="text-[var(--adm-ink-soft)] flex items-center gap-1.5">
                            <span className="w-2 h-2 bg-[#2563eb] rounded-[2px]" />
                            Plus / Pro
                          </span>
                          <span className="font-mono-tech text-[var(--adm-ink)]">
                            {revenueSummary.subPct}%
                          </span>
                        </div>
                        <div className="font-mono-tech text-[11px] text-[var(--adm-muted)] pl-3.5">
                          {formatCurrency(revenueSummary.subRev)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Booking Status Exposure Strip */}
              {showOps && (
                <div className="telemetry-panel p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-[var(--adm-ink)]">
                        Phân bổ trạng thái đặt lịch
                      </span>
                      <span className="font-mono-tech text-xs font-bold text-[var(--adm-ink)]">
                        {bookingStatsQuery.data?.total ?? 0} đơn
                      </span>
                    </div>

                    <div className="w-full h-3 rounded-[3px] overflow-hidden flex bg-[var(--adm-surface-alt)] border border-[var(--adm-border)] mb-3">
                      {bookingFunnelData.map((b) =>
                        b.count > 0 ? (
                          <div
                            key={b.key}
                            title={`${b.meta.label}: ${b.count} (${b.pct}%)`}
                            style={{ width: `${b.pct}%`, backgroundColor: b.meta.color }}
                            className="h-full"
                          />
                        ) : null,
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {bookingFunnelData.map((b) => (
                        <div
                          key={b.key}
                          className="flex items-center justify-between px-2 py-1 rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] text-[11px]"
                        >
                          <span className="flex items-center gap-1.5 text-[var(--adm-ink-soft)] truncate">
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: b.meta.color }}
                            />
                            {b.meta.label}
                          </span>
                          <span className="font-mono-tech font-bold text-[var(--adm-ink)] ml-1">
                            {b.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Customer & Account Telemetry Footer */}
                  <div className="mt-3 pt-3 border-t border-[var(--adm-border)] flex items-center justify-between text-[11px]">
                    <span className="text-[var(--adm-muted)]">
                      Khách hàng:{' '}
                      <strong className="font-mono-tech text-[var(--adm-ink)]">
                        {customersQuery.data?.totalCustomers?.toLocaleString('vi-VN') ?? 0}
                      </strong>{' '}
                      ({customersQuery.data?.linkedPercentage ?? 0}% có tài khoản)
                    </span>
                    <span className="font-mono-tech text-emerald-600 font-semibold">
                      +{accountsQuery.data?.thisWeekTotal ?? 0} TK tuần này
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 3. STUDIO ASSETS: FRAME TELEMETRY & VIP MEMBERS */}
      {prefs.visibleWidgets.frames_vip && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {showOps && (
            <div className="lg:col-span-7 telemetry-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--adm-border)]">
                <div>
                  <span className="text-xs font-medium text-[var(--adm-muted)]">
                    Thống kê kho khung ảnh
                  </span>
                  <h2 className="font-display-tech text-lg font-bold text-[var(--adm-ink)]">
                    Kho Frame & Top mẫu phổ biến
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-[var(--adm-muted)]">
                    Đang bật:{' '}
                    <strong className="font-mono-tech text-[var(--adm-ink)]">
                      {frameStatsQuery.data?.activeFrames ?? 0}/
                      {frameStatsQuery.data?.totalFrames ?? 0}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/frames')}
                    className="font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
                  >
                    Quản lý Frame &rarr;
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Recharts Horizontal BarChart */}
                <div className="md:col-span-6 h-[220px]">
                  {topFramesData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        layout="vertical"
                        data={topFramesData}
                        margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke={chartGridStroke}
                        />
                        <XAxis
                          type="number"
                          tick={{ fill: chartTickColor, fontSize: 10, fontFamily: 'JetBrains Mono' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="shortName"
                          width={96}
                          tick={{ fill: chartTickColor, fontSize: 11, fontFamily: 'Be Vietnam Pro' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <RechartsTooltip
                          contentStyle={{
                            backgroundColor: isDarkroom ? '#13161d' : '#ffffff',
                            borderColor: isDarkroom ? '#373f50' : '#c8c4b8',
                            borderRadius: 6,
                            fontSize: 11,
                            fontFamily: 'Be Vietnam Pro, sans-serif',
                          }}
                          formatter={(v: any) => [`${Number(v || 0).toLocaleString('vi-VN')} lượt`, 'Sử dụng']}
                        />
                        <Bar dataKey="usage" fill="#e94560" radius={[0, 3, 3, 0]} barSize={16} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-[var(--adm-muted)]">
                      Chưa có dữ liệu sử dụng Frame
                    </div>
                  )}
                </div>

                {/* Crisp Thumbnail Leaderboard */}
                <div className="md:col-span-6 space-y-2">
                  {topFramesData.map((f, idx) => (
                    <div
                      key={f.id}
                      onClick={() => navigate('/admin/frames')}
                      className="flex items-center gap-2.5 p-2 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] hover:border-[var(--adm-accent)]/50 transition-colors cursor-pointer"
                    >
                      <span className="font-mono-tech text-[11px] font-bold text-[var(--adm-muted)] w-4">
                        0{idx + 1}
                      </span>
                      <img
                        src={f.thumb}
                        alt={f.name}
                        className="w-8 h-10 rounded-[4px] object-cover border border-[var(--adm-border)] flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[var(--adm-ink)] truncate">
                          {f.name}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[var(--adm-muted)] flex items-center gap-2">
                          <span>{f.usage.toLocaleString('vi-VN')} lượt</span>
                          <span>·</span>
                          <span className="text-amber-500">★ {f.rating.toFixed(1)}</span>
                        </div>
                      </div>
                      <span className="font-mono-tech text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] border border-[var(--adm-border)] text-[var(--adm-ink-soft)]">
                        {f.tier}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Right 5 cols: VIP Subscriptions Telemetry */}
          {showFinance && (
            <div
              className={`${showOps ? 'lg:col-span-5' : 'lg:col-span-12'} telemetry-panel p-5 flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--adm-border)]">
                  <div>
                    <span className="text-xs font-medium text-[var(--adm-muted)]">
                      Gói thành viên Plus & Pro
                    </span>
                    <h2 className="font-display-tech text-lg font-bold text-[var(--adm-ink)]">
                      Hội viên đăng ký & Doanh thu gói
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/subscriptions')}
                    className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
                  >
                    Quản lý gói &rarr;
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5 mb-4">
                  <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
                    <div className="text-[11px] font-medium text-[var(--adm-muted)]">Đang hoạt động</div>
                    <div className="font-mono-tech text-xl font-bold text-[var(--adm-ink)] mt-0.5">
                      {subscriptionQuery.data?.active_counts?.total_active ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
                    <div className="text-[11px] font-medium text-fuchsia-500">Hạng Plus</div>
                    <div className="font-mono-tech text-xl font-bold text-[var(--adm-ink)] mt-0.5">
                      {subscriptionQuery.data?.active_counts?.plus ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
                    <div className="text-[11px] font-medium text-amber-500">Hạng Pro VIP</div>
                    <div className="font-mono-tech text-xl font-bold text-[var(--adm-ink)] mt-0.5">
                      {subscriptionQuery.data?.active_counts?.pro ?? 0}
                    </div>
                  </div>
                </div>

                <div className="text-xs font-semibold text-[var(--adm-muted)] mb-2">
                  Kích hoạt gần đây
                </div>
                <div className="divide-y divide-[var(--adm-border)]">
                  {(subscriptionQuery.data?.recent_subscribers || []).slice(0, 4).map((sub) => (
                    <div key={sub.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--adm-ink)] truncate">
                          {sub.account?.username || sub.account?.email || 'Thành viên'}
                        </div>
                        <div className="text-[11px] text-[var(--adm-muted)] truncate">
                          {sub.plan?.name || sub.tier.toUpperCase()} · Hết hạn{' '}
                          <span className="font-mono-tech">
                            {sub.current_period_end
                              ? dayjs(sub.current_period_end).format('DD/MM/YY')
                              : '—'}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`font-mono-tech text-[10px] font-bold px-2 py-0.5 rounded-[3px] uppercase border ${
                          sub.tier === 'pro'
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                            : 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-500'
                        }`}
                      >
                        {sub.tier}
                      </span>
                    </div>
                  ))}
                  {(!subscriptionQuery.data?.recent_subscribers ||
                    subscriptionQuery.data.recent_subscribers.length === 0) && (
                    <div className="py-6 text-center text-xs text-[var(--adm-muted)]">
                      Chưa có hội viên đăng ký gần đây
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. LIVE BOOKING LEDGER & COMMUNITY PULSE */}
      {prefs.visibleWidgets.community_tasks && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 telemetry-panel overflow-hidden">
            <div className="telemetry-panel-header px-5 py-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[var(--adm-muted)]">
                  Cập nhật đơn đặt lịch
                </span>
                <h2 className="font-display-tech text-base font-bold text-[var(--adm-ink)]">
                  Đơn đặt lịch Booking mới nhất
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/bookings')}
                className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
              >
                Xem tất cả &rarr;
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--adm-surface-alt)] text-[var(--adm-muted)]">
                    <th className="px-5 py-2.5">Mã & Khách hàng</th>
                    <th className="px-4 py-2.5">Sự kiện & Khung giờ</th>
                    <th className="px-4 py-2.5 text-right">Tổng tiền</th>
                    <th className="px-5 py-2.5 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--adm-border)] text-xs">
                  {(recentBookingsQuery.data?.data || []).map((bk: BookingResponse) => {
                    const st = BOOKING_STATUS_META[bk.status] || {
                      label: bk.status,
                      pillClass: 'border-slate-400/30 bg-slate-500/10 text-slate-500',
                    }
                    return (
                      <tr
                        key={bk.id}
                        onClick={() => navigate('/admin/bookings')}
                        className="hover:bg-[var(--adm-surface-hover)] transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3">
                          <div className="font-semibold text-[var(--adm-ink)]">{bk.contact_name}</div>
                          <div className="font-mono-tech text-[11px] text-[var(--adm-muted)]">
                            #{bk.id.slice(0, 8).toUpperCase()} · {bk.phone}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--adm-ink-soft)]">{bk.event_type}</div>
                          <div className="font-mono-tech text-[11px] text-[var(--adm-muted)]">
                            {dayjs(bk.start_at).format('DD/MM/YY HH:mm')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tech font-bold text-[var(--adm-ink)]">
                          {formatCurrency(bk.total)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold border ${st.pillClass}`}
                          >
                            {st.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                  {(!recentBookingsQuery.data?.data ||
                    recentBookingsQuery.data.data.length === 0) && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-8 text-center text-xs text-[var(--adm-muted)]"
                      >
                        Chưa có đơn đặt lịch nào
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 telemetry-panel p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--adm-border)]">
                <div>
                  <span className="text-xs font-medium text-[var(--adm-muted)]">
                    Tương tác người dùng
                  </span>
                  <h2 className="font-display-tech text-base font-bold text-[var(--adm-ink)]">
                    Sức khỏe cộng đồng
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/reviews')}
                  className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
                >
                  Bài viết &rarr;
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
                  <div className="text-[11px] font-medium text-[var(--adm-muted)]">Tổng bài đăng</div>
                  <div className="font-mono-tech text-2xl font-bold text-[var(--adm-ink)] mt-1">
                    {reviewsMetricsQuery.data?.totalPosts?.toLocaleString('vi-VN') ?? 0}
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)] mt-0.5">
                    Đang ẩn: <span className="font-mono-tech">{reviewsMetricsQuery.data?.hiddenPosts ?? 0}</span>
                  </div>
                </div>

                <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
                  <div className="text-[11px] font-medium text-[var(--adm-muted)]">Đánh giá trung bình</div>
                  <div className="font-mono-tech text-2xl font-bold text-amber-500 mt-1">
                    {Number(reviewsMetricsQuery.data?.averageRating ?? 0).toFixed(1)}
                    <span className="text-xs text-[var(--adm-muted)]">/5</span>
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)] mt-0.5">
                    Từ phản hồi khách
                  </div>
                </div>

                <div className="col-span-2 p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--adm-muted)]">
                      Tổng lượt tương tác xã hội
                    </div>
                    <div className="font-mono-tech text-2xl font-bold text-[var(--adm-ink)] mt-0.5">
                      {reviewsMetricsQuery.data?.totalInteractions?.toLocaleString('vi-VN') ?? 0}
                    </div>
                  </div>
                  <Heart className="w-6 h-6 text-[var(--adm-accent)]" />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold text-[var(--adm-ink)]">Trạng thái kiểm duyệt</div>
                <div className="text-[11px] text-[var(--adm-muted)]">
                  {urgentCounts.pendingMod > 0
                    ? `${urgentCounts.pendingMod} nội dung đang chờ xem xét`
                    : 'Không có báo cáo tồn đọng'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/moderation')}
                className="px-3 py-1.5 rounded-[4px] bg-[var(--adm-ink)] text-[var(--adm-bg)] text-xs font-semibold cursor-pointer hover:opacity-90"
              >
                Kiểm duyệt
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 5. PINNED MODULE DOCK & FULL CLONED ADMIN DIRECTORY */}
      <section className="telemetry-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--adm-border)]">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[var(--adm-accent)]" />
            <h2 className="font-display-tech text-base font-bold text-[var(--adm-ink)]">
              {directoryExpanded
                ? `Toàn bộ chức năng quản trị (${ADMIN_DIRECTORY.length} mục)`
                : `Lối tắt đã ghim (${pinnedModules.length})`}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDirectoryExpanded((v) => !v)}
              className="text-xs font-semibold text-[var(--adm-accent)] hover:underline cursor-pointer"
            >
              {directoryExpanded ? 'Thu gọn danh sách' : `Xem toàn bộ (${ADMIN_DIRECTORY.length})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {(directoryExpanded ? ADMIN_DIRECTORY : pinnedModules).map((mod) => {
            const Icon = mod.icon
            const isPinned = prefs.pinnedShortcuts.includes(mod.path)
            return (
              <div
                key={mod.path}
                className="group relative flex flex-col justify-between p-3.5 rounded-[6px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] hover:border-[var(--adm-accent)] transition-colors"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono-tech text-[11px] font-semibold text-[var(--adm-muted)]">
                    #{mod.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {directoryExpanded && (
                      <button
                        type="button"
                        onClick={() => togglePin(mod.path)}
                        title={isPinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                        className={`p-1 rounded cursor-pointer ${
                          isPinned
                            ? 'text-[var(--adm-accent)]'
                            : 'text-[var(--adm-muted)] hover:text-[var(--adm-ink)]'
                        }`}
                      >
                        {isPinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
                      </button>
                    )}
                    <Icon className="w-4 h-4 text-[var(--adm-accent)]" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(mod.path)}
                  className="text-left cursor-pointer focus:outline-none"
                >
                  <div className="text-xs font-bold text-[var(--adm-ink)] group-hover:text-[var(--adm-accent)] transition-colors flex items-center justify-between gap-1">
                    <span className="truncate">{mod.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 opacity-60 group-hover:opacity-100" />
                  </div>
                  <div className="text-[11px] text-[var(--adm-muted)] truncate mt-0.5">
                    {mod.desc}
                  </div>
                </button>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export default AdminPage


