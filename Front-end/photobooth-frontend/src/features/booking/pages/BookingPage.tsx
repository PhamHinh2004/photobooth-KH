import { useTranslation } from 'react-i18next'
import React, { useState, useMemo, useEffect, useRef } from 'react'
import { message, Spin } from 'antd'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudDownload,
  Crown,
  Gift,
  GraduationCap,
  Grid,
  Headphones,
  Heart,
  HelpCircle,
  Mail,
  MapPin,
  PartyPopper,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  UserCheck,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/shared/stores/auth.store'
import { useAccountCacheStore } from '@/features/auth/stores/account-cache.store'
import { formatCurrency, isEnglishLang, localizeAddon } from '@/shared/i18n/backend-i18n'
import {
  bookingApi,
  type BankTransferInfo,
  type BookingPricingConfig,
  type BookingResponse,
  type PriceBreakdownResponse,
} from '@/features/booking/api/booking.api'
import { addonsApi, type AddonItem } from '@/features/booking/api/addons.api'
import type { MySubscriptionOverview } from '@/features/subscription/api/subscription.api'
import { useBookingSocket } from '@/features/booking/hooks/useBookingSocket'
import { ZaloPayPaymentModal } from '@/features/booking/components/ZaloPayPaymentModal'
import { NotionTimePicker } from '@/features/booking/components/NotionTimePicker'
import { VietnamAddressPicker, type VietnamAddressData } from '@/features/booking/components/VietnamAddressPicker'

// 01. Danh sách loại sự kiện
const EVENT_TYPES = [
  {
    id: 'wedding',
    name: 'Tiệc Cưới Hôn Lễ',
    nameKey: 'bookingFull.eventTypes.wedding.name',
    descKey: 'bookingFull.eventTypes.wedding.desc',
    icon: Heart,
    accent: 'bg-rose-50 text-rose-600 border-rose-200',
  },
  {
    id: 'birthday',
    name: 'Sinh Nhật & Thôi Nôi',
    nameKey: 'bookingFull.eventTypes.birthday.name',
    descKey: 'bookingFull.eventTypes.birthday.desc',
    icon: Cake,
    accent: 'bg-amber-50 text-amber-600 border-amber-200',
  },
  {
    id: 'corporate',
    name: 'Doanh Nghiệp / Gala YEP',
    nameKey: 'bookingFull.eventTypes.corporate.name',
    descKey: 'bookingFull.eventTypes.corporate.desc',
    icon: Building2,
    accent: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  },
  {
    id: 'prom',
    name: 'Prom & Tri Ân Học Đường',
    nameKey: 'bookingFull.eventTypes.prom.name',
    descKey: 'bookingFull.eventTypes.prom.desc',
    icon: GraduationCap,
    accent: 'bg-violet-50 text-violet-600 border-violet-200',
  },
  {
    id: 'popup',
    name: 'Brand Pop-up & Khai Trương',
    nameKey: 'bookingFull.eventTypes.popup.name',
    descKey: 'bookingFull.eventTypes.popup.desc',
    icon: PartyPopper,
    accent: 'bg-pink-50 text-pink-600 border-pink-200',
  },
]

// 02. Giá trị dự phòng mặc định khi chưa tải xong cấu hình bảng giá từ API
const DEFAULT_PRICING_CONFIG: BookingPricingConfig = {
  hourly_rate: 1200000,
  hourly_rate_addon_id: null,
  extra_frame_price: 50000,
  extra_frame_addon_id: null,
  free_frames_limit: 2,
  early_bird_enabled: true,
  early_bird_days: 14,
  early_bird_discount_pct: 10,
  min_duration_hours: 2,
  setup_buffer_minutes: 90,
  cleanup_buffer_minutes: 30,
  hold_duration_minutes: 15,
  travel_zones: [],
  updated_at: '',
}

// 03. Quyền lợi tiêu chuẩn ({t('booking.step3Badge')} cho mọi đơn đặt lịch)
const BASE_FEATURES = [
  {
    icon: Printer,
    titleKey: 'bookingFull.baseFeatures.f1Title',
    descKey: 'bookingFull.baseFeatures.f1Desc',
  },
  {
    icon: Headphones,
    titleKey: 'bookingFull.baseFeatures.f2Title',
    descKey: 'bookingFull.baseFeatures.f2Desc',
  },
  {
    icon: Grid,
    titleKey: 'bookingFull.baseFeatures.f3Title',
    descKey: 'bookingFull.baseFeatures.f3Desc',
  },
  {
    icon: QrCode,
    titleKey: 'bookingFull.baseFeatures.f4Title',
    descKey: 'bookingFull.baseFeatures.f4Desc',
  },
  {
    icon: CloudDownload,
    titleKey: 'bookingFull.baseFeatures.f5Title',
    descKey: 'bookingFull.baseFeatures.f5Desc',
  },
  {
    icon: Clock,
    titleKey: 'bookingFull.baseFeatures.f6Title',
    descKey: 'bookingFull.baseFeatures.f6Desc',
  },
]

// FAQ Items
const FAQ_ITEMS = [
  { qKey: 'bookingFull.faq.q1', aKey: 'bookingFull.faq.a1' },
  { qKey: 'bookingFull.faq.q2', aKey: 'bookingFull.faq.a2' },
  { qKey: 'bookingFull.faq.q3', aKey: 'bookingFull.faq.a3' },
  { qKey: 'bookingFull.faq.q4', aKey: 'bookingFull.faq.a4' },
]

const EMPTY_ADDRESS: VietnamAddressData = {
  province: '',
  district: '',
  ward: '',
  detailAddress: '',
  fullAddress: '',
  fee: 0,
  feeLabel: 'Vui lòng chọn Tỉnh / Thành phố để tính phí di chuyển',
}

export const BookingPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuthStore()

  const [nowAnchorMs] = useState<number>(() => Date.now())

  // Ngày nhỏ nhất có thể chọn (hôm nay theo giờ VN) và ngày gợi ý mặc định (+16 ngày để hưởng ưu đãi đặt sớm)
  const { minDateStr, defaultEventDate } = useMemo(() => {
    const nowVn = new Date(nowAnchorMs + 7 * 3600 * 1000)
    const minStr = nowVn.toISOString().split('T')[0]
    const def = new Date(nowVn)
    def.setDate(def.getDate() + 16)
    return {
      minDateStr: minStr,
      defaultEventDate: def.toISOString().split('T')[0],
    }
  }, [nowAnchorMs])

  // State các bước form
  const [selectedEventType, setSelectedEventType] = useState<string>('wedding')
  const [eventDate, setEventDate] = useState<string>(defaultEventDate)
  const [guestScale, setGuestScale] = useState<string>('150 - 300 khách (Tiệc cưới phổ biến, Year End Party)')
  const [startTime, setStartTime] = useState<string>('18:00')
  const [endTime, setEndTime] = useState<string>('22:00')

  // State Địa chỉ hành chính (Người dùng tự chọn & nhập, không điền sẵn địa chỉ giả)
  const [addressData, setAddressData] = useState<VietnamAddressData>(EMPTY_ADDRESS)

  // State Addons (chứa UUID thật từ bảng addon)
  const [selectedAddons, setSelectedAddons] = useState<string[]>([])

  // State thông tin liên hệ (Mặc định trống để người dùng trực tiếp nhập)
  const [contactName, setContactName] = useState<string>('')
  const [phone, setPhone] = useState<string>('')
  const [email, setEmail] = useState<string>('')
  const [note, setNote] = useState<string>('')

  // State Inline Validation
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState<boolean>(false)
  const [fillingFromAccount, setFillingFromAccount] = useState<boolean>(false)
  const errorSummaryRef = useRef<HTMLDivElement | null>(null)

  // State thanh toán & Modal
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [modalOpen, setModalOpen] = useState<boolean>(false)
  const [currentBooking, setCurrentBooking] = useState<BookingResponse | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string>('')
  const [qrCodeUrl, setQrCodeUrl] = useState<string | undefined>()
  const [expiresAt, setExpiresAt] = useState<string>('')
  const [paymentMeta, setPaymentMeta] = useState<{
    qrType?: 'image_url' | 'raw_text'
    paymentProvider?: 'sepay' | 'zalopay'
    paymentAmount?: number
    originalAmount?: number
    isTestAmountOverride?: boolean
    orderCode?: string
    bankInfo?: BankTransferInfo | null
  }>({})

  // State FAQ
  const [activeFaq, setActiveFaq] = useState<number | null>(0)

  // Khung giờ đang chọn có xung đột với lịch đã đặt hay không
  const [hasSlotConflict, setHasSlotConflict] = useState<boolean>(false)
  const [slotConflictMsg, setSlotConflictMsg] = useState<string | null>(null)

  // Danh sách các khung giờ bận / đang giữ chỗ qua WebSocket realtime (/bookings)
  const { occupiedSlots, isConnected: isBookingSocketConnected, refreshSlots } =
    useBookingSocket(eventDate)

  // Danh sách dịch vụ Add-ons động + Bảng giá Booking động từ API
  const [addons, setAddons] = useState<AddonItem[]>([])
  const [loadingAddons, setLoadingAddons] = useState<boolean>(true)
  const [pricingConfig, setPricingConfig] = useState<BookingPricingConfig>(DEFAULT_PRICING_CONFIG)
  const [serverQuote, setServerQuote] = useState<PriceBreakdownResponse | null>(null)
  const [mySubOverview, setMySubOverview] = useState<MySubscriptionOverview | null>(null)
  const ensureSubscription = useAccountCacheStore((s) => s.ensureSubscription)
  const ensureProfile = useAccountCacheStore((s) => s.ensureProfile)

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return
    let active = true
    void ensureSubscription(String(user.id))
      .then((res) => {
        if (active) setMySubOverview(res)
      })
      .catch(() => {
        if (active) setMySubOverview(null)
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, user?.id, ensureSubscription])

  const activeSubOverview = isAuthenticated && user?.id ? mySubOverview : null

  useEffect(() => {
    let mounted = true
    const fetchInitialData = async () => {
      try {
        setLoadingAddons(true)
        const [addonsRes, pricingRes] = await Promise.allSettled([
          addonsApi.getPublicAddons(),
          bookingApi.getPricingConfig(),
        ])

        if (mounted && addonsRes.status === 'fulfilled' && Array.isArray(addonsRes.value)) {
          setAddons(addonsRes.value)
          const defaultFreeIds = addonsRes.value.filter((a) => a.is_free).map((a) => a.id)
          if (defaultFreeIds.length > 0) {
            setSelectedAddons((prev) => (prev.length === 0 ? defaultFreeIds : prev))
          }
        }

        if (mounted && pricingRes.status === 'fulfilled' && pricingRes.value) {
          setPricingConfig(pricingRes.value)
        }
      } catch {
        // Fallback giữ mặc định nếu mất kết nối
      } finally {
        if (mounted) setLoadingAddons(false)
      }
    }
    fetchInitialData()
    return () => {
      mounted = false
    }
  }, [])



  // Tính số giờ chụp từ startTime đến endTime
  const durationHours = useMemo(() => {
    const [startH, startM] = startTime.split(':').map(Number)
    const [endH, endM] = endTime.split(':').map(Number)
    const startMins = (startH || 0) * 60 + (startM || 0)
    const endMins = (endH || 0) * 60 + (endM || 0)
    return Math.max(1, Math.round((endMins - startMins) / 60))
  }, [startTime, endTime])

  // Kiểm tra điều kiện ưu đãi đặt sớm theo cấu hình động từ Admin
  const isEarlyBird = useMemo(() => {
    if (!pricingConfig.early_bird_enabled || pricingConfig.early_bird_discount_pct <= 0) return false
    if (!eventDate) return false
    const targetStart = new Date(`${eventDate}T${startTime}:00+07:00`)
    if (Number.isNaN(targetStart.getTime())) return false
    const diffDays = (targetStart.getTime() - nowAnchorMs) / (1000 * 3600 * 24)
    return diffDays >= pricingConfig.early_bird_days
  }, [
    eventDate,
    startTime,
    nowAnchorMs,
    pricingConfig.early_bird_enabled,
    pricingConfig.early_bird_days,
    pricingConfig.early_bird_discount_pct,
  ])

  // Đồng bộ báo giá chuẩn từ Backend (POST /bookings/calculate-price) để khớp 100% lúc thanh toán
  useEffect(() => {
    if (!eventDate || !startTime || !endTime) return
    const startDate = new Date(`${eventDate}T${startTime}:00+07:00`)
    const endDate = new Date(`${eventDate}T${endTime}:00+07:00`)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return
    }

    let cancelled = false
    const timer = window.setTimeout(() => {
      const validAddonIds = selectedAddons.filter((id) => addons.some((a) => a.id === id))
      bookingApi
        .calculatePrice({
          start_at: startDate.toISOString(),
          end_at: endDate.toISOString(),
          city: addressData.province || undefined,
          district: addressData.district || undefined,
          addon_ids: validAddonIds,
        })
        .then((res) => {
          if (!cancelled) setServerQuote(res)
        })
        .catch(() => {
          // Giữ tính toán dự phòng từ pricingConfig nếu tạm thời lỗi mạng
        })
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    eventDate,
    startTime,
    endTime,
    addressData.province,
    addressData.district,
    selectedAddons,
    addons,
    isAuthenticated,
  ])

  const normalizedPhone = useMemo(() => phone.replace(/[\s.-]/g, ''), [phone])

  const validationErrors = useMemo(() => {
    const errs: {
      province?: string
      district?: string
      detailAddress?: string
      contactName?: string
      phone?: string
      email?: string
    } = {}

    if (!addressData.province.trim()) {
      errs.province = t('bookingFull.validation.provinceRequired')
    }
    if (!addressData.district.trim()) {
      errs.district = t('bookingFull.validation.districtRequired')
    }
    if (!addressData.detailAddress.trim()) {
      errs.detailAddress = t('bookingFull.validation.detailAddressRequired')
    }
    if (!contactName.trim()) {
      errs.contactName = t('bookingFull.validation.contactNameRequired')
    } else if (contactName.trim().length < 2) {
      errs.contactName = t('bookingFull.validation.contactNameMin')
    }
    if (!normalizedPhone) {
      errs.phone = t('bookingFull.validation.phoneRequired')
    } else if (!/^[0-9+]{9,15}$/.test(normalizedPhone)) {
      errs.phone = t('bookingFull.validation.phoneInvalid')
    }
    if (!email.trim()) {
      errs.email = t('bookingFull.validation.emailRequired')
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = t('bookingFull.validation.emailInvalid')
    }

    return errs
  }, [addressData.province, addressData.district, addressData.detailAddress, contactName, normalizedPhone, email])

  const visibleFieldErrors = useMemo(() => {
    const show = (key: keyof typeof validationErrors) =>
      submitAttempted || touchedFields[key] ? validationErrors[key] : undefined
    return {
      province: show('province'),
      district: show('district'),
      detailAddress: show('detailAddress'),
      contactName: show('contactName'),
      phone: show('phone'),
      email: show('email'),
    }
  }, [validationErrors, submitAttempted, touchedFields])

  const isAddressComplete =
    !validationErrors.province && !validationErrors.district && !validationErrors.detailAddress
  const isContactComplete =
    !validationErrors.contactName && !validationErrors.phone && !validationErrors.email
  const hasAnyFormError = !isAddressComplete || !isContactComplete

  const markFieldTouched = (field: string) => {
    setTouchedFields((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  }

  const scrollToSection = (sectionId: string, focusInputId?: string) => {
    const el = document.getElementById(sectionId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    if (focusInputId) {
      window.setTimeout(() => {
        document.getElementById(focusInputId)?.focus()
      }, 250)
    }
  }

  const handleFillFromAccount = async () => {
    if (!isAuthenticated || !user?.id) return
    setFillingFromAccount(true)
    try {
      const profile = await ensureProfile(String(user.id)).catch(() => null)
      const accountName = profile?.fullName?.trim() || user.name?.trim() || ''
      const accountEmail = profile?.account?.email?.trim() || user.email?.trim() || ''
      const accountPhone = profile?.phone?.trim() || ''

      if (accountName) setContactName(accountName)
      if (accountEmail) setEmail(accountEmail)
      if (accountPhone) setPhone(accountPhone)

      if (accountName || accountEmail || accountPhone) {
        message.success(
          accountPhone
            ? t('bookingFull.toast.fillSuccess')
            : t('bookingFull.toast.fillPartial'),
        )
      } else {
        message.info(t('bookingFull.toast.fillEmpty'))
      }
    } finally {
      setFillingFromAccount(false)
    }
  }



  // Tính toán tổng chi phí động (ưu tiên số liệu chuẩn từ Server, hiển thị tức thì từ pricingConfig)
  const quotation = useMemo(() => {
    const hourlyRate = serverQuote?.hourly_rate ?? pricingConfig.hourly_rate
    const hourlyPrice = serverQuote?.hourly_total ?? durationHours * hourlyRate

    const addonsTotal =
      serverQuote?.addons_total ??
      selectedAddons.reduce((sum, addId) => {
        const item = addons.find((a) => a.id === addId)
        return sum + (item && !item.is_free ? Number(item.price || 0) : 0)
      }, 0)

    const travelFee = addressData.province
      ? (serverQuote?.travel_fee ?? addressData.fee)
      : 0

    const subtotal = serverQuote?.subtotal ?? hourlyPrice + addonsTotal
    const earlyBirdPct = serverQuote?.early_bird_discount_pct ?? pricingConfig.early_bird_discount_pct
    const earlyBirdApplied = serverQuote?.early_bird_applied ?? isEarlyBird
    const discount =
      serverQuote?.early_bird_discount_amount ??
      (earlyBirdApplied ? Math.round((subtotal * earlyBirdPct) / 100) : 0)

    const vipDiscountPct = activeSubOverview?.benefits?.booking_discount_pct || 0
    const vipDiscount =
      serverQuote?.vip_discount_amount ??
      (vipDiscountPct > 0 ? Math.round((subtotal * vipDiscountPct) / 100) : 0)

    const total =
      serverQuote?.total ?? Math.max(0, subtotal - discount - vipDiscount) + travelFee

    return {
      durationHours,
      hourlyRate,
      hourlyPrice,
      addonsTotal,
      travelFee,
      discount,
      earlyBirdPct,
      earlyBirdApplied,
      vipDiscount,
      vipDiscountPct,
      vipTier: serverQuote?.vip_tier || activeSubOverview?.current_tier || 'free',
      subtotal,
      total,
    }
  }, [
    serverQuote,
    pricingConfig,
    durationHours,
    selectedAddons,
    addons,
    addressData.province,
    addressData.fee,
    isEarlyBird,
    activeSubOverview,
  ])

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  // Xử lý nộp đơn đặt lịch
  const handleSubmitBooking = async () => {
    setSubmitAttempted(true)

    if (!isAuthenticated) {
      message.warning(t('bookingFull.toast.loginRequired'))
      navigate('/login?redirect=/booking')
      return
    }

    if (hasSlotConflict) {
      message.error(slotConflictMsg || t('bookingFull.toast.slotConflict'))
      scrollToSection('step-02')
      return
    }

    if (hasAnyFormError) {
      message.error(t('bookingFull.toast.formIncomplete'))
      window.setTimeout(() => {
        errorSummaryRef.current?.focus()
        if (!isAddressComplete) {
          const targetInput = validationErrors.province
            ? 'booking-province'
            : validationErrors.district
              ? 'booking-district'
              : 'booking-detail-address'
          scrollToSection('step-05', targetInput)
        } else {
          const targetInput = validationErrors.contactName
            ? 'booking-contact-name'
            : validationErrors.phone
              ? 'booking-phone'
              : 'booking-email'
          scrollToSection('step-06', targetInput)
        }
      }, 50)
      return
    }

    try {
      setSubmitting(true)

      const startDateTime = new Date(`${eventDate}T${startTime}:00+07:00`).toISOString()
      const endDateTime = new Date(`${eventDate}T${endTime}:00+07:00`).toISOString()

      const eventTypeName = EVENT_TYPES.find((e) => e.id === selectedEventType)?.name || 'Sự kiện'
      const validAddonIds = selectedAddons.filter((id) => addons.some((a) => a.id === id))
      const addonsNames = validAddonIds
        .map((id) => addons.find((a) => a.id === id)?.name)
        .filter(Boolean)
        .join(', ')

      const addOnDescription = `[Thuê ${durationHours} giờ: ${startTime} - ${endTime}] + Khu vực: ${addressData.district ? addressData.district + ', ' : ''}${addressData.province} (${addressData.feeLabel}) + Quy mô: ${guestScale}. Dịch vụ thêm: ${addonsNames || 'Không có'}`

      const payload = {
        start_at: startDateTime,
        end_at: endDateTime,
        event_type: eventTypeName,
        add_on: addOnDescription,
        addon_ids: validAddonIds,
        city: addressData.province,
        district: addressData.district,
        address: addressData.fullAddress,
        contact_name: contactName.trim(),
        phone: normalizedPhone,
        email: email.trim(),
        note: note.trim() || undefined,
      }

      const res = await bookingApi.createBooking(payload)

      if (res && res.booking) {
        setCurrentBooking(res.booking)
        setPaymentUrl(res.payment_url)
        setQrCodeUrl(res.qr_code_url)
        setExpiresAt(res.expires_at)
        setPaymentMeta({
          qrType: res.qr_type,
          paymentProvider: res.payment_provider,
          paymentAmount: res.payment_amount,
          originalAmount: res.original_amount,
          isTestAmountOverride: res.is_test_amount_override,
          orderCode: res.order_code,
          bankInfo: res.bank_info || null,
        })
        setModalOpen(true)
        refreshSlots()
        if (res.is_confirmed || res.booking.status === 'confirmed') {
          message.success(t('bookingFull.toast.bookingConfirmed'))
        } else {
          message.success(t('bookingFull.toast.bookingCreated'))
        }
      }
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        t('bookingFull.toast.bookingError')
      message.error(errorMsg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-[#FAF9FB] min-h-screen text-gray-800 font-body pb-20 pt-20">
      {/* 1. TOP BANNER KHUYẾN MÃI */}
      <div className="bg-gradient-to-r from-purple-50 via-pink-50 to-rose-50 border-b border-pink-200/60 py-2.5 px-4 text-center">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-xs md:text-sm font-bold text-purple-900 tracking-wide">
          <Sparkles className="w-4 h-4 text-pink-600 shrink-0" />
          <span>
            {pricingConfig.early_bird_enabled && pricingConfig.early_bird_discount_pct > 0
              ? t('bookingFull.promoBanner', {
                  pct: pricingConfig.early_bird_discount_pct,
                  days: pricingConfig.early_bird_days,
                  setup: pricingConfig.setup_buffer_minutes,
                })
              : t('bookingFull.promoBannerNoEarlyBird', {
                  setup: pricingConfig.setup_buffer_minutes,
                })}
          </span>
        </div>
      </div>

      {/* 2. HERO SECTION */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-bold uppercase tracking-widest mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          {t('booking.badge')}
        </div>

        <h1 className="text-3xl md:text-5xl font-black font-headline text-slate-900 leading-tight">
          {t('booking.heroPrefix')}{' '}
          <span className="bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 bg-clip-text text-transparent">
            {t('booking.heroHighlight')}
          </span>
        </h1>

        <p className="max-w-2xl mx-auto mt-3 text-sm md:text-base text-slate-600 leading-relaxed">
          {t('booking.heroDesc')}
        </p>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 max-w-4xl mx-auto mt-7">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-purple-600 font-headline">1,200+</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">{t('booking.stat1Label')}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-pink-600 font-headline">{t('booking.stat2Value')}</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">{t('booking.stat2Label')}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-amber-600 font-headline">99.4%</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">{t('booking.stat3Label')}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-emerald-600 font-headline">100%</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">{t('booking.stat4Label')}</div>
          </div>
        </div>

        {/* Thanh định hướng các bước đặt lịch */}
        <div className="max-w-4xl mx-auto mt-6 bg-white/90 backdrop-blur-sm rounded-2xl border border-slate-200/80 p-2 shadow-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <button
              type="button"
              onClick={() => scrollToSection('step-01')}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/80 cursor-pointer hover:bg-emerald-100/70 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{t('booking.navStep1')}</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('step-02')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-semibold border cursor-pointer transition-colors ${
                hasSlotConflict
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/70'
              }`}
            >
              {hasSlotConflict ? (
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              )}
              <span>{t('bookingFull.navStep2')}</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('step-05')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-semibold border cursor-pointer transition-colors ${
                isAddressComplete
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/70'
                  : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100/70'
              }`}
            >
              {isAddressComplete ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-purple-600 shrink-0" />
              )}
              <span>{t('booking.navStep3')}</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('step-06')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-semibold border cursor-pointer transition-colors ${
                isContactComplete
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/70'
                  : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100/70'
              }`}
            >
              {isContactComplete ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <User className="w-3.5 h-3.5 text-purple-600 shrink-0" />
              )}
              <span>{t('booking.navStep4')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. MAIN FORM GRID + LIVE QUOTATION SIDEBAR */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          
          {/* CỘT TRÁI: CÁC BƯỚC FORM (8 CỘT) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* BƯỚC 01: CHỌN LOẠI SỰ KIỆN */}
            <section id="step-01" className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    01
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('booking.step1Title')}
                  </h2>
                </div>
                <span className="text-xs text-purple-700 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  {t('common.required')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                {t('booking.step1Desc')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {EVENT_TYPES.map((item) => {
                  const isSelected = selectedEventType === item.id
                  const IconComp = item.icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedEventType(item.id)}
                      className={`text-left relative p-4 rounded-2xl border-2 cursor-pointer transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/40 shadow-[0_4px_16px_rgba(168,85,247,0.12)]'
                          : 'border-slate-100 bg-white hover:border-purple-200 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.accent}`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? 'border-purple-600 bg-purple-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{t(item.nameKey)}</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-snug line-clamp-2">{t(item.descKey)}</p>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* BƯỚC 02: THỜI GIAN & NOTION CALENDAR TIME-SLOT */}
            <section id="step-02" className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    02
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('booking.step2Title')}
                  </h2>
                </div>
                <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  {t('booking.step2Badge')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                {t('booking.step2Desc')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                {/* Ngày diễn ra */}
                <div>
                  <label
                    htmlFor="booking-event-date"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4 text-purple-600" />
                    {t('bookingFull.step2.eventDateLabel')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-event-date"
                    type="date"
                    min={minDateStr}
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors"
                  />
                  {pricingConfig.early_bird_enabled && pricingConfig.early_bird_discount_pct > 0 && (
                    isEarlyBird ? (
                      <div className="mt-2 text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {t('bookingFull.step2.earlyBirdApplied', {
                            pct: pricingConfig.early_bird_discount_pct,
                            days: pricingConfig.early_bird_days,
                          })}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 text-[11px] text-slate-500">
                        {t('bookingFull.step2.earlyBirdHint', {
                          pct: pricingConfig.early_bird_discount_pct,
                          days: pricingConfig.early_bird_days,
                        })}
                      </div>
                    )
                  )}
                </div>

                {/* Quy mô khách */}
                <div>
                  <label
                    htmlFor="booking-guest-scale"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5"
                  >
                    <Users className="w-4 h-4 text-purple-600" />
                    {t('bookingFull.step2.guestScaleLabel')}
                  </label>
                  <select
                    id="booking-guest-scale"
                    value={guestScale}
                    onChange={(e) => setGuestScale(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors"
                  >
                    <option value="50 - 150 khách (Tiệc thân mật, Sinh nhật nhỏ)">{t('bookingFull.step2.scaleOpt1')}</option>
                    <option value="150 - 300 khách (Tiệc cưới phổ biến, Year End Party)">{t('bookingFull.step2.scaleOpt2')}</option>
                    <option value="300 - 500 khách (Gala lớn, Hội nghị)">{t('bookingFull.step2.scaleOpt3')}</option>
                    <option value="Trên 500 khách (Festival, Đại tiệc)">{t('bookingFull.step2.scaleOpt4')}</option>
                  </select>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {t('bookingFull.step2.guestScaleHint')}
                  </div>
                </div>
              </div>

              {/* Component Notion Calendar Timeline */}
              <NotionTimePicker
                date={eventDate}
                startTime={startTime}
                endTime={endTime}
                disabledSlots={occupiedSlots}
                isRealtimeConnected={isBookingSocketConnected}
                hourlyRate={quotation.hourlyRate}
                setupMinutes={pricingConfig.setup_buffer_minutes}
                cleanupMinutes={pricingConfig.cleanup_buffer_minutes}
                minDurationHours={pricingConfig.min_duration_hours}
                holdDurationMinutes={pricingConfig.hold_duration_minutes}
                onConflictChange={(hasConflict, msg) => {
                  setHasSlotConflict(hasConflict)
                  setSlotConflictMsg(msg)
                }}
                onChange={(start, end) => {
                  setStartTime(start)
                  setEndTime(end)
                }}
              />
            </section>

            {/* BƯỚC 03: QUYỀN LỢI TIÊU CHUẨN (BAO GỒM SẴN) */}
            <section id="step-03" className="bg-gradient-to-br from-purple-50/60 via-pink-50/30 to-white rounded-3xl p-6 md:p-7 border border-purple-100 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    03
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('booking.step3Title')}
                  </h2>
                </div>
                <span className="text-xs text-emerald-700 font-bold bg-emerald-100/80 px-3 py-1 rounded-full border border-emerald-300">
                  {t('bookingFull.step3.includedBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-5">
                {t('bookingFull.step3.desc')}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {BASE_FEATURES.map((item, idx) => {
                  const IconComp = item.icon
                  return (
                    <div
                      key={idx}
                      className="bg-white/90 p-4 rounded-2xl border border-slate-200/70 shadow-2xs flex items-start gap-3"
                    >
                      <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 leading-tight">
                          {t(item.titleKey, { setup: pricingConfig.setup_buffer_minutes })}
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-1 leading-normal">{t(item.descKey)}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* BƯỚC 04: DỊCH VỤ BỔ SUNG & CÁ NHÂN HÓA (ADD-ONS) */}
            <section id="step-04" className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    04
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('bookingFull.step4.title')}
                  </h2>
                </div>
                <span className="text-xs text-slate-500 font-bold bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
                  {t('bookingFull.step4.optionalBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">{t('bookingFull.step4.desc')}</p>

              <div className="space-y-3">
                {loadingAddons ? (
                  <div className="py-8 flex justify-center">
                    <Spin />
                  </div>
                ) : addons.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    {t('bookingFull.step4.empty')}
                  </div>
                ) : (
                  addons.map((rawAddon) => {
                    const addon = localizeAddon(rawAddon, isEn)
                    const isChecked = selectedAddons.includes(addon.id)
                    const isFreeAddon = addon.is_free || Number(addon.price) === 0
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        aria-pressed={isChecked}
                        onClick={() => toggleAddon(addon.id)}
                        className={`w-full text-left p-4 rounded-2xl border-2 cursor-pointer transition-all duration-150 flex items-start justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                          isChecked
                            ? 'border-purple-600 bg-purple-50/30'
                            : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`w-5 h-5 rounded-md border mt-0.5 flex items-center justify-center shrink-0 ${
                              isChecked
                                ? 'border-purple-600 bg-purple-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-bold text-slate-900">{addon.name}</h4>
                              {addon.tag && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                                  {addon.tag}
                                </span>
                              )}
                            </div>
                            {addon.description && (
                              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{addon.description}</p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {isFreeAddon ? (
                            <span className="text-xs font-bold text-pink-600 bg-pink-50 px-2.5 py-1 rounded-lg">
                              {t('bookingFull.step4.free')}
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-purple-700 font-mono">
                              +{formatCurrency(addon.price, isEn)}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </section>

            {/* BƯỚC 05: ĐỊA ĐIỂM TỔ CHỨC (API 63 TỈNH THÀNH / QUẬN HUYỆN / PHƯỜNG XÃ) */}
            <section id="step-05" className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    05
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('bookingFull.step5.title')}
                  </h2>
                </div>
                <span className="text-xs text-purple-700 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  {t('bookingFull.step5.requiredBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                {t('bookingFull.step5.desc')}
              </p>

              <VietnamAddressPicker
                value={{
                  province: addressData.province,
                  district: addressData.district,
                  ward: addressData.ward,
                  detailAddress: addressData.detailAddress,
                }}
                travelZones={pricingConfig.travel_zones}
                onChange={(data) => setAddressData(data)}
                errors={{
                  province: visibleFieldErrors.province,
                  district: visibleFieldErrors.district,
                  detailAddress: visibleFieldErrors.detailAddress,
                }}
                onFieldBlur={(field) => markFieldTouched(field)}
              />
            </section>

            {/* BƯỚC 06: THÔNG TIN NGƯỜI ĐẶT LỊCH */}
            <section id="step-06" className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-xs">
                    06
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-slate-900">
                    {t('bookingFull.step6.title')}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {isAuthenticated && user && (
                    <button
                      type="button"
                      onClick={handleFillFromAccount}
                      disabled={fillingFromAccount}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-full border border-purple-200 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{fillingFromAccount ? t('bookingFull.step6.fillingBtn') : t('bookingFull.step6.fillFromAccountBtn')}</span>
                    </button>
                  )}
                  <span className="text-xs text-slate-500 font-bold bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
                    {t('bookingFull.step6.requiredBadge')}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                {t('bookingFull.step6.desc')}
              </p>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="booking-contact-name"
                      className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                    >
                      <User className="w-3.5 h-3.5 text-purple-600" />
                      {t('bookingFull.step6.fullNameLabel')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="booking-contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      onBlur={() => markFieldTouched('contactName')}
                      aria-invalid={Boolean(visibleFieldErrors.contactName)}
                      placeholder={t('bookingFull.step6.fullNamePlaceholder')}
                      className={`w-full rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 ${
                        visibleFieldErrors.contactName
                          ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
                          : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
                      }`}
                    />
                    {visibleFieldErrors.contactName && (
                      <p className="text-[11px] font-medium text-rose-600 mt-1">
                        {visibleFieldErrors.contactName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="booking-phone"
                      className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-purple-600" />
                      {t('bookingFull.step6.phoneLabel')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onBlur={() => markFieldTouched('phone')}
                      aria-invalid={Boolean(visibleFieldErrors.phone)}
                      placeholder={t('bookingFull.step6.phonePlaceholder')}
                      className={`w-full rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 ${
                        visibleFieldErrors.phone
                          ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
                          : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
                      }`}
                    />
                    {visibleFieldErrors.phone && (
                      <p className="text-[11px] font-medium text-rose-600 mt-1">
                        {visibleFieldErrors.phone}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="booking-email"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-purple-600" />
                    {t('bookingFull.step6.emailLabel')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => markFieldTouched('email')}
                    aria-invalid={Boolean(visibleFieldErrors.email)}
                    placeholder={t('bookingFull.step6.emailPlaceholder')}
                    className={`w-full rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 ${
                      visibleFieldErrors.email
                        ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
                        : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
                    }`}
                  />
                  {visibleFieldErrors.email && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">
                      {visibleFieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="booking-note"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 block"
                  >
                    {t('bookingFull.step6.notesLabel')}
                  </label>
                  <textarea
                    id="booking-note"
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('bookingFull.step6.notesPlaceholder')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors"
                  />
                </div>
              </div>
            </section>

          </div>

          {/* CỘT PHẢI: LIVE QUOTATION SIDEBAR (4 CỘT) */}
          <div className="lg:col-span-4 sticky top-24">
            <div className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/80 shadow-[0_12px_36px_rgba(15,23,42,0.06)] relative overflow-hidden">
              
              {/* Header card */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-slate-400 font-bold block">
                    {t('bookingFull.sidebar.summaryLabel')}
                  </span>
                  <h3 className="text-lg font-black font-headline text-slate-900 mt-0.5">
                    {t('bookingFull.sidebar.liveQuoteTitle')}
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-200">
                  {t('bookingFull.sidebar.hourlyTag')}
                </span>
              </div>

              {/* Info */}
              <div className="py-4 border-b border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">{t('bookingFull.sidebar.eventType')}</span>
                  <span className="font-bold text-slate-900 text-right">
                    {(() => { const ev = EVENT_TYPES.find((e) => e.id === selectedEventType); return ev ? t(ev.nameKey) : t('bookingFull.eventTypes.fallback') })()}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">{t('bookingFull.sidebar.duration')}</span>
                  <span className="font-black text-purple-700 font-mono text-right">
                    {t('bookingFull.sidebar.durationVal', { hours: durationHours, start: startTime, end: endTime })}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">{t('bookingFull.sidebar.eventDate')}</span>
                  <span className="font-semibold text-slate-900 font-mono text-right">{eventDate}</span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">{t('bookingFull.sidebar.location')}</span>
                  <span
                    className={`font-medium text-right max-w-[190px] truncate ${
                      addressData.province ? 'text-slate-900' : 'text-amber-600 italic'
                    }`}
                    title={addressData.fullAddress || t('bookingFull.sidebar.notSelectedLocation')}
                  >
                    {addressData.province
                      ? `${addressData.district ? `${addressData.district}, ` : ''}${addressData.province}`
                      : t('bookingFull.sidebar.notSelectedLocation')}
                  </span>
                </div>
              </div>

              {/* Chi tiết giá */}
              <div className="py-4 border-b border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>
                    {t('bookingFull.sidebar.hourlyFee', {
                      hours: durationHours,
                      rate: formatCurrency(quotation.hourlyRate, isEn),
                    })}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatCurrency(quotation.hourlyPrice, isEn)}
                  </span>
                </div>

                {selectedAddons.map((addId) => {
                  const rawItem = addons.find((a) => a.id === addId)
                  if (!rawItem) return null
                  const item = localizeAddon(rawItem, isEn)
                  const isFreeAddon = item.is_free || Number(item.price) === 0
                  return (
                    <div key={addId} className="flex justify-between text-slate-600 gap-2">
                      <span className="truncate">• {item.name}:</span>
                      <span className="font-mono text-purple-700 font-semibold shrink-0">
                        {isFreeAddon ? t('bookingFull.sidebar.freeGift') : `+${formatCurrency(item.price, isEn)}`}
                      </span>
                    </div>
                  )
                })}

                <div className="flex justify-between text-slate-600">
                  <span>{t('bookingFull.sidebar.travelFeeLabel')}</span>
                  <span className="font-mono text-purple-700 font-semibold">
                    {!addressData.province
                      ? t('bookingFull.sidebar.notSelected')
                      : quotation.travelFee === 0
                        ? t('bookingFull.sidebar.freeFee')
                        : `+${formatCurrency(quotation.travelFee, isEn)}`}
                  </span>
                </div>

                {quotation.discount > 0 && (
                  <div className="flex justify-between text-pink-700 font-bold bg-pink-50 p-2.5 rounded-xl">
                    <span className="flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5" />
                      {t('bookingFull.sidebar.earlyBirdDiscount', { pct: quotation.earlyBirdPct })}
                    </span>
                    <span className="font-mono">-{formatCurrency(quotation.discount, isEn)}</span>
                  </div>
                )}

                {quotation.vipDiscount > 0 && (
                  <div className="flex justify-between text-amber-800 font-bold bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
                    <span className="flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      {t('bookingFull.sidebar.vipDiscount', { tier: quotation.vipTier.toUpperCase(), pct: quotation.vipDiscountPct })}
                    </span>
                    <span className="font-mono">-{formatCurrency(quotation.vipDiscount, isEn)}</span>
                  </div>
                )}
              </div>

              {/* Checklist nhanh & cảnh báo lỗi khi submit */}
              {submitAttempted && hasAnyFormError && (
                <div
                  ref={errorSummaryRef}
                  tabIndex={-1}
                  role="alert"
                  className="mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1 focus:outline-none"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{t('bookingFull.sidebar.missingTitle')}</span>
                  </div>
                  {!isAddressComplete && (
                    <button
                      type="button"
                      onClick={() => scrollToSection('step-05', 'booking-detail-address')}
                      className="block text-left text-[11px] text-rose-700 underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      {t('bookingFull.sidebar.missingStep5')}
                    </button>
                  )}
                  {!isContactComplete && (
                    <button
                      type="button"
                      onClick={() => scrollToSection('step-06', 'booking-contact-name')}
                      className="block text-left text-[11px] text-rose-700 underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      {t('bookingFull.sidebar.missingStep6')}
                    </button>
                  )}
                </div>
              )}

              {/* Tổng cộng */}
              <div className="pt-5 pb-5">
                <div className="flex items-baseline justify-between mb-1">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    {t('bookingFull.sidebar.totalLabel')}
                  </div>
                  <div className="text-2xl md:text-3xl font-black font-headline text-purple-700 font-mono">
                    {formatCurrency(quotation.total, isEn)}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 text-right">
                  {t('bookingFull.sidebar.vatIncluded')}
                </p>
              </div>

              {/* Nút hành động */}
              <button
                type="button"
                onClick={handleSubmitBooking}
                disabled={submitting || hasSlotConflict}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 text-white font-bold text-sm tracking-wide shadow-[0_8px_25px_rgba(219,39,119,0.3)] hover:shadow-[0_12px_30px_rgba(219,39,119,0.45)] hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer border-0 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Spin size="small" />
                    <span>{t('bookingFull.sidebar.creatingBtn')}</span>
                  </>
                ) : hasSlotConflict ? (
                  <>
                    <AlertCircle className="w-4 h-4" />
                    <span>{t('bookingFull.sidebar.conflictBtn')}</span>
                  </>
                ) : (
                  <>
                    <span>
                      {t('bookingFull.sidebar.submitBtn', {
                        hold: pricingConfig.hold_duration_minutes,
                      })}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Cam kết & hotline */}
              <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                <div className="text-xs text-slate-500">{t('bookingFull.sidebar.hotlinePrompt')}</div>
                <a
                  href="tel:19008829"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-purple-700 mt-1 hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  1900 8829 (Zalo / Hotline 24/7)
                </a>
              </div>

              {/* Policy highlights */}
              <div className="mt-4 space-y-2 text-[11px] text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t('bookingFull.sidebar.trust1')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t('bookingFull.sidebar.trust2')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CloudDownload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t('bookingFull.sidebar.trust3')}</span>
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>

      {/* 4. REAL EVENTS PORTFOLIO SECTION */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-[11px] font-bold tracking-widest uppercase text-purple-600 bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
            {t('bookingFull.gallery.badge')}
          </span>
          <h2 className="text-2xl md:text-4xl font-black font-headline text-gray-900 mt-3">
            {t('bookingFull.gallery.title')}
          </h2>
          <p className="text-xs md:text-sm text-gray-500 mt-2">
            {t('bookingFull.gallery.desc')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80"
                alt={t('bookingFull.gallery.card1Alt')}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                {t('bookingFull.gallery.card1Badge')}
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                {t('bookingFull.gallery.card1Prints')}
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-purple-600 uppercase">GEM Center, Q.1</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">{t('bookingFull.gallery.card1Title')}</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                {t('bookingFull.gallery.card1Desc')}
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">{t('bookingFull.gallery.card1Meta')}</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  {t('bookingFull.gallery.rating')}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80"
                alt={t('bookingFull.gallery.card2Alt')}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                {t('bookingFull.gallery.card2Badge')}
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                {t('bookingFull.gallery.card2Prints')}
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-pink-600 uppercase">The Coffee Club, Tây Hồ</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">{t('bookingFull.gallery.card2Title')}</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                {t('bookingFull.gallery.card2Desc')}
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">{t('bookingFull.gallery.card2Meta')}</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  {t('bookingFull.gallery.rating')}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80"
                alt={t('bookingFull.gallery.card3Alt')}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                Gala Year End Party Tech Corp
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                {t('bookingFull.gallery.card3Prints')}
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-emerald-600 uppercase">JW Marriott Hanoi</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">{t('bookingFull.gallery.card3Title')}</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                {t('bookingFull.gallery.card3Desc')}
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">{t('bookingFull.gallery.card3Meta')}</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  {t('bookingFull.gallery.rating')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. FAQ SECTION */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-12">
        <div className="text-center mb-10">
          <span className="text-[11px] font-bold tracking-widest uppercase text-purple-600 bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
            {t('bookingFull.faq.badge')}
          </span>
          <h2 className="text-2xl md:text-3xl font-black font-headline text-gray-900 mt-3">
            {t('bookingFull.faq.title')}
          </h2>
          <p className="text-xs md:text-sm text-gray-500 mt-1">
            {t('bookingFull.faq.desc')}
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = activeFaq === index
            return (
              <div
                key={index}
                className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm transition-all"
              >
                <button
                  type="button"
                  onClick={() => setActiveFaq(isOpen ? null : index)}
                  className="w-full p-5 text-left flex justify-between items-center gap-4 bg-transparent border-0 cursor-pointer"
                >
                  <span className="text-sm font-bold text-slate-900 flex items-center gap-2.5">
                    <HelpCircle className="w-4 h-4 text-purple-600 shrink-0" />
                    {t(item.qKey)}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-purple-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-gray-600 leading-relaxed border-t border-gray-50 pt-3">
                    {t(item.aKey)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* MODAL THANH TOÁN SEPAY / VIETQR */}
      {currentBooking && (
        <ZaloPayPaymentModal
          open={modalOpen}
          booking={currentBooking}
          paymentUrl={paymentUrl}
          qrCodeUrl={qrCodeUrl}
          qrType={paymentMeta.qrType}
          paymentProvider={paymentMeta.paymentProvider}
          paymentAmount={paymentMeta.paymentAmount}
          originalAmount={paymentMeta.originalAmount}
          isTestAmountOverride={paymentMeta.isTestAmountOverride}
          orderCode={paymentMeta.orderCode}
          bankInfo={paymentMeta.bankInfo}
          expiresAt={expiresAt}
          onClose={() => setModalOpen(false)}
          onSuccess={() => {
            setModalOpen(false)
            navigate('/my-bookings')
          }}
        />
      )}
    </div>
  )
}

export default BookingPage
