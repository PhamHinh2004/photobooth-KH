import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { message } from 'antd'
import { useTranslation } from 'react-i18next'
import { authApi } from '@/features/auth/api/auth.api'
import { useAuthStore } from '@/shared/stores/auth.store'
import './LoginPage.css'

const LoginPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setAuth = useAuthStore((state) => state.setAuth)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [invalidCredentials, setInvalidCredentials] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setInvalidCredentials(false)

    if (!email.trim()) {
      message.warning(t('authFull.enterEmailOrPhone'))
      return
    }
    if (!password) {
      message.warning(t('authFull.enterPassword'))
      return
    }

    setLoading(true)
    try {
      const response = await authApi.login({ email, password })
      setAuth(response.user, response.accessToken)
      message.success(t('authFull.loginSuccess'))
      navigate(response.user.role?.toLowerCase() === 'admin' ? '/admin' : '/', { replace: true })
    } catch (err: unknown) {
      const axiosError = err as { response?: { status?: number; data?: { message?: string | string[] } } }
      const apiMessage = axiosError.response?.data?.message
      const messageText = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage
      const fallbackMessage = axiosError.response
        ? t('authFull.loginFailed')
        : t('authFull.serverUnreachable')
      const isInvalidCredentials = axiosError.response?.status === 401
        && /m\u1eadt kh\u1ea9u kh\u00f4ng ch\u00ednh x\u00e1c|invalid credentials|incorrect (?:email\/username or )?password/i.test(messageText || '')
      const displayMessage = isInvalidCredentials
        ? t('authFull.invalidCredentials')
        : messageText || fallbackMessage
      setInvalidCredentials(Boolean(isInvalidCredentials))
      setErrorMsg(displayMessage)
      message.error(displayMessage)
    } finally {
      setLoading(false)
    }
  }


  return (
    <div className="bg-surface/60 backdrop-blur-2xl rounded-xl p-6 md:p-8 chrome-border relative overflow-hidden shadow-2xl">
      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        <div className="text-center mb-1">
          <h2 className="font-headline-lg text-2xl text-secondary">{t('auth.loginTitle')}</h2>
          <p className="text-sm text-on-surface-variant">{t('auth.loginSubtitle')}</p>
        </div>

        {errorMsg && (
          <div role="alert" className="min-w-0 break-words p-3 rounded-lg bg-error-container/30 border border-error text-error text-xs font-label-mono">
            {errorMsg}
          </div>
        )}

        {/* Email / Username */}
        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="loginEmail">
            {t('auth.emailOrPhone')}
          </label>
          <div className="relative">
            <input
              id="loginEmail"
              type="text"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setErrorMsg(null)
                setInvalidCredentials(false)
              }}
              placeholder="user@example.com"
              autoComplete="username"
              aria-invalid={invalidCredentials}
              className={`w-full rounded-lg border p-3 font-body-md text-body-md text-on-surface input-inset focus:outline-none focus:ring-2 transition-all ${invalidCredentials ? 'border-error focus:border-error focus:ring-error/30' : 'border-outline-variant focus:ring-secondary focus:border-transparent'}`}
              required
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="loginPassword">
            {t('auth.password')}
          </label>
          <div className="relative">
            <input
              id="loginPassword"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setErrorMsg(null)
                setInvalidCredentials(false)
              }}
              placeholder="••••••••"
              autoComplete="current-password"
              aria-invalid={invalidCredentials}
              className={`w-full rounded-lg border p-3 pr-12 font-body-md text-body-md text-on-surface input-inset focus:outline-none focus:ring-2 transition-all ${invalidCredentials ? 'border-error focus:border-error focus:ring-error/30' : 'border-outline-variant focus:ring-secondary focus:border-transparent'}`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-on-surface-variant hover:text-secondary transition-colors"
            >
              <span className="material-symbols-outlined text-lg">{showPassword ? 'visibility_off' : 'visibility'}</span>
            </button>
          </div>
        </div>

        {/* Remember me & Forgot password */}
        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 text-secondary rounded border-outline-variant focus:ring-secondary"
            />
            <span className="text-on-surface-variant font-medium">{t('auth.rememberMe')}</span>
          </label>
          <Link to="/forgot-password" className="text-secondary font-bold hover:underline">
            {t('auth.forgotPassword')}
          </Link>
        </div>

        {/* Submit Login Button */}
        <button
          type="submit"
          disabled={loading}
          className="mt-1 w-full glossy-btn rounded-full py-3.5 px-6 font-headline-lg-mobile text-headline-lg-mobile text-white hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex justify-center items-center border border-white/50 shadow-lg cursor-pointer disabled:opacity-50"
        >
          <span>{loading ? t('auth.loggingIn') : t('auth.loginBtn')}</span>
        </button>

        {/* Social Login Divider */}
        <div className="flex items-center gap-3 my-2">
          <div className="flex-1 h-[1px] bg-outline-variant/50"></div>
          <span className="font-label-mono text-[11px] text-tertiary uppercase tracking-wider">{t('auth.orLoginWith')}</span>
          <div className="flex-1 h-[1px] bg-outline-variant/50"></div>
        </div>

        {/* Social Login Buttons (Google & Facebook) */}
        <div className="login-social-options grid grid-cols-2 gap-3">
          {/* Google (Gmail) Button */}
          <a
            href={`${import.meta.env.VITE_API_BASE_URL}/auth/google`}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/80 hover:bg-white border border-outline-variant/60 shadow-sm hover:shadow-md transition-all active:scale-95 cursor-pointer font-medium text-xs text-on-surface no-underline"
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Google</span>
          </a>

          {/* Facebook Button */}
          <a
            href={`${import.meta.env.VITE_API_BASE_URL}/auth/facebook`}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white shadow-sm hover:shadow-md transition-all active:scale-95 cursor-pointer font-medium text-xs no-underline"
          >
            <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
            <span>Facebook</span>
          </a>
        </div>

        {/* Redirect link */}
        <div className="text-center mt-1.5">
          <span className="text-xs sm:text-sm text-on-surface-variant">{t('auth.noAccount')} </span>
          <Link to="/register" className="text-xs sm:text-sm text-secondary font-bold hover:underline">
            {t('auth.registerNow')}
          </Link>
        </div>
      </form>
    </div>
  )
}

export default LoginPage
