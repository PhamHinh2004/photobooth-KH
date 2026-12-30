import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Aperture,
  CalendarClock,
  Clock,
  Command,
  Crown,
  Flame,
  FolderKanban,
  Headphones,
  LayoutDashboard,
  LogOut,
  Moon,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  ShieldAlert,
  Star,
  Store,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { ConfigProvider, Dropdown, Modal, notification as antdNotification, theme as antdTheme } from 'antd'
import NotificationButton from '@/shared/components/notifications/NotificationButton'
import { useAuthStore } from '@/shared/stores/auth.store'
import { useAdminThemeStore } from '@/shared/stores/admin-theme.store'
import { useNotificationStore } from '@/shared/stores/notification.store'
import { bookingApi } from '@/features/booking/api/booking.api'
import { reviewsAdminApi } from '@/features/admin/api/reviews.admin.api'
import { driveExportsAdminApi } from '@/features/admin/api/driveExports.admin.api'

interface NavItem {
  key: string
  code: string
  label: string
  path: string
  icon: React.ComponentType<{ className?: string }>
  badgeCount?: number
  keywords?: string
}

const AdminLayout = () => {
  const [collapsed, setCollapsed] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuthStore()
  const { mode, toggleMode } = useAdminThemeStore()
  const lastAdminAlertIdRef = useRef<string | null>(null)

  useEffect(() => {
    const unsubscribe = useNotificationStore.subscribe((state) => {
      const alert = state.latestAdminAlert
      if (!alert || alert.id === lastAdminAlertIdRef.current) return
      lastAdminAlertIdRef.current = alert.id

      const isPrestartReminder = alert.type === 'BOOKING_PRESTART_REMINDER'
      antdNotification.open({
        message: isPrestartReminder
          ? 'Sắp tới giờ chụp Booking (còn <= 15 phút)!'
          : alert.type === 'BOOKING_CONFIRMED'
            ? 'Có đơn đặt lịch mới vừa thanh toán!'
            : alert.type === 'BOOKING_CANCELLED'
              ? 'Có khách vừa hủy lịch đặt!'
              : 'Thông báo điều phối Booking',
        description:
          alert.message ||
          `${alert.event_type || 'Sự kiện'} • ${alert.contact_name || ''}`.trim(),
        icon: isPrestartReminder ? <Clock className="w-5 h-5 text-amber-500" /> : undefined,
        duration: isPrestartReminder ? 12 : 6,
        placement: 'topRight',
        onClick: () => {
          navigate('/admin/bookings')
        },
      })
      state.dismissAdminAlert()
    })
    return unsubscribe
  }, [navigate])

  useEffect(() => {
    if (!user || user.role?.toLowerCase() !== 'admin') {
      navigate('/', { replace: true })
    }
  }, [navigate, user])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const { data: bookingStats } = useQuery({
    queryKey: ['admin-rail-booking-stats'],
    queryFn: bookingApi.getAdminBookingStats,
    enabled: Boolean(user && user.role?.toLowerCase() === 'admin'),
    staleTime: 60_000,
  })

  const { data: moderationQueue } = useQuery({
    queryKey: ['admin-rail-moderation-queue'],
    queryFn: reviewsAdminApi.getModerationQueue,
    enabled: Boolean(user && user.role?.toLowerCase() === 'admin'),
    staleTime: 60_000,
  })

  const { data: merchantOverview } = useQuery({
    queryKey: ['admin-rail-merchant-overview'],
    queryFn: bookingApi.getAdminMerchantOverview,
    enabled: Boolean(user && user.role?.toLowerCase() === 'admin'),
    staleTime: 60_000,
  })

  const { data: driveOverview } = useQuery({
    queryKey: ['admin-rail-drive-overview'],
    queryFn: () => driveExportsAdminApi.getList({ page: 1, limit: 1 }),
    enabled: Boolean(user && user.role?.toLowerCase() === 'admin'),
    staleTime: 60_000,
  })

  const menuSections: { code: string; title: string; items: NavItem[] }[] = useMemo(
    () => [
      {
        code: '01',
        title: 'Vận hành chính',
        items: [
          {
            key: 'dashboard',
            code: '01',
            icon: LayoutDashboard,
            label: 'Tổng quan vận hành',
            path: '/admin',
            keywords: 'dashboard tong quan home',
          },
          {
            key: 'frames',
            code: '02',
            icon: Aperture,
            label: 'Kho Frame & Style',
            path: '/admin/frames',
            keywords: 'frame khung anh type style',
          },
          {
            key: 'accounts',
            code: '03',
            icon: UserCheck,
            label: 'Tài khoản hệ thống',
            path: '/admin/accounts',
            keywords: 'account tai khoan phan quyen',
          },
          {
            key: 'customers',
            code: '04',
            icon: Users,
            label: 'Hồ sơ khách hàng',
            path: '/admin/customers',
            keywords: 'customer khach hang',
          },
          {
            key: 'chat',
            code: '05',
            icon: Headphones,
            label: 'Hỗ trợ trực tuyến',
            path: '/admin/chat',
            keywords: 'chat ho tro live',
          },
          {
            key: 'drive-folders',
            code: '06',
            icon: FolderKanban,
            label: 'Thư mục Google Drive',
            path: '/admin/drive-folders',
            badgeCount: driveOverview?.stats?.failed || 0,
            keywords: 'google drive folder album nhom luu tru xoa 7 ngay',
          },
        ],
      },
      {
        code: '02',
        title: 'Dịch vụ & Doanh thu',
        items: [
          {
            key: 'subscriptions',
            code: '06',
            icon: Crown,
            label: 'Gói Plus / Pro',
            path: '/admin/subscriptions',
            keywords: 'subscription vip plus pro',
          },
          {
            key: 'bookings',
            code: '07',
            icon: CalendarClock,
            label: 'Quản lý Đặt lịch',
            path: '/admin/bookings',
            badgeCount: bookingStats?.pending_payment || 0,
            keywords: 'booking dat lich su kien',
          },
          {
            key: 'addons',
            code: '08',
            icon: PackagePlus,
            label: 'Bảng giá & Add-ons',
            path: '/admin/addons',
            keywords: 'addon dich vu phu kien bang gia pricing travel fee',
          },
          {
            key: 'transactions',
            code: '09',
            icon: Receipt,
            label: 'Giao dịch ZaloPay',
            path: '/admin/transactions',
            keywords: 'transaction giao dich thanh toan',
          },
          {
            key: 'merchant',
            code: '10',
            icon: Store,
            label: 'Merchant & Hoàn tiền',
            path: '/admin/merchant',
            badgeCount: merchantOverview?.reconciliation?.pending_refund_requests || 0,
            keywords: 'merchant refund doi soat hoan tien',
          },
        ],
      },
      {
        code: '03',
        title: 'Cộng đồng',
        items: [
          {
            key: 'community-posts',
            code: '11',
            icon: Star,
            label: 'Bài viết & Đánh giá',
            path: '/admin/reviews',
            keywords: 'review bai viet danh gia',
          },
          {
            key: 'community-moderation',
            code: '12',
            icon: ShieldAlert,
            label: 'Kiểm duyệt nội dung',
            path: '/admin/moderation',
            badgeCount: moderationQueue?.total || 0,
            keywords: 'moderation kiem duyet report',
          },
          {
            key: 'community-trending',
            code: '13',
            icon: Flame,
            label: 'Bảng xu hướng',
            path: '/admin/trending',
            keywords: 'trending xu huong',
          },
        ],
      },
    ],
    [bookingStats, moderationQueue, merchantOverview, driveOverview],
  )

  const allNavItems = useMemo(() => menuSections.flatMap((s) => s.items), [menuSections])

  const currentNavItem = useMemo(
    () =>
      allNavItems.find((item) =>
        item.path === '/admin'
          ? location.pathname === '/admin'
          : location.pathname === item.path || location.pathname.startsWith(item.path),
      ),
    [allNavItems, location.pathname],
  )

  const filteredCommands = useMemo(() => {
    const q = commandQuery.trim().toLowerCase()
    const quickTools = [
      { key: 'tool-import', code: 'A1', label: 'Import Frame PNG (Tự đục lỗ)', path: '/admin/frame-import', icon: Aperture, keywords: 'import frame png' },
      { key: 'tool-editor', code: 'A2', label: 'Mở Canvas Frame Editor', path: '/admin/frame-editor', icon: Activity, keywords: 'canvas editor frame' },
      { key: 'tool-wizard', code: 'A3', label: 'Tạo Frame Wizard 5 bước', path: '/admin/create-frame', icon: Aperture, keywords: 'wizard create frame' },
    ]
    const pool = [...allNavItems, ...quickTools]
    if (!q) return pool
    return pool.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.path.toLowerCase().includes(q) ||
        (i.keywords || '').toLowerCase().includes(q),
    )
  }, [allNavItems, commandQuery])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const userDropdownItems = [
    {
      key: 'dashboard',
      label: 'Tổng quan vận hành',
      icon: <LayoutDashboard className="w-4 h-4" />,
      onClick: () => navigate('/admin'),
    },
    {
      key: 'theme',
      label: mode === 'daylight' ? 'Chuyển sang giao diện Tối' : 'Chuyển sang giao diện Sáng',
      icon: mode === 'daylight' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />,
      onClick: toggleMode,
    },
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <LogOut className="w-4 h-4" />,
      danger: true,
      onClick: handleLogout,
    },
  ]

  if (!user || user.role?.toLowerCase() !== 'admin') return null

  const isChatPage = location.pathname.startsWith('/admin/chat')
  const isDarkroom = mode === 'darkroom'

  return (
    <ConfigProvider
      theme={{
        algorithm: isDarkroom ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: isDarkroom ? '#f43f5e' : '#e94560',
          borderRadius: 6,
          colorBgContainer: isDarkroom ? '#13161d' : '#ffffff',
          colorBgElevated: isDarkroom ? '#191d26' : '#ffffff',
          colorBorder: isDarkroom ? '#262b36' : '#e2e0d8',
          fontFamily: "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        },
      }}
    >
      <div
        data-admin-theme={mode}
        className="admin-console-root flex h-screen font-sans overflow-hidden transition-colors duration-200"
      >
        <aside
          style={{
            backgroundColor: 'var(--adm-surface)',
            borderColor: 'var(--adm-border)',
          }}
          className={`border-r transition-all duration-300 ease-in-out flex flex-col flex-shrink-0 ${
            collapsed ? 'w-[74px]' : 'w-[252px]'
          }`}
        >
          <div
            style={{ borderColor: 'var(--adm-border)' }}
            className="h-14 flex items-center justify-between px-3.5 border-b"
          >
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="flex items-center gap-2.5 truncate cursor-pointer focus:outline-none"
            >
              <div className="w-8 h-8 rounded bg-[var(--adm-accent)] text-white flex items-center justify-center flex-shrink-0 font-bold text-xs tracking-tight">
                KH
              </div>
              {!collapsed && (
                <div className="text-left leading-tight">
                  <div className="font-display-tech font-bold text-sm tracking-tight text-[var(--adm-ink)]">
                    KH Photobooth
                  </div>
                  <div className="text-[11px] font-medium text-[var(--adm-muted)]">
                    Trang quản trị
                  </div>
                </div>
              )}
            </button>
          </div>

          <nav className="flex-1 py-3 px-2.5 overflow-y-auto space-y-4">
            {menuSections.map((section) => (
              <div key={section.code}>
                {!collapsed && (
                  <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--adm-muted)]">
                    {section.title}
                  </div>
                )}
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon
                    const isActive =
                      item.path === '/admin'
                        ? location.pathname === '/admin'
                        : location.pathname === item.path ||
                          location.pathname.startsWith(item.path)

                    return (
                      <NavLink
                        key={item.key}
                        to={item.path}
                        title={collapsed ? item.label : undefined}
                        className={`group relative flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[6px] text-[13px] transition-colors ${
                          isActive
                            ? 'bg-[var(--adm-accent-soft)] text-[var(--adm-accent)] font-semibold'
                            : 'text-[var(--adm-ink-soft)] hover:bg-[var(--adm-surface-hover)] hover:text-[var(--adm-ink)] font-medium'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--adm-accent)]" />
                        )}

                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 flex-shrink-0 ${
                              isActive
                                ? 'text-[var(--adm-accent)]'
                                : 'text-[var(--adm-muted)] group-hover:text-[var(--adm-ink)]'
                            }`}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </div>

                        {!collapsed && item.badgeCount && item.badgeCount > 0 ? (
                          <span className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--adm-accent)] text-white leading-none">
                            {item.badgeCount > 99 ? '99+' : item.badgeCount}
                          </span>
                        ) : null}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div style={{ borderColor: 'var(--adm-border)' }} className="p-2.5 border-t">
            <div
              style={{
                backgroundColor: 'var(--adm-surface-alt)',
                borderColor: 'var(--adm-border)',
              }}
              className={`border rounded-[6px] p-2 flex items-center ${
                collapsed ? 'justify-center' : 'gap-2.5'
              }`}
            >
              <div className="relative w-7 h-7 rounded bg-[var(--adm-accent)] text-white flex items-center justify-center font-mono-tech font-bold text-xs flex-shrink-0">
                {user.name?.charAt(0).toUpperCase() || 'A'}
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--adm-surface-alt)]" />
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--adm-ink)] truncate">
                    {user.name || 'Admin'}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-medium truncate">
                    {isDarkroom ? 'Chế độ tối · Trực tuyến' : 'Chế độ sáng · Trực tuyến'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header
            style={{
              backgroundColor: 'var(--adm-surface)',
              borderColor: 'var(--adm-border)',
            }}
            className="h-14 border-b flex items-center justify-between px-4 lg:px-6 flex-shrink-0 gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setCollapsed(!collapsed)}
                aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                className="p-1.5 rounded-[4px] border border-[var(--adm-border)] text-[var(--adm-muted)] hover:text-[var(--adm-ink)] hover:bg-[var(--adm-surface-hover)] transition-colors cursor-pointer"
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              <div className="hidden sm:flex items-center gap-2 text-xs truncate">
                <span className="text-[var(--adm-muted)]">Quản trị</span>
                <span className="text-[var(--adm-border-strong)]">/</span>
                <span className="font-semibold text-[var(--adm-ink)] truncate">
                  {currentNavItem?.label || 'Chi tiết phân hệ'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCommandQuery('')
                  setCommandOpen(true)
                }}
                className="hidden md:inline-flex items-center gap-2.5 px-3 py-1.5 rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] hover:border-[var(--adm-border-strong)] text-xs text-[var(--adm-muted)] hover:text-[var(--adm-ink)] transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm nhanh chức năng...</span>
                <kbd className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded border border-[var(--adm-border)] bg-[var(--adm-surface)] text-[var(--adm-ink-soft)]">
                  Ctrl K
                </kbd>
              </button>

              <button
                type="button"
                onClick={toggleMode}
                aria-label={isDarkroom ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
                title={isDarkroom ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] hover:border-[var(--adm-border-strong)] text-xs font-medium text-[var(--adm-ink)] transition-colors cursor-pointer"
              >
                {isDarkroom ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden lg:inline">Giao diện Sáng</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-700" />
                    <span className="hidden lg:inline">Giao diện Tối</span>
                  </>
                )}
              </button>

              <NotificationButton />

              <Dropdown
                menu={{ items: userDropdownItems }}
                placement="bottomRight"
                trigger={['click']}
              >
                <button
                  type="button"
                  className="flex items-center gap-2 py-1 pl-1.5 pr-2.5 rounded-[4px] border border-[var(--adm-border)] bg-[var(--adm-surface-alt)] hover:border-[var(--adm-border-strong)] transition-colors cursor-pointer"
                >
                  <div className="w-7 h-7 rounded bg-[var(--adm-accent)] text-white flex items-center justify-center font-bold text-xs">
                    {user.name?.charAt(0).toUpperCase() || 'A'}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <div className="text-xs font-semibold text-[var(--adm-ink)]">
                      {user.name || 'Admin'}
                    </div>
                    <div className="text-[10px] font-medium text-[var(--adm-muted)]">
                      Quản trị viên
                    </div>
                  </div>
                </button>
              </Dropdown>
            </div>
          </header>

          <div
            className={`admin-telemetry-canvas admin-console-content flex-1 min-h-0 ${
              isChatPage ? 'overflow-hidden p-0' : 'overflow-auto p-4 lg:p-6'
            }`}
          >
            <Outlet />
          </div>
        </main>

        <Modal
          open={commandOpen}
          onCancel={() => setCommandOpen(false)}
          footer={null}
          closable={false}
          width={540}
          styles={{ body: { padding: 0 } }}
        >
          <div className="border border-[var(--adm-border)] rounded-[6px] overflow-hidden bg-[var(--adm-surface)]">
            <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-[var(--adm-border)] bg-[var(--adm-surface-alt)]">
              <Command className="w-4 h-4 text-[var(--adm-accent)]" />
              <input
                autoFocus
                type="text"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredCommands[0]) {
                    navigate(filteredCommands[0].path)
                    setCommandOpen(false)
                  }
                }}
                placeholder="Gõ tên phân hệ hoặc đường dẫn (/admin/bookings, frame...)"
                className="flex-1 bg-transparent text-sm text-[var(--adm-ink)] placeholder:text-[var(--adm-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="p-1 text-[var(--adm-muted)] hover:text-[var(--adm-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--adm-border)]">
              {filteredCommands.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono-tech text-[var(--adm-muted)]">
                  NO MATCHING MODULE FOUND
                </div>
              ) : (
                filteredCommands.map((cmd) => {
                  const Icon = cmd.icon
                  return (
                    <button
                      key={cmd.key}
                      type="button"
                      onClick={() => {
                        navigate(cmd.path)
                        setCommandOpen(false)
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--adm-surface-hover)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded border border-[var(--adm-border)] text-[var(--adm-muted)]">
                          {cmd.code}
                        </span>
                        <Icon className="w-4 h-4 text-[var(--adm-accent)] flex-shrink-0" />
                        <span className="text-sm font-medium text-[var(--adm-ink)] truncate">
                          {cmd.label}
                        </span>
                      </div>
                      <span className="font-mono-tech text-[11px] text-[var(--adm-muted)] flex-shrink-0">
                        {cmd.path}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </Modal>
      </div>
    </ConfigProvider>
  )
}

export default AdminLayout
