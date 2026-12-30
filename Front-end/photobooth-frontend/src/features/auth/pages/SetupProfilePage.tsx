import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { message } from 'antd'
import { useTranslation } from 'react-i18next'
import { authApi } from '@/features/auth/api/auth.api'
import { useAuthStore } from '@/shared/stores/auth.store'

type Province = { code: number; name: string }

const SetupProfilePage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  
  const [fullName, setFullName] = useState('')
  const [birthday, setBirthday] = useState('')
  const [city, setCity] = useState('')
  const [gender, setGender] = useState<'male' | 'female' | 'others'>('others')
  const [loading, setLoading] = useState(false)
  const [provinces, setProvinces] = useState<Province[]>([])

  useEffect(() => {
    if (user?.name) {
      setFullName(user.name)
    }
    fetch('https://provinces.open-api.vn/api/?depth=1')
      .then(res => res.json())
      .then(data => setProvinces(data))
      .catch(() => {})
  }, [user])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) {
      message.warning(t('authFull.enterFullName'))
      return
    }
    
    setLoading(true)
    try {
      await authApi.updateMyProfile({ 
        fullName: fullName.trim(), 
        birthday: birthday ? new Date(birthday).toISOString() : undefined, 
        city, 
        gender 
      })
      
      message.success(t('authFull.updateProfileSuccess'))
      navigate('/', { replace: true })
    } catch (error) {
      message.error(t('authFull.updateProfileFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl border border-gray-100 relative overflow-hidden mx-auto">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#e94560] to-[#A855F7]"></div>
      
      <div className="text-center mb-6">
        <h2 className="font-headline-lg text-2xl text-secondary mb-2">{t('auth.setupTitle')}</h2>
        <p className="text-sm text-on-surface-variant">{t('auth.setupSubtitle')}</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="fullName">{t('auth.fullName')}</label>
          <input id="fullName" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t('authFull.fullNamePlaceholder')} className="w-full rounded-lg border border-outline-variant p-3 font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-[#e94560] transition-all" required />
        </div>

        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="birthday">{t('auth.birthday')}</label>
          <input id="birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} className="w-full rounded-lg border border-outline-variant p-3 font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-[#e94560] transition-all" />
        </div>

        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="city">{t('auth.city')}</label>
          <select id="city" value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-lg border border-outline-variant p-3 font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-[#e94560] transition-all bg-white">
            <option value="">{t('auth.selectCity')}</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-label-mono text-label-mono text-on-surface-variant mb-1.5" htmlFor="gender">{t('auth.gender')}</label>
          <select id="gender" value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'others')} className="w-full rounded-lg border border-outline-variant p-3 font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-[#e94560] transition-all bg-white">
            <option value="male">{t('auth.genderMale')}</option>
            <option value="female">{t('auth.genderFemale')}</option>
            <option value="others">{t('auth.genderOthers')}</option>
          </select>
        </div>

        <button type="submit" disabled={loading} className="mt-4 w-full bg-[#e94560] hover:bg-[#c73652] transition-colors rounded-full py-3.5 px-6 font-bold text-white flex justify-center items-center gap-2 shadow-lg disabled:opacity-50">
          <span>{loading ? t('auth.saving') : t('auth.saveInfo')}</span>
          <span className="material-symbols-outlined text-sm">arrow_forward</span>
        </button>
      </form>
    </div>
  )
}

export default SetupProfilePage
