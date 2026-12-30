import React, { useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/shared/stores/auth.store'
import { changeAppLanguage } from '@/shared/i18n'

const AuthLayout: React.FC = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { isAuthenticated, user } = useAuthStore()
  const { t, i18n } = useTranslation()
  const isEn = i18n.language?.startsWith('en')

  useEffect(() => {
    if (isAuthenticated && user) {
      if (user.role?.toLowerCase() === 'admin') {
        navigate('/admin', { replace: true })
      } else {
        navigate('/', { replace: true })
      }
    }
  }, [isAuthenticated, user, navigate])

  return (
    <div className={`min-h-screen text-on-surface font-body-md overflow-x-hidden flex flex-col justify-center items-center py-10 px-4 relative${pathname === '/login' ? ' auth-layout--login' : ''}`}>
      {/* Background Sparkles */}
      <div className="absolute top-10 left-10 text-secondary y2k-sparkle z-0 pointer-events-none">
        <span className="material-symbols-outlined" style={{ fontSize: '64px', fontVariationSettings: "'FILL' 1" }}>
          flare
        </span>
      </div>
      <div
        className="absolute bottom-20 right-10 text-primary-container y2k-sparkle z-0 pointer-events-none"
        style={{ animationDelay: '1s' }}
      >
        <span className="material-symbols-outlined" style={{ fontSize: '80px', fontVariationSettings: "'FILL' 1" }}>
          flare
        </span>
      </div>

      {/* Language Switcher */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-1.5 px-2.5 py-1 bg-surface/80 backdrop-blur-md rounded-full border border-outline-variant shadow-sm font-label-mono text-label-mono">
        <button type="button" onClick={() => void changeAppLanguage('vi')} className={`bg-transparent border-0 cursor-pointer ${!isEn ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>VI</button>
        <span className="text-outline">|</span>
        <button type="button" onClick={() => void changeAppLanguage('en')} className={`bg-transparent border-0 cursor-pointer ${isEn ? 'text-secondary font-bold' : 'text-on-surface-variant'}`}>EN</button>
      </div>

      {/* Main Container */}
      <main className="w-full max-w-[420px] z-10 relative">
        {/* Brand Header */}
        <div className="text-center mb-4 cursor-pointer select-none" onClick={() => navigate('/')}>
          <h1 className="font-display-bubble text-3xl md:text-[34px] text-secondary drop-shadow-[0_2px_2px_rgba(255,255,255,0.8)] hover:scale-105 transition-transform">
            KH Booth
          </h1>
          <p className="font-label-mono text-label-mono text-on-surface-variant mt-0.5 uppercase tracking-widest">
            {t('auth.studioSubtitle')}
          </p>
        </div>

        {/* Dynamic Auth Page Content */}
        <Outlet />
      </main>
    </div>
  )
}

export default AuthLayout
