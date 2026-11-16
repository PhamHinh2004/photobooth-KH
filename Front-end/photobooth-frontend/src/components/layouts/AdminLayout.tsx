import { useEffect, useState } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  DashboardOutlined,
  UserOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  TeamOutlined,
  StarOutlined,
  PictureOutlined,


  FireOutlined,
  SafetyCertificateOutlined,
  CustomerServiceOutlined,
  CalendarOutlined,
  AppstoreAddOutlined,
  TransactionOutlined,
  ShopOutlined,
  CrownOutlined,
} from '@ant-design/icons'
import { useAuthStore } from '@/stores/auth.store'
import { Dropdown } from 'antd'
import NotificationButton from '@/components/notifications/NotificationButton'

const AdminLayout = () => {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuthStore()

  useEffect(() => {
    if (!user || user.role?.toLowerCase() !== 'admin') {
      navigate('/', { replace: true })
    }
  }, [navigate, user])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const menuSections = [
    {
      title: '',
      items: [
        { key: 'dashboard', icon: <DashboardOutlined />, label: 'Dashboard', path: '/admin' },
        { key: 'frames', icon: <PictureOutlined />, label: 'Quản lý Frame', path: '/admin/frames' },


        { key: 'accounts', icon: <UserOutlined />, label: 'Quản lý tài khoản', path: '/admin/accounts' },
        { key: 'customers', icon: <TeamOutlined />, label: 'Quản lý khách hàng', path: '/admin/customers' },
        { key: 'chat', icon: <CustomerServiceOutlined />, label: 'Hỗ trợ khách hàng', path: '/admin/chat' },
      ],
    },
    {
      title: 'DỊCH VỤ & DOANH THU',
      items: [
        { key: 'subscriptions', icon: <CrownOutlined />, label: 'Gói Plus / Pro', path: '/admin/subscriptions' },
        { key: 'bookings', icon: <CalendarOutlined />, label: 'Quản lý Đặt lịch', path: '/admin/bookings' },
        { key: 'addons', icon: <AppstoreAddOutlined />, label: 'Quản lý Add-ons', path: '/admin/addons' },
        { key: 'transactions', icon: <TransactionOutlined />, label: 'Quản lý Giao dịch', path: '/admin/transactions' },
        { key: 'merchant', icon: <ShopOutlined />, label: 'Quản lý Merchant', path: '/admin/merchant' },
      ],
    },
    {
      title: 'CỘNG ĐỒNG',
      items: [
        { key: 'community-posts', icon: <StarOutlined />, label: 'Bài viết & đánh giá', path: '/admin/reviews' },
        { key: 'community-moderation', icon: <SafetyCertificateOutlined />, label: 'Kiểm duyệt', path: '/admin/moderation' },
        { key: 'community-trending', icon: <FireOutlined />, label: 'Xu hướng', path: '/admin/trending' },
      ],
    },
  ]

  const userDropdownItems = [
    {
      key: 'profile',
      label: 'Thông tin cá nhân',
      icon: <UserOutlined />,
    },
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <LogoutOutlined />,
      danger: true,
      onClick: handleLogout,
    },
  ]

  if (!user || user.role?.toLowerCase() !== 'admin') return null

  const isChatPage = location.pathname.startsWith('/admin/chat')

  return (
    <div className="flex h-screen bg-gray-50 font-sans text-gray-900">
      {/* Sidebar */}
      <aside
        className={`bg-white border-r border-gray-200 transition-all duration-300 ease-in-out flex flex-col ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 flex items-center justify-center border-b border-gray-100">
          <div className="flex items-center gap-2 font-bold text-xl text-primary truncate px-4">
            <div className="w-8 h-8 rounded-lg bg-red-500 text-white flex items-center justify-center flex-shrink-0">
              P
            </div>
            {!collapsed && <span>Photobooth</span>}
          </div>
        </div>

        <nav className="flex-1 py-4 flex flex-col gap-1 px-3 overflow-y-auto">
          {menuSections.map((section) => (
            <div key={section.title || 'main-menu'} className="mb-2">
              {!collapsed && section.title && (
                <p className="px-3 pb-2 pt-3 text-[10px] font-black tracking-[0.16em] text-gray-400">
                  {section.title}
                </p>
              )}
              {section.items.map((item) => {
                const isActive = location.pathname === item.path ||
                  (item.path !== '/admin' && location.pathname.startsWith(item.path))
                return (
                  <NavLink
                    key={item.key}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-red-50 text-red-600 font-medium'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                    title={collapsed ? item.label : undefined}
                  >
                    <span className="text-lg flex-shrink-0">{item.icon}</span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-8">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 rounded-md text-gray-500 hover:bg-gray-100 transition-colors focus:outline-none"
          >
            {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          </button>

          <div className="flex items-center gap-4">
            <NotificationButton />
            <Dropdown menu={{ items: userDropdownItems }} placement="bottomRight" trigger={['click']}>
              <div className="flex items-center gap-3 cursor-pointer p-1.5 pr-3 rounded-full border border-gray-200 hover:bg-gray-50 transition-colors">
                <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-semibold">
                  {user.name.charAt(0).toUpperCase() || 'A'}
                </div>
                <div className="hidden md:block text-sm">
                  <div className="font-medium text-gray-700">{user.name || 'Admin User'}</div>
                </div>
              </div>
            </Dropdown>
          </div>
        </header>

        {/* Page Content */}
        <div className={`flex-1 min-h-0 ${isChatPage ? 'overflow-hidden p-0' : 'overflow-auto p-4 lg:p-8'}`}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default AdminLayout
