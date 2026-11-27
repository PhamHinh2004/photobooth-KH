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
import { useAuthStore } from '@/stores/auth.store'
import { useAccountCacheStore } from '@/stores/account-cache.store'
import { bookingApi, type BankTransferInfo, type BookingResponse } from '@/api/booking.api'
import { addonsApi, type AddonItem } from '@/api/addons.api'
import type { MySubscriptionOverview } from '@/api/subscription.api'
import { useBookingSocket } from '@/hooks/useBookingSocket'
import { ZaloPayPaymentModal } from '@/components/booking/ZaloPayPaymentModal'
import { NotionTimePicker } from '@/components/booking/NotionTimePicker'
import { VietnamAddressPicker, type VietnamAddressData } from '@/components/booking/VietnamAddressPicker'

// 01. Danh sách loại sự kiện
const EVENT_TYPES = [
  {
    id: 'wedding',
    name: 'Tiệc Cưới Hôn Lễ',
    icon: Heart,
    accent: 'bg-rose-50 text-rose-600 border-rose-200',
    desc: 'Viền hoa pastel sang trọng, filter sáng da cô dâu chú rể...',
  },
  {
    id: 'birthday',
    name: 'Sinh Nhật & Thôi Nôi',
    icon: Cake,
    accent: 'bg-amber-50 text-amber-600 border-amber-200',
    desc: 'Sticker Y2K tinh nghịch, phụ kiện sinh nhật & vương miện...',
  },
  {
    id: 'corporate',
    name: 'Doanh Nghiệp / Gala YEP',
    icon: Building2,
    accent: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    desc: 'In logo công ty, khung hình chuẩn CI & xuất file nhanh...',
  },
  {
    id: 'prom',
    name: 'Prom & Tri Ân Học Đường',
    icon: GraduationCap,
    accent: 'bg-violet-50 text-violet-600 border-violet-200',
    desc: 'Gen Z vibe, hiệu ứng Boomerang, Live GIF bắt mắt...',
  },
  {
    id: 'popup',
    name: 'Brand Pop-up & Khai Trương',
    icon: PartyPopper,
    accent: 'bg-pink-50 text-pink-600 border-pink-200',
    desc: 'Thu hút khách check-in, chia sẻ QR & tương tác mạng xã hội',
  },
]

// 02. Đơn giá thuê theo giờ cố định
const HOURLY_RATE = 1200000 // 1.200.000 đ / giờ

// 03. Quyền lợi tiêu chuẩn (Bao gồm sẵn 100% cho mọi đơn đặt lịch)
const BASE_FEATURES = [
  {
    icon: Printer,
    title: 'In ảnh lấy liền không giới hạn',
    desc: 'Máy in nhiệt DNP Nhật Bản (12–15s/ảnh), chống nước, bền màu 20 năm.',
  },
  {
    icon: Headphones,
    title: '1–2 Kỹ thuật viên hỗ trợ',
    desc: 'Túc trực toàn thời gian, hỗ trợ khách tạo dáng và điều phối mượt mà.',
  },
  {
    icon: Grid,
    title: 'Kho layout Frame phong phú',
    desc: 'Chọn thoải mái giữa mẫu Strip 1x4 (4 ảnh) hoặc 2x2 trong thư viện.',
  },
  {
    icon: QrCode,
    title: 'Quét QR nhận ảnh & Live GIF',
    desc: 'Khách chụp xong quét mã trên màn hình nhận ảnh số ngay lập tức.',
  },
  {
    icon: CloudDownload,
    title: 'Bàn giao Album ảnh gốc 24h',
    desc: 'Toàn bộ file ảnh gốc chất lượng cao tải lên Google Drive gửi cho chủ tiệc.',
  },
  {
    icon: Clock,
    title: 'KTV đến sớm 90 phút setup',
    desc: 'Hoàn tất lắp đặt và cân chỉnh ánh sáng trước giờ đón khách (Miễn phí).',
  },
]

// FAQ Items
const FAQ_ITEMS = [
  {
    q: 'Buồng photobooth cần diện tích bao nhiêu và lắp đặt trước bao lâu?',
    a: 'Khu vực chụp ảnh chỉ cần không gian tối thiểu khoảng 2m x 2.5m (nếu có backdrop) và 1 ổ cắm điện 220V ổn định. Đội ngũ kỹ thuật viên KH BOOTH sẽ luôn có mặt trước giờ đón khách từ 60 đến 90 phút để lắp đặt hoàn tất, test máy in và căn chỉnh ánh sáng chuẩn xác mà không tính thêm bất kỳ phụ phí nào.',
  },
  {
    q: 'Số lượng ảnh in trong buổi tiệc có thực sự không giới hạn không?',
    a: 'Hoàn toàn không giới hạn! Nếu nhóm bạn chụp có 4 người, máy in sẽ in ngay 4 tấm để mỗi người đều có ảnh cầm về kỷ niệm. Chúng tôi sử dụng máy in nhiệt chuyên dụng Nhật Bản DNP (tốc độ in chỉ 12-15s/tấm), chất lượng ảnh sắc nét kháng nước, không phai màu trong suốt 20 năm.',
  },
  {
    q: 'Quy trình thanh toán và chính sách đổi / hoàn hủy sự kiện thế nào?',
    a: 'Quý khách thanh toán qua VietQR (SePay) / Chuyển khoản ngân hàng 24/7 để hệ thống tự động xác nhận và khóa lịch trong 1–2 giây. Trong trường hợp cần đổi ngày hoặc hủy tiệc: KH BOOTH hỗ trợ hoàn 100% tiền nếu báo trước ít nhất 7 ngày, hoàn 50% nếu báo trước 3-7 ngày. Nếu có sự cố kỹ thuật từ phía chúng tôi, cam kết hoàn tiền 100% ngay tức thì.',
  },
  {
    q: 'Bao lâu sau sự kiện thì nhận được toàn bộ file mềm ảnh gốc?',
    a: 'Khách mời có thể quét mã QR trên màn hình buồng chụp để tải ảnh và clip GIF về máy điện thoại ngay lập tức. Đối với toàn bộ album file gốc độ phân giải cao và video hậu trường, chúng tôi sẽ tổng hợp tải lên Google Drive / Cloud bảo mật và gửi link bàn giao cho chủ tiệc trong vòng 24 giờ sau khi sự kiện kết thúc.',
  },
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

  // Danh sách dịch vụ Add-ons động từ API
  const [addons, setAddons] = useState<AddonItem[]>([])
  const [loadingAddons, setLoadingAddons] = useState<boolean>(true)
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
    const fetchAddons = async () => {
      try {
        setLoadingAddons(true)
        const data = await addonsApi.getPublicAddons()
        if (mounted && Array.isArray(data)) {
          setAddons(data)
          const defaultFreeIds = data.filter((a) => a.is_free).map((a) => a.id)
          if (defaultFreeIds.length > 0) {
            setSelectedAddons((prev) => (prev.length === 0 ? defaultFreeIds : prev))
          }
        }
      } catch {
        // Fallback giữ trống hoặc không crash trang nếu mất kết nối
      } finally {
        if (mounted) setLoadingAddons(false)
      }
    }
    fetchAddons()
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

  // Kiểm tra điều kiện giảm giá 10% khi đặt trước >= 14 ngày (khớp chính xác múi giờ +07:00 với Backend)
  const isEarlyBird = useMemo(() => {
    if (!eventDate) return false
    const targetStart = new Date(`${eventDate}T${startTime}:00+07:00`)
    if (Number.isNaN(targetStart.getTime())) return false
    const diffDays = (targetStart.getTime() - nowAnchorMs) / (1000 * 3600 * 24)
    return diffDays >= 14
  }, [eventDate, startTime, nowAnchorMs])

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
      errs.province = 'Vui lòng chọn Tỉnh / Thành phố'
    }
    if (!addressData.district.trim()) {
      errs.district = 'Vui lòng chọn Quận / Huyện'
    }
    if (!addressData.detailAddress.trim()) {
      errs.detailAddress = 'Vui lòng nhập địa chỉ cụ thể (số nhà, tên đường, địa điểm)'
    }
    if (!contactName.trim()) {
      errs.contactName = 'Vui lòng nhập họ và tên người đại diện'
    } else if (contactName.trim().length < 2) {
      errs.contactName = 'Họ tên cần tối thiểu 2 ký tự'
    }
    if (!normalizedPhone) {
      errs.phone = 'Vui lòng nhập số điện thoại liên hệ'
    } else if (!/^[0-9+]{9,15}$/.test(normalizedPhone)) {
      errs.phone = 'Số điện thoại không hợp lệ (gồm 9–15 chữ số)'
    }
    if (!email.trim()) {
      errs.email = 'Vui lòng nhập địa chỉ email'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Email không đúng định dạng'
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
            ? 'Đã điền thông tin từ hồ sơ tài khoản của bạn.'
            : 'Đã điền tên & email từ tài khoản. Vui lòng nhập thêm số điện thoại.',
        )
      } else {
        message.info('Tài khoản chưa có thông tin hồ sơ, vui lòng nhập trực tiếp.')
      }
    } finally {
      setFillingFromAccount(false)
    }
  }



  // Tính toán tổng chi phí động theo logic chuẩn
  const quotation = useMemo(() => {
    // 1. Phí thuê buồng chụp theo giờ
    const hourlyPrice = durationHours * HOURLY_RATE

    // 2. Tổng phụ phí Add-ons đã chọn
    const addonsTotal = selectedAddons.reduce((sum, addId) => {
      const item = addons.find((a) => a.id === addId)
      return sum + (item && !item.is_free ? Number(item.price || 0) : 0)
    }, 0)

    // 3. Phí vận chuyển tỉnh thành & quận huyện
    const travelFee = addressData.fee

    // 4. Subtotal & Chiết khấu đặt sớm 10% + Ưu đãi VIP Thành viên Plus/Pro
    const subtotal = hourlyPrice + addonsTotal
    const discount = isEarlyBird ? Math.round(subtotal * 0.1) : 0
    const vipDiscountPct = activeSubOverview?.benefits?.booking_discount_pct || 0
    const vipDiscount = vipDiscountPct > 0 ? Math.round((subtotal * vipDiscountPct) / 100) : 0
    const total = Math.max(0, subtotal - discount - vipDiscount) + travelFee

    return {
      durationHours,
      hourlyPrice,
      addonsTotal,
      travelFee,
      discount,
      vipDiscount,
      vipDiscountPct,
      vipTier: activeSubOverview?.current_tier || 'free',
      subtotal,
      total,
    }
  }, [durationHours, selectedAddons, addons, addressData.fee, isEarlyBird, activeSubOverview])

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  // Xử lý nộp đơn đặt lịch
  const handleSubmitBooking = async () => {
    setSubmitAttempted(true)

    if (!isAuthenticated) {
      message.warning('Vui lòng đăng nhập để tiến hành đặt lịch chụp.')
      navigate('/login?redirect=/booking')
      return
    }

    if (hasSlotConflict) {
      message.error(slotConflictMsg || 'Khung giờ bạn chọn đã có khách đặt. Vui lòng chọn khung giờ khác.')
      scrollToSection('step-02')
      return
    }

    if (hasAnyFormError) {
      message.error('Vui lòng kiểm tra và điền đầy đủ thông tin địa điểm và người liên hệ.')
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
          message.success('Đã xác nhận đặt lịch Photobooth & thanh toán thành công!')
        } else {
          message.success('Đã tạo đơn thành công! Vui lòng quét mã VietQR để hoàn tất thanh toán.')
        }
      }
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Có lỗi xảy ra khi tạo đơn đặt lịch. Vui lòng thử lại!'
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
          <span>ƯU ĐÃI ĐẶT SỚM: GIẢM NGAY 10% KHI ĐẶT TRƯỚC ÍT NHẤT 14 NGÀY • MIỄN PHÍ SETUP 90 PHÚT</span>
        </div>
      </div>

      {/* 2. HERO SECTION */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-bold uppercase tracking-widest mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          DỊCH VỤ PHOTOBOOTH SỰ KIỆN CAO CẤP • CHUẨN Y2K & HÀN QUỐC
        </div>

        <h1 className="text-3xl md:text-5xl font-black font-headline text-slate-900 leading-tight">
          Đặt Lịch Photobooth Cho{' '}
          <span className="bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 bg-clip-text text-transparent">
            Sự Kiện Đáng Nhớ Của Bạn
          </span>
        </h1>

        <p className="max-w-2xl mx-auto mt-3 text-sm md:text-base text-slate-600 leading-relaxed">
          Buồng chụp ảnh thời thượng, máy in nhiệt DNP lấy liền sau 15 giây và công nghệ AI Filter độc quyền cho đám cưới, sinh nhật, prom và dạ tiệc doanh nghiệp.
        </p>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 max-w-4xl mx-auto mt-7">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-purple-600 font-headline">1,200+</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Sự kiện phục vụ</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-pink-600 font-headline">15 Giây</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">In ảnh lấy ngay</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-amber-600 font-headline">99.4%</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Đánh giá 5 sao</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs text-center">
            <div className="text-2xl font-black text-emerald-600 font-headline">100%</div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Kỹ thuật viên túc trực</div>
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
              <span>1. Sự kiện</span>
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
              <span>2. Thời gian</span>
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
              <span>3. Địa điểm</span>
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
              <span>4. Liên hệ</span>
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
                    Chọn Loại Sự Kiện
                  </h2>
                </div>
                <span className="text-xs text-purple-700 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  Bắt buộc
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                Tối ưu phong cách khung hình và bộ đạo cụ phù hợp nhất với chủ đề của bạn.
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
                      <h4 className="text-sm font-bold text-slate-900">{item.name}</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-snug line-clamp-2">{item.desc}</p>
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
                    Thời Gian Tổ Chức
                  </h2>
                </div>
                <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  Linh hoạt theo giờ
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                Chọn ngày diễn ra và khung giờ chụp mong muốn bên dưới.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                {/* Ngày diễn ra */}
                <div>
                  <label
                    htmlFor="booking-event-date"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4 text-purple-600" />
                    Ngày diễn ra sự kiện <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-event-date"
                    type="date"
                    min={minDateStr}
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors"
                  />
                  {isEarlyBird ? (
                    <div className="mt-2 text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Áp dụng giảm 10% ưu đãi đặt sớm (&ge; 14 ngày)</span>
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] text-slate-500">
                      * Đặt trước từ 14 ngày để được giảm ngay 10% gói thuê giờ
                    </div>
                  )}
                </div>

                {/* Quy mô khách */}
                <div>
                  <label
                    htmlFor="booking-guest-scale"
                    className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5"
                  >
                    <Users className="w-4 h-4 text-purple-600" />
                    Quy mô khách mời ước tính
                  </label>
                  <select
                    id="booking-guest-scale"
                    value={guestScale}
                    onChange={(e) => setGuestScale(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors"
                  >
                    <option value="50 - 150 khách (Tiệc thân mật, Sinh nhật nhỏ)">50 - 150 khách (Tiệc thân mật, Sinh nhật nhỏ)</option>
                    <option value="150 - 300 khách (Tiệc cưới phổ biến, Year End Party)">150 - 300 khách (Tiệc cưới phổ biến, Year End Party)</option>
                    <option value="300 - 500 khách (Gala lớn, Hội nghị)">300 - 500 khách (Gala lớn, Hội nghị)</option>
                    <option value="Trên 500 khách (Festival, Đại tiệc)">Trên 500 khách (Festival, Đại tiệc)</option>
                  </select>
                  <div className="mt-2 text-[11px] text-slate-500">
                    Giúp đội ngũ chuẩn bị đủ giấy in dự phòng và phân bổ kỹ thuật viên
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
                    Quyền Lợi Tiêu Chuẩn Đi Kèm
                  </h2>
                </div>
                <span className="text-xs text-emerald-700 font-bold bg-emerald-100/80 px-3 py-1 rounded-full border border-emerald-300">
                  Bao gồm sẵn 100%
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-5">
                Mọi đơn đặt lịch dù 2 tiếng hay cả ngày đều được hưởng chất lượng dịch vụ cao cấp và trọn gói thiết bị chuyên nghiệp:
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
                        <h4 className="text-xs font-bold text-slate-900 leading-tight">{item.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-1 leading-normal">{item.desc}</p>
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
                    Dịch Vụ Bổ Sung &amp; Cá Nhân Hóa
                  </h2>
                </div>
                <span className="text-xs text-slate-500 font-bold bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
                  Tuỳ chọn
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">Tăng trải nghiệm ấn tượng và độc quyền cho sự kiện của bạn.</p>

              <div className="space-y-3">
                {loadingAddons ? (
                  <div className="py-8 flex justify-center">
                    <Spin />
                  </div>
                ) : addons.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    Hiện chưa có dịch vụ bổ sung nào khả dụng.
                  </div>
                ) : (
                  addons.map((addon) => {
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
                              Miễn Phí
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-purple-700 font-mono">
                              +{Number(addon.price).toLocaleString('vi-VN')}đ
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
                    Địa Điểm Tổ Chức
                  </h2>
                </div>
                <span className="text-xs text-purple-700 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  Bắt buộc
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                Chọn Tỉnh/Thành phố, Quận/Huyện và nhập địa chỉ cụ thể nơi diễn ra sự kiện để tính phí vận chuyển chính xác.
              </p>

              <VietnamAddressPicker
                value={{
                  province: addressData.province,
                  district: addressData.district,
                  ward: addressData.ward,
                  detailAddress: addressData.detailAddress,
                }}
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
                    Thông Tin Người Đặt Lịch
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
                      <span>{fillingFromAccount ? 'Đang lấy...' : 'Điền từ tài khoản'}</span>
                    </button>
                  )}
                  <span className="text-xs text-slate-500 font-bold bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
                    Bắt buộc
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-500 mb-5">
                Vui lòng nhập trực tiếp thông tin liên hệ của bạn để đội ngũ gửi xác nhận lịch và hỗ trợ duyệt demo frame.
              </p>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="booking-contact-name"
                      className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                    >
                      <User className="w-3.5 h-3.5 text-purple-600" />
                      Họ và tên người đại diện <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="booking-contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      onBlur={() => markFieldTouched('contactName')}
                      aria-invalid={Boolean(visibleFieldErrors.contactName)}
                      placeholder="Nhập họ và tên của bạn"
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
                      Số điện thoại (Zalo nhận demo) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onBlur={() => markFieldTouched('phone')}
                      aria-invalid={Boolean(visibleFieldErrors.phone)}
                      placeholder="Nhập số điện thoại liên hệ"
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
                    Địa chỉ Email (Nhận xác nhận &amp; hợp đồng) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => markFieldTouched('email')}
                    aria-invalid={Boolean(visibleFieldErrors.email)}
                    placeholder="Nhập địa chỉ email của bạn"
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
                    Ghi chú yêu cầu đặc biệt (Tuỳ chọn)
                  </label>
                  <textarea
                    id="booking-note"
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú thêm về tone màu tiệc, yêu cầu khung hình hoặc hướng dẫn lối vào lắp đặt thiết bị..."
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
                    TÓM TẮT ĐƠN ĐẶT LỊCH
                  </span>
                  <h3 className="text-lg font-black font-headline text-slate-900 mt-0.5">
                    Báo Giá Trực Tiếp
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-200">
                  Theo giờ
                </span>
              </div>

              {/* Info */}
              <div className="py-4 border-b border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">Loại sự kiện:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {EVENT_TYPES.find((e) => e.id === selectedEventType)?.name}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">Thời lượng:</span>
                  <span className="font-black text-purple-700 font-mono text-right">
                    {durationHours} Tiếng ({startTime} – {endTime})
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">Ngày diễn ra:</span>
                  <span className="font-semibold text-slate-900 font-mono text-right">{eventDate}</span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span className="text-slate-400 shrink-0">Địa điểm:</span>
                  <span
                    className={`font-medium text-right max-w-[190px] truncate ${
                      addressData.province ? 'text-slate-900' : 'text-amber-600 italic'
                    }`}
                    title={addressData.fullAddress || 'Chưa chọn địa điểm'}
                  >
                    {addressData.province
                      ? `${addressData.district ? `${addressData.district}, ` : ''}${addressData.province}`
                      : 'Chưa chọn địa điểm'}
                  </span>
                </div>
              </div>

              {/* Chi tiết giá */}
              <div className="py-4 border-b border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Phí thuê ({durationHours} tiếng × 1.2M):</span>
                  <span className="font-mono font-bold text-slate-900">
                    {quotation.hourlyPrice.toLocaleString('vi-VN')}đ
                  </span>
                </div>

                {selectedAddons.map((addId) => {
                  const item = addons.find((a) => a.id === addId)
                  if (!item) return null
                  const isFreeAddon = item.is_free || Number(item.price) === 0
                  return (
                    <div key={addId} className="flex justify-between text-slate-600 gap-2">
                      <span className="truncate">• {item.name}:</span>
                      <span className="font-mono text-purple-700 font-semibold shrink-0">
                        {isFreeAddon ? '0đ (Tặng)' : `+${Number(item.price).toLocaleString('vi-VN')}đ`}
                      </span>
                    </div>
                  )
                })}

                <div className="flex justify-between text-slate-600">
                  <span>• Vận chuyển &amp; KTV:</span>
                  <span className="font-mono text-purple-700 font-semibold">
                    {!addressData.province
                      ? 'Chưa chọn'
                      : quotation.travelFee === 0
                        ? '0đ (Miễn phí)'
                        : `+${quotation.travelFee.toLocaleString('vi-VN')}đ`}
                  </span>
                </div>

                {quotation.discount > 0 && (
                  <div className="flex justify-between text-pink-700 font-bold bg-pink-50 p-2.5 rounded-xl">
                    <span className="flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5" />
                      Ưu đãi đặt sớm (10%):
                    </span>
                    <span className="font-mono">-{quotation.discount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}

                {quotation.vipDiscount > 0 && (
                  <div className="flex justify-between text-amber-800 font-bold bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
                    <span className="flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      Đặc quyền VIP {quotation.vipTier.toUpperCase()} (-{quotation.vipDiscountPct}%):
                    </span>
                    <span className="font-mono">-{quotation.vipDiscount.toLocaleString('vi-VN')}đ</span>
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
                    <span>Vui lòng hoàn thiện các mục bắt buộc:</span>
                  </div>
                  {!isAddressComplete && (
                    <button
                      type="button"
                      onClick={() => scrollToSection('step-05', 'booking-detail-address')}
                      className="block text-left text-[11px] text-rose-700 underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      • Bổ sung Địa điểm tổ chức (Bước 05)
                    </button>
                  )}
                  {!isContactComplete && (
                    <button
                      type="button"
                      onClick={() => scrollToSection('step-06', 'booking-contact-name')}
                      className="block text-left text-[11px] text-rose-700 underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      • Nhập Thông tin người đặt lịch (Bước 06)
                    </button>
                  )}
                </div>
              )}

              {/* Tổng cộng */}
              <div className="pt-5 pb-5">
                <div className="flex items-baseline justify-between mb-1">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    TỔNG THANH TOÁN
                  </div>
                  <div className="text-2xl md:text-3xl font-black font-headline text-purple-700 font-mono">
                    {quotation.total.toLocaleString('vi-VN')}đ
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 text-right">
                  Đã gồm VAT &amp; Kỹ thuật viên hỗ trợ trọn gói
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
                    <span>Đang khởi tạo đơn giữ chỗ...</span>
                  </>
                ) : hasSlotConflict ? (
                  <>
                    <AlertCircle className="w-4 h-4" />
                    <span>Khung Giờ Đang Bận — Chọn Lại</span>
                  </>
                ) : (
                  <>
                    <span>Xác Nhận Đặt Lịch (Giữ Chỗ 15 Phút)</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Cam kết & hotline */}
              <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                <div className="text-xs text-slate-500">Cần tư vấn hợp đồng &amp; báo giá nhanh?</div>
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
                  <span>Miễn phí vận chuyển nội thành TP.HCM</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Xác nhận tức thì qua VietQR (SePay • ACB)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CloudDownload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Bàn giao toàn bộ album file gốc Cloud trong 24h</span>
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
            REAL EVENTS PORTFOLIO
          </span>
          <h2 className="text-2xl md:text-4xl font-black font-headline text-gray-900 mt-3">
            Khoảnh Khắc Đẹp Tại Các Sự Kiện Thực Tế
          </h2>
          <p className="text-xs md:text-sm text-gray-500 mt-2">
            Chiêm ngưỡng không khí ngập tràn tiếng cười và các mẫu frame in độc quyền mà KH BOOTH đã cùng đồng hành.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80"
                alt="Đám cưới Hoàng & Thảo"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                Đám Cưới Hoàng & Thảo
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                480+ lượt in
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-purple-600 uppercase">GEM Center, Q.1</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">Lễ Cưới Cổ Tích Với Frame Hoa Pastel</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                Khách mời hào hứng check-in liên tục suốt 4 tiếng đón khách và tiệc mừng, lưu lại những lời chúc ý nghĩa.
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">4 tiếng chụp</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  Đánh giá 5.0 ★
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80"
                alt="Sinh nhật Bảo Trân"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                Sinh Nhật 20 Tuổi Bảo Trân
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                320+ lượt in
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-pink-600 uppercase">The Coffee Club, Tây Hồ</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">Bữa Tiệc Sinh Nhật CyberPop 2000s</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                Sử dụng backdrop kim tuyến hologram bạc và AI filter Y2K độc quyền, dàn bạn bè chụp ảnh không ngừng nghỉ.
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">3 tiếng + Backdrop</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  Đánh giá 5.0 ★
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl overflow-hidden border border-gray-100 shadow-sm group hover:shadow-xl transition-all">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <img
                src="https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80"
                alt="Tech Corp Gala"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-gray-800 shadow-sm">
                Gala Year End Party Tech Corp
              </div>
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-white">
                850+ lượt in
              </div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold text-emerald-600 uppercase">JW Marriott Hanoi</div>
              <h4 className="text-base font-bold text-gray-900 mt-1">Gala Dạ Tiệc Doanh Nghiệp 500 Khách</h4>
              <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                Đồng bộ chiếu trực tiếp Live Slideshow lên màn hình LED hội trường lớn và in logo nhận diện thương hiệu công ty.
              </p>
              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-100 text-xs">
                <span className="font-bold text-gray-700">5 tiếng + Kiosk 4K</span>
                <span className="text-amber-500 font-bold flex items-center gap-0.5">
                  Đánh giá 5.0 ★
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
            CÂU HỎI THƯỜNG GẶP
          </span>
          <h2 className="text-2xl md:text-3xl font-black font-headline text-gray-900 mt-3">
            Thắc Mắc Khi Thuê Photobooth Sự Kiện
          </h2>
          <p className="text-xs md:text-sm text-gray-500 mt-1">
            Mọi điều bạn cần biết về thời gian lắp đặt, thanh toán và vận hành buồng ảnh.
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
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-purple-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-gray-600 leading-relaxed border-t border-gray-50 pt-3">
                    {item.a}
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
