import { useTranslation } from 'react-i18next'
import { changeAppLanguage } from '@/shared/i18n'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, message, Modal, Spin, Tag } from 'antd'
import { ClockCircleOutlined, FolderOpenOutlined } from '@ant-design/icons'
import { authApi } from '@/features/auth/api/auth.api'
import { socialApi } from '@/features/social/api/social.api'
import { subscriptionApi, type MySubscriptionOverview } from '@/features/subscription/api/subscription.api'
import { useAuthStore } from '@/shared/stores/auth.store'
import { useAccountCacheStore } from '@/features/auth/stores/account-cache.store'
import { localizeSubscriptionPlan } from '@/shared/i18n/backend-i18n'
import type { CustomerProfile, GroupPhotoHistoryResponse, GroupPhotoHistoryVariant, PhotoSession } from '@/shared/types/auth.types'
import './ProfilePage.css'

type Province = { code: number; name: string }
type HistoryFilter = 'all' | 'solo' | 'group'
type SortOrder = 'newest' | 'oldest'

const PAGE_SIZE = 9

// Unified memory item combining PhotoSession + social posts
type MemoryItem = {
  id: string
  sessionType: 'solo' | 'group'
  imageUrl: string
  title: string | null
  createdAt: string
  source: 'history' | 'post'
  isPosted: boolean
  roomId: string | null
}

const provinceApiUrl = 'https://provinces.open-api.vn/api/?depth=1'

const getRemainingStorageTime = (expiresAt: string) => new Date(expiresAt).getTime() - Date.now()

const ProfilePage = () => {
  const { t, i18n } = useTranslation()
  const isEn = i18n.language?.startsWith('en')
  const dateLocale = isEn ? 'en-US' : 'vi-VN'
  const formatDate = (value?: string | null) => value ? new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium' }).format(new Date(value)) : t('profileFull.notUpdated')
  const navigate = useNavigate()
  const authUser = useAuthStore((state) => state.user)
  const setAuthUser = useAuthStore((state) => state.setUser)
  const cachedProfile = useAccountCacheStore((state) => state.profile)
  const cachedSubOverview = useAccountCacheStore((state) => state.subscriptionOverview)
  const cachedAccountId = useAccountCacheStore((state) => state.accountId)
  const ensureProfile = useAccountCacheStore((state) => state.ensureProfile)
  const ensureSubscription = useAccountCacheStore((state) => state.ensureSubscription)
  const setCachedProfile = useAccountCacheStore((state) => state.setProfile)
  const invalidateSubscription = useAccountCacheStore((state) => state.invalidateSubscription)

  const sameUserCache = Boolean(authUser?.id && cachedAccountId === String(authUser.id))
  const [profile, setProfile] = useState<CustomerProfile | null>(sameUserCache ? cachedProfile : null)
  const [provinces, setProvinces] = useState<Province[]>([])
  const [history, setHistory] = useState<MemoryItem[]>([])
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [sort, setSort] = useState<SortOrder>('newest')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(!(sameUserCache && cachedProfile))
  const [historyLoading, setHistoryLoading] = useState(false)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [form, setForm] = useState({
    fullName: (sameUserCache ? cachedProfile?.fullName : '') || '',
    birthday: (sameUserCache ? cachedProfile?.birthday?.slice(0, 10) : '') || '',
    city: (sameUserCache ? cachedProfile?.city : '') || '',
    gender: ((sameUserCache ? cachedProfile?.gender : undefined) || 'others') as CustomerProfile['gender'],
    image: (sameUserCache ? cachedProfile?.image : '') || '',
  })
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [subOverview, setSubOverview] = useState<MySubscriptionOverview | null>(sameUserCache ? cachedSubOverview : null)
  const [subLoading, setSubLoading] = useState(false)
  const [subActionLoading, setSubActionLoading] = useState(false)
  const [selectedGroupSession, setSelectedGroupSession] = useState<MemoryItem | null>(null)
  const [groupVariants, setGroupVariants] = useState<GroupPhotoHistoryVariant[]>([])
  const [groupVariantsLoading, setGroupVariantsLoading] = useState(false)
  const [groupAlbum, setGroupAlbum] = useState<GroupPhotoHistoryResponse['album'] | null>(null)
  const [groupAlbumExpired, setGroupAlbumExpired] = useState(true)
  const [groupAlbumExpiryDelay, setGroupAlbumExpiryDelay] = useState<number | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        if (!subOverview) setSubLoading(true)
        const accountId = authUser?.id ? String(authUser.id) : null
        const [profileData, provincesResponse, subRes] = await Promise.all([
          accountId ? ensureProfile(accountId) : authApi.getMyProfile(),
          fetch(provinceApiUrl).then((response) => response.json() as Promise<Province[]>),
          accountId ? ensureSubscription(accountId) : subscriptionApi.getMyOverview().catch(() => null),
        ])
        if (!profileData) {
          throw new Error('Missing profile')
        }
        setProfile(profileData)
        setProvinces(provincesResponse)
        setSubOverview(subRes)
        setForm({ fullName: profileData.fullName || '', birthday: profileData.birthday?.slice(0, 10) || '', city: profileData.city || '', gender: profileData.gender || 'others', image: profileData.image || '' })
      } catch {
        message.error(t('profileFull.loadError'))
        navigate('/login')
      } finally {
        setLoading(false)
        setSubLoading(false)
      }
    }
    void load()
  }, [navigate, authUser?.id])

  const reloadSubscription = async () => {
    try {
      setSubLoading(true)
      const res = await invalidateSubscription(authUser?.id ? String(authUser.id) : undefined)
      setSubOverview(res)
    } catch {
      // silent
    } finally {
      setSubLoading(false)
    }
  }

  const handleCancelSubscription = () => {
    Modal.confirm({
      title: t('profileFull.cancelSubTitle'),
      content: t('profileFull.cancelSubContent'),
      okText: t('profileFull.cancelSubConfirm'),
      okButtonProps: { danger: true },
      cancelText: t('profileFull.keepPlan'),
      onOk: async () => {
        try {
          setSubActionLoading(true)
          await subscriptionApi.cancelAtPeriodEnd(t('profileFull.cancelReason'))
          message.success(t('profileFull.cancelSubSuccess'))
          await reloadSubscription()
        } catch (err: any) {
          message.error(err?.response?.data?.message || t('profileFull.cancelSubError'))
        } finally {
          setSubActionLoading(false)
        }
      },
    })
  }

  const handleResumeSubscription = async () => {
    try {
      setSubActionLoading(true)
      await subscriptionApi.resumeSubscription()
      message.success(t('profileFull.resumeSubSuccess'))
      await reloadSubscription()
    } catch (err: any) {
      message.error(err?.response?.data?.message || t('profileFull.resumeSubError'))
    } finally {
      setSubActionLoading(false)
    }
  }

  useEffect(() => {
    const loadHistory = async () => {
      setHistoryLoading(true)
      try {
        // Lấy cả 2 nguồn dữ liệu song song
        const [histResult, postsResult] = await Promise.allSettled([
          authApi.getMyPhotoHistory({ type: filter === 'all' ? undefined : filter, order: sort }),
          socialApi.getMyPosts(1, 100),
        ])

        // Ảnh từ photo_sessions (lần chụp mới)
        const sessionItems: MemoryItem[] = histResult.status === 'fulfilled'
          ? (histResult.value.data || []).map((s: PhotoSession) => ({
              id: s.id,
              sessionType: s.sessionType,
              imageUrl: s.imageUrl,
              title: s.title,
              createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date(s.createdAt).toISOString(),
              source: 'history' as const,
              isPosted: false,
              roomId: s.roomId || null,
            }))
          : []

        // Ảnh từ các bài đăng xã hội (backfill dữ liệu cũ)
        const postItems: MemoryItem[] = postsResult.status === 'fulfilled' && postsResult.value
          ? ((postsResult.value as any)?.data || []).map((p: any) => ({
              id: `post-${p.id}`,
              sessionType: (p.session?.session_type === 'group' ? 'group' : 'solo') as 'solo' | 'group',
              imageUrl: p.cover_image_url,
              title: p.session?.photo?.frame?.name || p.caption || null,
              createdAt: p.created_at,
              source: 'post' as const,
              isPosted: p.status === 'published',
              roomId: null,
            })).filter((item: MemoryItem) => filter === 'all' || item.sessionType === filter)
          : []

        // Hợp nhất, loại bỏ trùng lặp theo imageUrl, sắp xếp theo ngày
        const itemsByUrl = new Map<string, MemoryItem>()
        const merged: MemoryItem[] = []

        for (const item of [...sessionItems, ...postItems]) {
          if (!item.imageUrl) continue
          const existing = itemsByUrl.get(item.imageUrl)
          if (existing) {
            existing.isPosted ||= item.isPosted
            if (!existing.title) existing.title = item.title
            continue
          }
          itemsByUrl.set(item.imageUrl, item)
          merged.push(item)
        }

        merged.sort((a, b) =>
          sort === 'oldest'
            ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )

        setHistory(merged)
        setVisibleCount(PAGE_SIZE)
      } catch {
        message.error(t('profileFull.loadHistoryError'))
      } finally {
        setHistoryLoading(false)
      }
    }
    if (profile) void loadHistory()
  }, [filter, sort, profile])

  useEffect(() => {
    if (groupAlbumExpiryDelay === null) return

    const timeout = window.setTimeout(() => setGroupAlbumExpired(true), groupAlbumExpiryDelay)
    return () => window.clearTimeout(timeout)
  }, [groupAlbumExpiryDelay])

  const totalPhotos = history.length
  const soloPhotos = history.filter((photo) => photo.sessionType === 'solo').length
  const groupPhotos = history.filter((photo) => photo.sessionType === 'group').length
  const displayImage = previewImage || form.image || profile?.image
  const initials = useMemo(() => (profile?.fullName || 'KH').split(' ').map((part) => part[0]).slice(-2).join('').toUpperCase(), [profile?.fullName])
  const visibleHistory = history.slice(0, visibleCount)
  const hasMore = visibleCount < history.length

  const updateField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }))

  const openGroupSession = async (session: MemoryItem) => {
    if (session.source !== 'history') {
      window.open(session.imageUrl, '_blank', 'noopener,noreferrer')
      return
    }

    setSelectedGroupSession(session)
    setGroupVariants([])
    setGroupAlbum(null)
    setGroupAlbumExpiryDelay(null)
    setGroupVariantsLoading(true)
    try {
      const response = await authApi.getGroupPhotoHistoryVariants(session.id)
      setGroupVariants(response.results)
      setGroupAlbum(response.album)
      const expiresAt = new Date(response.album.expiresAt).getTime()
      const expiryDelay = getRemainingStorageTime(response.album.expiresAt)
      const hasValidExpiry = Number.isFinite(expiresAt)
      setGroupAlbumExpired(!hasValidExpiry || expiryDelay <= 0)
      setGroupAlbumExpiryDelay(hasValidExpiry ? Math.max(0, expiryDelay) : null)
    } catch (error) {
      message.error(error instanceof Error ? error.message : t('profileFull.loadGroupVariantsError'))
    } finally {
      setGroupVariantsLoading(false)
    }
  }

  const handleAvatar = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      message.warning(t('profileFull.selectImageWarning'))
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      message.warning(t('profileFull.avatarSizeWarning'))
      return
    }
    setAvatarFile(file)
    setPreviewImage(URL.createObjectURL(file))
  }

  const saveProfile = async () => {
    if (!form.fullName.trim()) {
      message.warning(t('profileFull.fullNameRequired'))
      return
    }
    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('fullName', form.fullName.trim())
      if (form.birthday) formData.append('birthday', form.birthday)
      if (form.city) formData.append('city', form.city)
      if (form.gender) formData.append('gender', form.gender)
      if (avatarFile) formData.append('image', avatarFile)

      const updated = await authApi.updateMyProfile(formData)
      setProfile(updated)
      const currentUser = useAuthStore.getState().user
      if (currentUser) {
        setAuthUser({ ...currentUser, name: updated.fullName || currentUser.name, avatarUrl: updated.image })
        setCachedProfile(String(currentUser.id), updated)
      }
      setEditing(false)
      setPreviewImage(null)
      message.success(t('profileFull.updateSuccess'))
    } catch {
      message.error(t('profileFull.updateError'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="profile-loading">{t('profile.loading')}</div>
  if (!profile) return null

  const currentTier = subOverview?.current_tier || 'free'
  const activeSub = subOverview?.active_subscription
  const activePlan = activeSub?.plan ? localizeSubscriptionPlan(activeSub.plan, isEn) : undefined
  const startStr = activeSub?.current_period_start
    ? new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(activeSub.current_period_start),
      )
    : null
  const endStr = activeSub?.current_period_end
    ? new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(activeSub.current_period_end),
      )
    : null

  return (
    <div className="profile-page">
      <div className="profile-noise" aria-hidden="true" />
      <span className="profile-spark profile-spark-one" aria-hidden="true">✦</span>
      <span className="profile-spark profile-spark-two" aria-hidden="true">✦</span>
      <header className="profile-topbar">
        <div className="flex items-center gap-2.5">
          <button className="profile-brand" onClick={() => navigate('/')}><span>KH</span> BOOTH</button>
          <span
            onClick={() => navigate('/pricing')}
            title={t('profileFull.viewPlansTooltip')}
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider cursor-pointer ${
              currentTier === 'pro'
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-sm'
                : currentTier === 'plus'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-sm'
                  : 'bg-slate-200 text-slate-700'
            }`}
          >
            {currentTier === 'free' ? 'FREE' : `${currentTier.toUpperCase()} VIP`}
          </span>
        </div>
        <div className="flex items-center gap-2"><div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/70 rounded-full border border-slate-200 font-label-mono text-xs"><button type="button" onClick={() => void changeAppLanguage('vi')} className={`bg-transparent border-0 cursor-pointer ${!isEn ? 'text-secondary font-bold' : 'text-slate-500'}`}>VI</button><span className="text-slate-300">|</span><button type="button" onClick={() => void changeAppLanguage('en')} className={`bg-transparent border-0 cursor-pointer ${isEn ? 'text-secondary font-bold' : 'text-slate-500'}`}>EN</button></div><button className="profile-back" onClick={() => navigate('/')}>{t('profile.backHome')}</button></div>
      </header>

      <main className="profile-shell">
        <div className="profile-heading"><div><p className="profile-kicker">YOUR PERSONAL SPACE</p><h1>{t('profile.headingPrefix')} <em>{t('profile.headingHighlight')}</em></h1></div><span className="profile-id">ID / {profile.account.id.slice(0, 8).toUpperCase()}</span></div>

        <section className="profile-overview chrome-panel">
          <div className="profile-identity">
            <div className="profile-avatar">{displayImage ? <img src={displayImage} alt={t('profileFull.avatarAlt')} /> : <span>{initials}</span>}{editing && <label className="avatar-edit"><input type="file" accept="image/*" onChange={(event) => handleAvatar(event.target.files?.[0])} />✎</label>}</div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <p className="profile-kicker !m-0">MEMBER SINCE</p>
                <span
                  onClick={() => navigate('/pricing')}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider cursor-pointer ${
                    currentTier === 'pro'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                      : currentTier === 'plus'
                        ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white'
                        : 'bg-white/15 text-slate-200 border border-white/25'
                  }`}
                >
                  {activeSub
                    ? t('profileFull.tierDaysLeft', { tier: currentTier.toUpperCase(), count: subOverview?.remaining_days ?? 0 })
                    : t('profile.tierFree')}
                </span>
              </div>
              <h2>{profile.fullName || t('profileFull.customerFallback')}</h2>
              <p className="profile-email">{profile.account.email}</p>
            </div>
          </div>
          <div className="profile-stats"><div><strong>{totalPhotos}</strong><span>{t('profileFull.statTotalPhotos')}</span></div><div><strong>{soloPhotos}</strong><span>SOLO</span></div><div><strong>{groupPhotos}</strong><span>GROUP</span></div></div>
        </section>

        {/* Subscription Detail Banner Card */}
        <section
          className={`mt-6 rounded-2xl p-6 border shadow-sm transition-all ${
            currentTier === 'pro'
              ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border-amber-400/50'
              : currentTier === 'plus'
                ? 'bg-gradient-to-r from-fuchsia-50 via-white to-purple-50 text-slate-900 border-fuchsia-200'
                : 'bg-white/80 backdrop-blur-md text-slate-900 border-slate-200'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-mono uppercase tracking-widest opacity-70">
                  MEMBERSHIP.SUB
                </span>
                <Tag
                  color={currentTier === 'pro' ? 'gold' : currentTier === 'plus' ? 'magenta' : 'default'}
                  className="!m-0 !font-black !uppercase"
                >
                  {t('profile.tierPrefix')} {currentTier.toUpperCase()}
                </Tag>
                {activeSub?.cancel_at_period_end && (
                  <Tag color="orange" className="!m-0 !font-bold">
                    {t('profileFull.renewalOffTag')}
                  </Tag>
                )}
              </div>

              <h3 className={`text-xl font-extrabold m-0 ${currentTier === 'pro' ? 'text-white' : 'text-slate-900'}`}>
                {subLoading
                  ? t('profile.checkingPlan')
                  : activePlan?.name || t('profile.freePlanLabel')}
              </h3>

              {activeSub ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">{t('profile.startDate')}</div>
                    <div className="font-bold mt-0.5">{startStr || '—'}</div>
                  </div>
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">{t('profile.endDate')}</div>
                    <div className={`font-extrabold mt-0.5 ${currentTier === 'pro' ? 'text-amber-300' : 'text-fuchsia-700'}`}>
                      {endStr || '—'}
                    </div>
                  </div>
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">{t('profile.remainingAndPerks')}</div>
                    <div className="font-bold mt-0.5">
                      {t('profileFull.daysRemaining', { count: subOverview?.remaining_days ?? 0 })}
                      {(subOverview?.benefits?.booking_discount_pct || 0) > 0 &&
                        t('profileFull.bookingDiscountSuffix', { pct: subOverview?.benefits.booking_discount_pct })}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600 m-0 max-w-2xl leading-relaxed">
                  {t('profile.freeUpgradeHint')}
                </p>
              )}

              {activePlan?.features && activePlan.features.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {activePlan.features.map((feat, idx) => (
                    <span
                      key={idx}
                      className={`text-[11px] px-2.5 py-1 rounded-full border ${
                        currentTier === 'pro'
                          ? 'bg-amber-400/10 border-amber-400/30 text-amber-200'
                          : 'bg-white border-fuchsia-200 text-fuchsia-800'
                      }`}
                    >
                      ✓ {feat}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-row lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className={`px-5 py-2.5 rounded-xl text-xs font-extrabold border-0 cursor-pointer transition-transform hover:scale-[1.02] ${
                  currentTier === 'pro'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                    : 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
                }`}
              >
                {activeSub
                  ? currentTier === 'plus'
                    ? t('profileFull.upgradeProRenew')
                    : t('profileFull.renewExtend')
                  : t('profileFull.upgradePlusPro')}
              </button>

              {activeSub && (
                activeSub.cancel_at_period_end ? (
                  <button
                    type="button"
                    disabled={subActionLoading}
                    onClick={handleResumeSubscription}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-white border-0 cursor-pointer hover:opacity-90 disabled:opacity-50"
                  >
                    {subActionLoading ? t('profileFull.processing') : t('profileFull.resumeRenewal')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={subActionLoading}
                    onClick={handleCancelSubscription}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border disabled:opacity-50 ${
                      currentTier === 'pro'
                        ? 'bg-transparent border-white/25 text-slate-300 hover:bg-white/10'
                        : 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    {subActionLoading ? t('profileFull.processing') : t('profileFull.cancelRenewalEnd')}
                  </button>
                )
              )}
            </div>
          </div>
        </section>

        <section className="profile-content-grid">
          <article className="profile-card profile-details-card chrome-panel"><div className="window-strip"><span>PROFILE.DAT</span><i /><i /><b /></div><div className="card-heading"><div><p className="profile-kicker">PERSONAL DETAILS</p><h2>{t('profileFull.personalDetailsTitle')}</h2></div>{editing ? <div className="detail-actions"><button onClick={() => setEditing(false)}>{t('profileFull.cancel')}</button><button className="save-button" onClick={() => void saveProfile()} disabled={saving}>{saving ? t('profileFull.saving') : t('profileFull.saveChanges')}</button></div> : <button className="edit-button" onClick={() => setEditing(true)}>{t('profileFull.edit')}</button>}</div>
            <div className="details-form"><label>{t('profileFull.fullNameLabel')}<input disabled={!editing} value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} /></label><label>{t('profileFull.loginEmailLabel')}<input value={profile.account.email} disabled /></label><label>{t('profileFull.phoneLabel')}<input value={profile.phone || t('profileFull.notUpdated')} disabled /></label><label>{t('profileFull.birthdayLabel')}<input type="date" disabled={!editing} value={form.birthday} onChange={(event) => updateField('birthday', event.target.value)} /></label><label>{t('profileFull.cityLabel')}<select disabled={!editing} value={form.city} onChange={(event) => updateField('city', event.target.value)}><option value="">{t('profileFull.selectProvince')}</option>{provinces.map((province) => <option key={province.code} value={province.name}>{province.name}</option>)}</select></label><label>{t('profileFull.genderLabel')}<select disabled={!editing} value={form.gender || 'others'} onChange={(event) => updateField('gender', event.target.value)}><option value="male">{t('profileFull.genderMale')}</option><option value="female">{t('profileFull.genderFemale')}</option><option value="others">{t('profileFull.genderOthers')}</option></select></label></div>
            <div className="joined-date"><span>◷</span><div><small>{t('profileFull.joinedDateLabel')}</small><strong>{formatDate(profile.account.createdAt)}</strong></div></div>
          </article>

          <article className="profile-card history-card chrome-panel">
            <div className="window-strip"><span>MEMORIES.LOG</span><i /><i /><b /></div>

            {/* Header */}
            <div className="card-heading">
              <div>
                <p className="profile-kicker">YOUR MEMORIES</p>
                <h2>{t('profileFull.historyTitle')}</h2>
              </div>
              <select value={sort} onChange={(event) => setSort(event.target.value as SortOrder)}>
                <option value="newest">{t('profileFull.sortNewest')}</option>
                <option value="oldest">{t('profileFull.sortOldest')}</option>
              </select>
            </div>

            {/* Stats bar */}
            {history.length > 0 && (
              <div className="history-stats-bar">
                <div className="history-stat">
                  <span className="history-stat-value">{totalPhotos}</span>
                  <span className="history-stat-label">{t('profileFull.totalSessions')}</span>
                </div>
                <div className="history-stat">
                  <span className="history-stat-value solo">{soloPhotos}</span>
                  <span className="history-stat-label">{t('profileFull.soloSessions')}</span>
                </div>
                <div className="history-stat">
                  <span className="history-stat-value group">{groupPhotos}</span>
                  <span className="history-stat-label">{t('profileFull.groupSessions')}</span>
                </div>
              </div>
            )}

            {/* Filter tabs */}
            <div className="history-tabs">
              <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                {t('profileFull.tabAll')} {filter === 'all' && history.length > 0 && <span className="tab-badge">{totalPhotos}</span>}
              </button>
              <button className={filter === 'solo' ? 'active' : ''} onClick={() => setFilter('solo')}>
                {t('profileFull.soloSessions')} {filter === 'solo' && history.length > 0 && <span className="tab-badge">{soloPhotos}</span>}
              </button>
              <button className={filter === 'group' ? 'active' : ''} onClick={() => setFilter('group')}>
                {t('profileFull.groupSessions')} {filter === 'group' && history.length > 0 && <span className="tab-badge">{groupPhotos}</span>}
              </button>
            </div>

            {/* Loading state */}
            {historyLoading ? (
              <div className="history-loading">
                <div className="history-loading-dots">
                  <span /><span /><span />
                </div>
                <p>{t('profileFull.loadingHistory')}</p>
              </div>
            ) : history.length ? (
              <>
                <div className="photo-grid">
                  {visibleHistory.map((photo) => (
                    <figure key={photo.id} className="photo-card">
                      <div className="photo-card-img-wrap">
                        <img src={photo.imageUrl} alt={photo.title || t('profileFull.photoAlt')} loading="lazy" />
                        <div className="photo-card-overlay">
                          <span className={`photo-type-badge ${photo.sessionType}`}>
                            {photo.sessionType === 'solo' ? t('profileFull.badgeSolo') : t('profileFull.badgeGroup')}
                          </span>
                          <span className="photo-source-badge">{photo.isPosted ? t('profileFull.statusPosted') : t('profileFull.statusSavedOnly')}</span>
                          <button
                            className="photo-view-btn"
                            onClick={() => photo.sessionType === 'group'
                              ? void openGroupSession(photo)
                              : window.open(photo.imageUrl, '_blank', 'noopener,noreferrer')}
                          >
                            {photo.sessionType === 'group' && photo.source === 'history' ? t('profileFull.viewVariants') : t('profileFull.viewPhoto')}
                          </button>
                        </div>
                      </div>
                      <figcaption>
                        <span className={`session-dot ${photo.sessionType}`} />
                        <small>{formatDate(photo.createdAt)}</small>
                        {photo.title && <small className="photo-title-label" title={photo.title}>— {photo.title.length > 18 ? photo.title.slice(0, 18) + '…' : photo.title}</small>}
                      </figcaption>
                    </figure>
                  ))}
                </div>

                {/* Show more / summary */}
                <div className="history-footer">
                  <span className="history-showing">
                    {t('profileFull.showingPrefix')} <strong>{visibleHistory.length}</strong> / <strong>{history.length}</strong> {t('profileFull.showingSuffix')}
                  </span>
                  {hasMore && (
                    <button
                      className="load-more-btn"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    >
                      {t('profileFull.loadMorePhotos', { count: Math.min(PAGE_SIZE, history.length - visibleCount) })}
                    </button>
                  )}
                  {!hasMore && history.length > PAGE_SIZE && (
                    <button
                      className="collapse-btn"
                      onClick={() => setVisibleCount(PAGE_SIZE)}
                    >
                      {t('profileFull.collapse')}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="history-empty">
                <span>✦</span>
                <h3>{t('profileFull.emptyHistoryTitle')}</h3>
                <p>{t('profileFull.emptyHistoryDesc')}</p>
                <button onClick={() => navigate('/capture')}>{t('profileFull.startCaptureCta')}</button>
              </div>
            )}
          </article>
        </section>
      </main>
      <Modal
        title={t('profileFull.groupModalTitle')}
        open={Boolean(selectedGroupSession)}
        onCancel={() => {
          setSelectedGroupSession(null)
          setGroupAlbum(null)
          setGroupAlbumExpiryDelay(null)
        }}
        footer={null}
        width={840}
      >
        <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm">
            <ClockCircleOutlined className={groupAlbumExpired ? 'mt-0.5 text-slate-400' : 'mt-0.5 text-sky-600'} />
            <div>
              <p className="font-semibold text-slate-800">
                {groupAlbumExpired
                  ? (groupAlbum ? t('profileFull.albumExpired') : t('profileFull.albumMissing'))
                  : t('profileFull.albumMemoryTitle')}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {groupAlbum
                  ? t('profileFull.albumExpiresUntil', { date: formatDate(groupAlbum.expiresAt) })
                  : t('profileFull.albumPathError')}
              </p>
            </div>
          </div>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            disabled={!groupAlbum?.roomCode || groupAlbumExpired}
            onClick={() => {
              if (!groupAlbum?.roomCode) return
              navigate(`/group/${encodeURIComponent(groupAlbum.roomCode)}/album`)
            }}
          >
            {groupAlbumExpired ? t('profileFull.folderExpired') : t('profileFull.openAlbumFolder')}
          </Button>
        </div>
        {groupVariantsLoading ? (
          <div className="flex justify-center py-12"><Spin /></div>
        ) : groupVariants.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {groupVariants.map((variant) => (
              <a key={variant.id} href={variant.photoUrl} target="_blank" rel="noreferrer" className="text-center">
                <img
                  src={variant.photoUrl}
                  alt={t('profileFull.variantEditedByAlt', { username: variant.username })}
                  className="mb-2 aspect-square w-full rounded-lg object-cover"
                />
                <strong className="block">{variant.username}</strong>
                <small>{formatDate(variant.createdAt)}</small>
              </a>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-slate-500">{t('profileFull.noVariantsSaved')}</p>
        )}
      </Modal>
    </div>
  )
}

export default ProfilePage
