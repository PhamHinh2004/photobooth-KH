import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, message, Modal, Spin, Tag } from 'antd'
import { ClockCircleOutlined, FolderOpenOutlined } from '@ant-design/icons'
import { authApi } from '@/api/auth.api'
import { socialApi } from '@/api/social.api'
import { subscriptionApi, type MySubscriptionOverview } from '@/api/subscription.api'
import { useAuthStore } from '@/stores/auth.store'
import { useAccountCacheStore } from '@/stores/account-cache.store'
import type { CustomerProfile, GroupPhotoHistoryResponse, GroupPhotoHistoryVariant, PhotoSession } from '@/types/auth.types'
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

const formatDate = (value?: string | null) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value)) : 'Chưa cập nhật'
const getRemainingStorageTime = (expiresAt: string) => new Date(expiresAt).getTime() - Date.now()

const ProfilePage = () => {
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
        message.error('Không thể tải hồ sơ. Vui lòng đăng nhập lại.')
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
      title: 'Hủy gia hạn gói thành viên?',
      content: 'Bạn vẫn được sử dụng đầy đủ đặc quyền của gói cho đến hết ngày hết hạn hiện tại.',
      okText: 'Xác nhận hủy gia hạn',
      okButtonProps: { danger: true },
      cancelText: 'Giữ lại',
      onOk: async () => {
        try {
          setSubActionLoading(true)
          await subscriptionApi.cancelAtPeriodEnd('Hủy từ trang hồ sơ cá nhân')
          message.success('Đã ghi nhận hủy gia hạn cuối kỳ.')
          await reloadSubscription()
        } catch (err: any) {
          message.error(err?.response?.data?.message || 'Không thể hủy gia hạn gói')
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
      message.success('Đã khôi phục gói thành viên thành công!')
      await reloadSubscription()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể khôi phục gói')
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
        message.error('Không thể tải lịch sử chụp.')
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
      message.error(error instanceof Error ? error.message : 'Không thể tải các phiên bản ảnh nhóm.')
    } finally {
      setGroupVariantsLoading(false)
    }
  }

  const handleAvatar = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      message.warning('Vui lòng chọn file hình ảnh.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      message.warning('Ảnh đại diện không được lớn hơn 2MB.')
      return
    }
    setAvatarFile(file)
    setPreviewImage(URL.createObjectURL(file))
  }

  const saveProfile = async () => {
    if (!form.fullName.trim()) {
      message.warning('Họ và tên không được để trống.')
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
      message.success('Đã cập nhật hồ sơ.')
    } catch {
      message.error('Cập nhật hồ sơ thất bại.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="profile-loading">ĐANG TẢI HỒ SƠ...</div>
  if (!profile) return null

  const currentTier = subOverview?.current_tier || 'free'
  const activeSub = subOverview?.active_subscription
  const activePlan = activeSub?.plan
  const startStr = activeSub?.current_period_start
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(activeSub.current_period_start),
      )
    : null
  const endStr = activeSub?.current_period_end
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(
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
            title="Xem chi tiết các gói thành viên"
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
        <button className="profile-back" onClick={() => navigate('/')}>← Về trang chủ</button>
      </header>

      <main className="profile-shell">
        <div className="profile-heading"><div><p className="profile-kicker">YOUR PERSONAL SPACE</p><h1>Hồ sơ <em>của bạn.</em></h1></div><span className="profile-id">ID / {profile.account.id.slice(0, 8).toUpperCase()}</span></div>

        <section className="profile-overview chrome-panel">
          <div className="profile-identity">
            <div className="profile-avatar">{displayImage ? <img src={displayImage} alt="Ảnh đại diện" /> : <span>{initials}</span>}{editing && <label className="avatar-edit"><input type="file" accept="image/*" onChange={(event) => handleAvatar(event.target.files?.[0])} />✎</label>}</div>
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
                    ? `${currentTier.toUpperCase()} • Còn ${subOverview?.remaining_days ?? 0} ngày`
                    : 'HẠNG FREE'}
                </span>
              </div>
              <h2>{profile.fullName || 'Khách hàng'}</h2>
              <p className="profile-email">{profile.account.email}</p>
            </div>
          </div>
          <div className="profile-stats"><div><strong>{totalPhotos}</strong><span>ẢNH ĐÃ CHỤP</span></div><div><strong>{soloPhotos}</strong><span>SOLO</span></div><div><strong>{groupPhotos}</strong><span>GROUP</span></div></div>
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
                  HẠNG {currentTier.toUpperCase()}
                </Tag>
                {activeSub?.cancel_at_period_end && (
                  <Tag color="orange" className="!m-0 !font-bold">
                    Đã tắt gia hạn (Giữ quyền đến hết hạn)
                  </Tag>
                )}
              </div>

              <h3 className={`text-xl font-extrabold m-0 ${currentTier === 'pro' ? 'text-white' : 'text-slate-900'}`}>
                {subLoading
                  ? 'Đang kiểm tra gói thành viên...'
                  : activePlan?.name || 'KH Free • Gói cơ bản miễn phí'}
              </h3>

              {activeSub ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">Ngày kích hoạt</div>
                    <div className="font-bold mt-0.5">{startStr || '—'}</div>
                  </div>
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">Ngày hết hạn</div>
                    <div className={`font-extrabold mt-0.5 ${currentTier === 'pro' ? 'text-amber-300' : 'text-fuchsia-700'}`}>
                      {endStr || '—'}
                    </div>
                  </div>
                  <div className={`rounded-xl p-3 border ${currentTier === 'pro' ? 'bg-white/5 border-white/10' : 'bg-white border-fuchsia-100'}`}>
                    <div className="opacity-65 text-[10px] uppercase font-bold">Thời gian còn lại & Ưu đãi</div>
                    <div className="font-bold mt-0.5">
                      Còn {subOverview?.remaining_days ?? 0} ngày
                      {(subOverview?.benefits?.booking_discount_pct || 0) > 0 &&
                        ` • Giảm ${subOverview?.benefits.booking_discount_pct}% Booking`}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600 m-0 max-w-2xl leading-relaxed">
                  Bạn đang sử dụng các mẫu Frame Free cơ bản. Nâng cấp lên <b>KH Plus</b> hoặc <b>KH Pro VIP</b> để mở khóa kho Frame độc quyền và nhận chiết khấu khi đặt lịch chụp sự kiện.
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
                    ? 'Nâng cấp Pro / Gia hạn →'
                    : 'Gia hạn cộng dồn ngày →'
                  : 'Nâng cấp Plus / Pro →'}
              </button>

              {activeSub && (
                activeSub.cancel_at_period_end ? (
                  <button
                    type="button"
                    disabled={subActionLoading}
                    onClick={handleResumeSubscription}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-white border-0 cursor-pointer hover:opacity-90 disabled:opacity-50"
                  >
                    {subActionLoading ? 'Đang xử lý...' : 'Khôi phục gia hạn'}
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
                    {subActionLoading ? 'Đang xử lý...' : 'Hủy gia hạn cuối kỳ'}
                  </button>
                )
              )}
            </div>
          </div>
        </section>

        <section className="profile-content-grid">
          <article className="profile-card profile-details-card chrome-panel"><div className="window-strip"><span>PROFILE.DAT</span><i /><i /><b /></div><div className="card-heading"><div><p className="profile-kicker">PERSONAL DETAILS</p><h2>Thông tin cá nhân</h2></div>{editing ? <div className="detail-actions"><button onClick={() => setEditing(false)}>Hủy</button><button className="save-button" onClick={() => void saveProfile()} disabled={saving}>{saving ? 'ĐANG LƯU' : 'LƯU THAY ĐỔI'}</button></div> : <button className="edit-button" onClick={() => setEditing(true)}>✎ Chỉnh sửa</button>}</div>
            <div className="details-form"><label>HỌ VÀ TÊN<input disabled={!editing} value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} /></label><label>EMAIL ĐĂNG NHẬP<input value={profile.account.email} disabled /></label><label>SỐ ĐIỆN THOẠI<input value={profile.phone || 'Chưa cập nhật'} disabled /></label><label>NGÀY SINH<input type="date" disabled={!editing} value={form.birthday} onChange={(event) => updateField('birthday', event.target.value)} /></label><label>THÀNH PHỐ<select disabled={!editing} value={form.city} onChange={(event) => updateField('city', event.target.value)}><option value="">Chọn tỉnh / thành phố</option>{provinces.map((province) => <option key={province.code} value={province.name}>{province.name}</option>)}</select></label><label>GIỚI TÍNH<select disabled={!editing} value={form.gender || 'others'} onChange={(event) => updateField('gender', event.target.value)}><option value="male">Nam</option><option value="female">Nữ</option><option value="others">Khác</option></select></label></div>
            <div className="joined-date"><span>◷</span><div><small>NGÀY GIA NHẬP</small><strong>{formatDate(profile.account.createdAt)}</strong></div></div>
          </article>

          <article className="profile-card history-card chrome-panel">
            <div className="window-strip"><span>MEMORIES.LOG</span><i /><i /><b /></div>

            {/* Header */}
            <div className="card-heading">
              <div>
                <p className="profile-kicker">YOUR MEMORIES</p>
                <h2>Lịch sử chụp</h2>
              </div>
              <select value={sort} onChange={(event) => setSort(event.target.value as SortOrder)}>
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
              </select>
            </div>

            {/* Stats bar */}
            {history.length > 0 && (
              <div className="history-stats-bar">
                <div className="history-stat">
                  <span className="history-stat-value">{totalPhotos}</span>
                  <span className="history-stat-label">Tổng lần chụp</span>
                </div>
                <div className="history-stat">
                  <span className="history-stat-value solo">{soloPhotos}</span>
                  <span className="history-stat-label">Chụp đơn</span>
                </div>
                <div className="history-stat">
                  <span className="history-stat-value group">{groupPhotos}</span>
                  <span className="history-stat-label">Chụp nhóm</span>
                </div>
              </div>
            )}

            {/* Filter tabs */}
            <div className="history-tabs">
              <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                Tất cả {filter === 'all' && history.length > 0 && <span className="tab-badge">{totalPhotos}</span>}
              </button>
              <button className={filter === 'solo' ? 'active' : ''} onClick={() => setFilter('solo')}>
                Chụp đơn {filter === 'solo' && history.length > 0 && <span className="tab-badge">{soloPhotos}</span>}
              </button>
              <button className={filter === 'group' ? 'active' : ''} onClick={() => setFilter('group')}>
                Chụp nhóm {filter === 'group' && history.length > 0 && <span className="tab-badge">{groupPhotos}</span>}
              </button>
            </div>

            {/* Loading state */}
            {historyLoading ? (
              <div className="history-loading">
                <div className="history-loading-dots">
                  <span /><span /><span />
                </div>
                <p>Đang tải lịch sử...</p>
              </div>
            ) : history.length ? (
              <>
                <div className="photo-grid">
                  {visibleHistory.map((photo) => (
                    <figure key={photo.id} className="photo-card">
                      <div className="photo-card-img-wrap">
                        <img src={photo.imageUrl} alt={photo.title || 'Ảnh photobooth'} loading="lazy" />
                        <div className="photo-card-overlay">
                          <span className={`photo-type-badge ${photo.sessionType}`}>
                            {photo.sessionType === 'solo' ? '👤 Solo' : '👥 Nhóm'}
                          </span>
                          <span className="photo-source-badge">{photo.isPosted ? 'Đã đăng' : 'Chỉ lưu'}</span>
                          <button
                            className="photo-view-btn"
                            onClick={() => photo.sessionType === 'group'
                              ? void openGroupSession(photo)
                              : window.open(photo.imageUrl, '_blank', 'noopener,noreferrer')}
                          >
                            {photo.sessionType === 'group' && photo.source === 'history' ? '🔍 Xem các phiên bản' : '🔍 Xem ảnh'}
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
                    Hiển thị <strong>{visibleHistory.length}</strong> / <strong>{history.length}</strong> lần chụp
                  </span>
                  {hasMore && (
                    <button
                      className="load-more-btn"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    >
                      Xem thêm {Math.min(PAGE_SIZE, history.length - visibleCount)} ảnh ↓
                    </button>
                  )}
                  {!hasMore && history.length > PAGE_SIZE && (
                    <button
                      className="collapse-btn"
                      onClick={() => setVisibleCount(PAGE_SIZE)}
                    >
                      Thu gọn ↑
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="history-empty">
                <span>✦</span>
                <h3>Chưa có kỷ niệm nào</h3>
                <p>Những bức ảnh bạn lưu lại sẽ xuất hiện ở đây.</p>
                <button onClick={() => navigate('/capture')}>BẮT ĐẦU CHỤP ↗</button>
              </div>
            )}
          </article>
        </section>
      </main>
      <Modal
        title="Các phiên bản ảnh nhóm"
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
                  ? (groupAlbum ? 'Album đã hết thời hạn lưu trữ' : 'Không có thông tin album')
                  : 'Album kỷ niệm của buổi chụp nhóm'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {groupAlbum
                  ? `Thời hạn lưu đến ${formatDate(groupAlbum.expiresAt)}`
                  : 'Không thể xác định đường dẫn thư mục lưu trữ.'}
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
            {groupAlbumExpired ? 'Folder đã hết hạn' : 'Mở folder album'}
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
                  alt={`Ảnh do ${variant.username} chỉnh sửa`}
                  className="mb-2 aspect-square w-full rounded-lg object-cover"
                />
                <strong className="block">{variant.username}</strong>
                <small>{formatDate(variant.createdAt)}</small>
              </a>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-slate-500">Chưa có phiên bản ảnh nào được lưu.</p>
        )}
      </Modal>
    </div>
  )
}

export default ProfilePage
