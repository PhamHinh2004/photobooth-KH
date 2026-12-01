import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import dayjs from 'dayjs'
import 'dayjs/locale/vi'
import 'dayjs/locale/en'
import vi from './locales/vi.json'
import en from './locales/en.json'
import pagesVi from './locales/pages.vi.json'
import pagesEn from './locales/pages.en.json'
import socialProfileVi from './locales/social-profile.vi.json'
import socialProfileEn from './locales/social-profile.en.json'
import studioVi from './locales/studio.vi.json'
import studioEn from './locales/studio.en.json'
import groupVi from './locales/group.vi.json'
import groupEn from './locales/group.en.json'

export type AppLanguage = 'vi' | 'en'

export const LANGUAGE_STORAGE_KEY = 'khbooth_lang'

function getInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'vi'
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)?.toLowerCase()
    if (saved === 'en' || saved === 'vi') return saved
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
  return 'vi'
}

const initialLng = getInitialLanguage()

void i18n.use(initReactI18next).init({
  resources: {
    vi: {
      translation: {
        ...vi,
        ...pagesVi,
        ...socialProfileVi,
        ...studioVi,
        ...groupVi,
      },
    },
    en: {
      translation: {
        ...en,
        ...pagesEn,
        ...socialProfileEn,
        ...studioEn,
        ...groupEn,
      },
    },
  },
  lng: initialLng,
  fallbackLng: 'vi',
  interpolation: {
    escapeValue: false,
  },
})

function syncDocumentLanguage(lng: AppLanguage) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng
  }
  dayjs.locale(lng === 'en' ? 'en' : 'vi')
}

syncDocumentLanguage(initialLng)

export function changeAppLanguage(lng: AppLanguage) {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lng)
  } catch {
    // Ignore storage write errors
  }
  syncDocumentLanguage(lng)
  return i18n.changeLanguage(lng)
}

export default i18n
