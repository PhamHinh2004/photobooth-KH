import axios from 'axios'
import i18n from '@/shared/i18n'
import { isEnglishLang, localizeBackendErrorMessage } from '@/shared/i18n/backend-i18n'
import { useAuthStore } from '@/shared/stores/auth.store'
import { API_BASE_URL } from './apiConfig'

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
})

// Request interceptor: gắn Bearer token và Accept-Language vào mỗi request
axiosInstance.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token || localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    config.headers['Accept-Language'] = isEnglishLang(i18n.language) ? 'en' : 'vi'
    return config
  },
  (error) => Promise.reject(error),
)

// Response interceptor: xử lý lỗi 401 (token hết hạn) và dịch thông báo lỗi backend khi đang ở chế độ EN
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    const isEn = isEnglishLang(i18n.language)
    const msg = error?.response?.data?.message
    if (isEn && msg) {
      if (Array.isArray(msg)) {
        error.response.data.message = msg.map((m) =>
          typeof m === 'string' ? localizeBackendErrorMessage(m, true) : m
        )
      } else if (typeof msg === 'string') {
        error.response.data.message = localizeBackendErrorMessage(msg, true)
      }
    }
    const isLoginRequest = error.config?.url?.endsWith('/auth/login')
    if (error.response?.status === 401 && !isLoginRequest) {
      useAuthStore.getState().logout()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  },
)

export default axiosInstance
