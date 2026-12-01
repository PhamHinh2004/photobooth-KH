import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Dropdown, Modal, type MenuProps } from 'antd'
import { message } from 'antd'
import { useTranslation } from 'react-i18next'
import { changeAppLanguage } from '@/i18n'
import { useAuthStore } from '@/stores/auth.store'
import { authApi } from '@/api/auth.api'
import { useAccountCacheStore } from '@/stores/account-cache.store'
import AiFrameAssistant from '@/components/assistant/AiFrameAssistant'
import { useSocialStore } from '@/stores/social.store'
import NotificationButton from '@/components/notifications/NotificationButton'
import WaitingRoomReturnWidget from '@/features/group-capture/components/WaitingRoomReturnWidget'
import PostProductionReturnWidget from '@/features/group-capture/components/PostProductionReturnWidget'
import './PublicLayout.css'

interface PublicLayoutProps {
  children: React.ReactNode
}

const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated, user } = useAuthStore()
  const cachedAccountId = useAccountCacheStore((s) => s.accountId)
  const cachedProfile = useAccountCacheStore((s) => s.profile)
  const cachedSubOverview = useAccountCacheStore((s) => s.subscriptionOverview)
  const ensureSubscription = useAccountCacheStore((s) => s.ensureSubscription)
  const ensureProfile = useAccountCacheStore((s) => s.ensureProfile)
  const clearAccountCache = useAccountCacheStore((s) => s.clearAccountCache)

  const { t, i18n } = useTranslation()
  const lang: 'VI' | 'EN' = i18n.language?.startsWith('en') ? 'EN' : 'VI'
  const setLang = (next: 'VI' | 'EN') => { void changeAppLanguage(next === 'EN' ? 'en' : 'vi') }
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const isHome = location.pathname === '/'
  const { fetchInteractions, clearInteractions } = useSocialStore()
  const navigateFromNavigation = (path: string) => {
    setIsMobileNavOpen(false)
    navigate(path)
  }

  const isSameCachedUser = Boolean(isAuthenticated && user?.id && cachedAccountId === String(user.id))
  const subOverview = isSameCachedUser ? cachedSubOverview : null
  const avatarUrl = (isSameCachedUser ? cachedProfile?.image : null) || user?.avatarUrl || null

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      clearAccountCache()
      clearInteractions()
      return
    }

    if (user?.role?.toLowerCase() === 'admin') {
      navigate('/admin', { replace: true })
      return
    }

    const accountId = String(user.id)
    // Đọc từ cache có TTL + deduplication: chuyển trang mượt mà 0ms, không bị nhấp nháy tải lại
    void ensureSubscription(accountId)
    void ensureProfile(accountId)
    fetchInteractions()
  }, [isAuthenticated, user?.id, user?.role])

  const scrollToSection = (id: string) => {
    if (!isHome) {
      navigate(`/#${id}`)
      return
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleLogout = async () => {
    try {
      await authApi.logout()
    } catch (error) {
      console.error('Lỗi khi đăng xuất:', error)
    } finally {
      clearAccountCache()
      useAuthStore.getState().logout()
      message.success(t('nav.loggedOut'))
      navigateFromNavigation('/login')
    }
  }

  const confirmLogout = () => {
    Modal.confirm({
      title: t('nav.logoutConfirmTitle'),
      content: t('nav.logoutConfirmContent'),
      okText: t('nav.logout'),
      cancelText: t('nav.stay'),
      okButtonProps: { danger: true },
      onOk: handleLogout,
    })
  }

  const currentTier = subOverview?.current_tier || 'free'
  const activeSub = subOverview?.active_subscription
  const expiryDateStr = activeSub?.current_period_end
    ? new Date(activeSub.current_period_end).toLocaleDateString(lang === 'EN' ? 'en-US' : 'vi-VN')
    : null

  const accountMenuItems: MenuProps['items'] = [
    {
      key: 'sub-summary',
      label: (
        <div
          onClick={() => navigateFromNavigation(activeSub ? '/profile' : '/pricing')}
          className={`rounded-xl p-2.5 min-w-[230px] border ${
            currentTier === 'pro'
              ? 'bg-gradient-to-br from-slate-900 to-indigo-950 text-white border-amber-400/50'
              : currentTier === 'plus'
                ? 'bg-gradient-to-br from-fuchsia-50 to-purple-50 text-slate-900 border-fuchsia-200'
                : 'bg-slate-50 text-slate-800 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75">
              {t('nav.membershipPlan')}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                currentTier === 'pro'
                  ? 'bg-amber-400 text-slate-950'
                  : currentTier === 'plus'
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-slate-200 text-slate-700'
              }`}
            >
              {currentTier}
            </span>
          </div>
          <div className="text-xs font-extrabold truncate">
            {activeSub?.plan?.name || t('nav.freePlanName')}
          </div>
          <div className={`text-[11px] mt-1 ${currentTier === 'pro' ? 'text-amber-200' : 'text-slate-500'}`}>
            {activeSub && expiryDateStr ? (
              <>
                {t('nav.expiresAt')}: <b>{expiryDateStr}</b> ({t('common.daysLeft', { count: subOverview?.remaining_days ?? 0 })})
                {activeSub.cancel_at_period_end && (
                  <div className="text-[10px] text-amber-400 mt-0.5">
                    {t('nav.cancelAtPeriodEnd')}
                  </div>
                )}
              </>
            ) : (
              t('nav.upgradeCta')
            )}
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'profile',
      label: t('nav.profile'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">person</span>,
      onClick: () => navigateFromNavigation('/profile'),
    },
    {
      key: 'manage-posts',
      label: t('nav.managePosts'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">article</span>,
      onClick: () => navigateFromNavigation('/my-posts'),
    },
    {
      key: 'saved',
      label: t('nav.savedCollection'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">collections_bookmark</span>,
      onClick: () => navigateFromNavigation('/me/saved'),
    },
    {
      key: 'my-bookings',
      label: t('nav.myBookings'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">calendar_month</span>,
      onClick: () => navigateFromNavigation('/my-bookings'),
    },
    {
      key: 'subscription',
      label: t('nav.subscription'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px] text-amber-500">workspace_premium</span>,
      onClick: () => navigateFromNavigation('/pricing'),
    },
    {
      key: 'change-password',
      label: t('nav.changePassword'),
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">lock_reset</span>,
      onClick: () => navigateFromNavigation('/change-password'),
    },
    {
      key: 'logout',
      label: t('nav.logout'),
      danger: true,
      icon: <span className="material-symbols-outlined align-middle mr-2 text-[18px]">logout</span>,
      onClick: confirmLogout,
    },
  ]

  const mobileNavItems = [
    { label: t('nav.home'), path: '/', active: isHome },
    { label: t('nav.features'), path: '/features', active: location.pathname === '/features' },
    { label: t('nav.booking'), path: '/booking', active: location.pathname.startsWith('/booking') },
    { label: t('nav.pricing'), path: '/pricing', active: location.pathname === '/pricing' },
    { label: t('nav.reviews'), path: '/reviews', active: location.pathname.startsWith('/reviews') },
    { label: t('nav.guide'), path: '/guide', active: location.pathname === '/guide' },
    { label: t('nav.about'), path: '/about-us', active: location.pathname === '/about-us' },
  ]

  return (
    <div className={`min-h-screen flex flex-col font-body-md text-body-md text-on-background relative overflow-x-clip${isHome ? ' home-font-arial' : ''}`}>
      <nav aria-label={t('nav.ariaLabel')} className="public-nav fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-2 px-4 md:px-6 py-2 bg-surface/80 backdrop-blur-xl rounded-full mt-3 mx-auto max-w-[96%] border border-outline-variant bg-gradient-to-b from-white/40 to-transparent shadow-[0_6px_24px_rgba(0,0,0,0.08)]">
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => navigateFromNavigation('/')} className="text-xl md:text-2xl lg:text-3xl font-semibold text-secondary drop-shadow-[0_2px_2px_rgba(255,255,255,0.8)] cursor-pointer select-none bg-transparent border-0 whitespace-nowrap shrink-0 leading-none">KH Booth</button>
          {isAuthenticated && currentTier !== 'free' && (
            <button
              onClick={() => navigateFromNavigation('/profile')}
              title={expiryDateStr ? t('publicExtra.tierExpiryTitle', { plan: activeSub?.plan?.name || currentTier.toUpperCase(), date: expiryDateStr }) : ''}
              className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border cursor-pointer transition-transform hover:scale-105 whitespace-nowrap shrink-0 leading-none ${
                currentTier === 'pro'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 border-amber-300 shadow-sm'
                  : 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-fuchsia-400 shadow-sm'
              }`}
            >
              {currentTier.toUpperCase()}
            </button>
          )}
        </div>
        <ul className="hidden lg:flex gap-3.5 xl:gap-5 items-center text-xs xl:text-sm list-none m-0 p-0">
          <li onClick={() => isHome ? scrollToSection('hero-section') : navigate('/')} className={`${isHome ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.home')}</li>
          <li onClick={() => navigate('/features')} className={`${location.pathname === '/features' ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.features')}</li>
          <li onClick={() => navigate('/booking')} className={`${location.pathname.startsWith('/booking') ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.booking')}</li>
          <li onClick={() => navigate('/pricing')} className={`${location.pathname === '/pricing' ? 'text-amber-600 font-bold border-b-2 border-amber-500 pb-0.5' : 'text-amber-600/90 font-semibold'} cursor-pointer flex items-center gap-1 whitespace-nowrap`}>
            <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
            <span>{t('nav.pricing')}</span>
          </li>
          <li onClick={() => navigate('/reviews')} className={`${location.pathname.startsWith('/reviews') ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.reviews')}</li>
          <li onClick={() => navigate('/guide')} className={`${location.pathname === '/guide' ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.guide')}</li>
          <li onClick={() => navigate('/about-us')} className={`${location.pathname === '/about-us' ? 'text-secondary font-bold border-b-2 border-secondary pb-0.5' : 'text-on-surface-variant font-medium'} cursor-pointer whitespace-nowrap`}>{t('nav.about')}</li>
        </ul>
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 bg-surface-container/60 rounded-full border border-white/30 shadow-inner font-label-mono text-label-mono shrink-0">
            <button onClick={() => setLang('VI')} className={`bg-transparent border-0 cursor-pointer ${lang === 'VI' ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>VI</button>
            <span className="text-outline">|</span>
            <button onClick={() => setLang('EN')} className={`bg-transparent border-0 cursor-pointer ${lang === 'EN' ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>EN</button>
          </div>
          {isAuthenticated && (
            <div className="hidden lg:block">
              <NotificationButton />
            </div>
          )}
          <button
            onClick={() => navigateFromNavigation('/booking')}
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 via-pink-500 to-rose-400 text-white text-xs rounded-full shadow-[0_2px_10px_rgba(219,39,119,0.3)] hover:shadow-[0_4px_16px_rgba(219,39,119,0.45)] hover:scale-105 active:scale-95 transition-all cursor-pointer border-0 whitespace-nowrap shrink-0"
            title={t('nav.bookingTitle')}
          >
            <span className="material-symbols-outlined text-[16px]">calendar_month</span>
            <span>{t('nav.bookingShort')}</span>
          </button>
          {isAuthenticated ? (
            <div className="hidden lg:block">
              <Dropdown menu={{ items: accountMenuItems }} trigger={['click']} placement="bottomRight">
                <button
                  className="bg-secondary/10 border border-secondary/30 text-secondary pl-1.5 pr-2.5 py-1 rounded-full flex items-center gap-1.5 cursor-pointer hover:bg-secondary/20 transition-colors whitespace-nowrap shrink-0"
                  title={
                    activeSub && expiryDateStr
                      ? `${activeSub.plan?.name} • ${t('nav.expiresAt')} ${expiryDateStr}`
                      : t('common.freeAccount')
                  }
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={t('publicExtra.avatarAlt')} className="h-7 w-7 rounded-full object-cover shrink-0" />
                  ) : (
                    <span className="material-symbols-outlined text-lg shrink-0">account_circle</span>
                  )}
                  {!avatarUrl && (
                    <span className="max-w-[90px] truncate text-xs">{user?.name || t('publicExtra.accountFallback')}</span>
                  )}
                  <span
                    className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 leading-none ${
                      currentTier === 'pro'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                        : currentTier === 'plus'
                          ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {currentTier === 'free'
                      ? 'FREE'
                      : `${currentTier.toUpperCase()} • ${subOverview?.remaining_days ?? 0}d`}
                  </span>
                </button>
              </Dropdown>
            </div>
          ) : (
            <button onClick={() => navigateFromNavigation('/login')} className="hidden lg:block text-primary font-body-md px-3 py-1.5 rounded-full bg-transparent border-0 cursor-pointer whitespace-nowrap shrink-0">{t('nav.loginRegister')}</button>
          )}
          <button
            type="button"
            onClick={() => setIsMobileNavOpen((isOpen) => !isOpen)}
            aria-label={isMobileNavOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={isMobileNavOpen}
            aria-controls="public-mobile-navigation"
            className="inline-flex lg:hidden min-h-11 min-w-11 items-center justify-center rounded-full border border-outline-variant bg-white/70 text-on-surface transition hover:bg-white"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
              {isMobileNavOpen ? 'close' : 'menu'}
            </span>
          </button>
          <button onClick={() => navigateFromNavigation(isAuthenticated ? '/capture' : '/login')} className="min-h-11 lg:min-h-0 bg-primary text-on-primary px-3 md:px-4 py-1.5 text-xs md:text-sm rounded-full cursor-pointer border border-white/50 shadow-md whitespace-nowrap shrink-0">{t('nav.shootNow')}</button>
        </div>
        <div
          id="public-mobile-navigation"
          aria-hidden={!isMobileNavOpen}
          className={`${isMobileNavOpen ? 'block' : 'hidden'} public-mobile-nav lg:hidden absolute top-full left-auto right-0 mt-2 w-80 max-w-[90vw] max-h-[70vh] overflow-y-auto rounded-3xl border border-outline-variant bg-white p-3 shadow-[0_12px_32px_rgba(0,0,0,0.16)]`}
        >
          <ul className="m-0 list-none space-y-1 p-0">
            {mobileNavItems.map((item) => (
              <li key={item.path}>
                <button
                  type="button"
                  aria-current={item.active ? 'page' : undefined}
                  onClick={() => {
                    setIsMobileNavOpen(false)
                    if (item.path === '/' && isHome) {
                      scrollToSection('hero-section')
                    } else {
                      navigate(item.path)
                    }
                  }}
                  className={`min-h-11 w-full rounded-xl px-4 py-2 text-left text-sm transition ${
                    item.active
                      ? 'bg-secondary/10 font-semibold text-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-outline-variant px-4 pt-2.5 pb-1">
            <span className="text-xs font-medium text-on-surface-variant">{t('nav.language')}</span>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-surface-container/80 rounded-full border border-outline-variant font-label-mono text-xs">
              <button type="button" onClick={() => setLang('VI')} className={`bg-transparent border-0 cursor-pointer ${lang === 'VI' ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>VI</button>
              <span className="text-outline">|</span>
              <button type="button" onClick={() => setLang('EN')} className={`bg-transparent border-0 cursor-pointer ${lang === 'EN' ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>EN</button>
            </div>
          </div>
          <div className="mt-2 space-y-1 border-t border-outline-variant pt-2">
            <button
              type="button"
              onClick={() => {
                setIsMobileNavOpen(false)
                navigate('/booking')
              }}
              className="min-h-11 w-full rounded-xl px-4 py-2 text-left text-sm font-semibold text-secondary transition hover:bg-secondary/10"
            >
              {t('nav.bookingTitle')}
            </button>
            {isAuthenticated && (
              <>
                <div className="flex min-h-11 items-center justify-between rounded-xl px-4 text-sm text-on-surface-variant">
                  <span>{t('nav.notifications')}</span>
                  <NotificationButton />
                </div>
                <Dropdown menu={{ items: accountMenuItems }} trigger={['click']} placement="bottomRight">
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-on-surface-variant transition hover:bg-surface-container-low"
                  >
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <span aria-hidden="true" className="material-symbols-outlined text-2xl">account_circle</span>
                    )}
                    <span className="min-w-0 flex-1 truncate">{user?.name || t('publicExtra.accountFallback')}</span>
                    <span aria-hidden="true" className="material-symbols-outlined text-lg">expand_more</span>
                  </button>
                </Dropdown>
              </>
            )}
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false)
                  navigate('/login')
                }}
                className="min-h-11 w-full rounded-xl px-4 py-2 text-left text-sm font-semibold text-secondary transition hover:bg-secondary/10"
              >
                {t('nav.loginRegister')}
              </button>
            )}
          </div>
        </div>
      </nav>

      <div className="flex-grow">{children}</div>

      <footer className="w-full bg-surface-container-low py-8 px-8 border-t border-white/50 relative z-10 mt-auto">
        <div className="max-w-container-max mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="font-display-bubble text-2xl text-secondary">KH Booth</div>
          <div className="flex gap-6 text-on-surface-variant font-medium">
            <button className="bg-transparent border-0 cursor-pointer" onClick={() => navigate('/about-us')}>{t('footer.about')}</button>
            <button className="bg-transparent border-0 cursor-pointer" onClick={() => scrollToSection('features-section')}>{t('footer.terms')}</button>
            <button className="bg-transparent border-0 cursor-pointer" onClick={() => scrollToSection('how-it-works-section')}>{t('footer.privacy')}</button>
          </div>
          <div className="text-outline text-sm">{t('footer.copyright')}</div>
        </div>
      </footer>
      <WaitingRoomReturnWidget />
      <PostProductionReturnWidget />
      <AiFrameAssistant />
    </div>
  )
}

export default PublicLayout