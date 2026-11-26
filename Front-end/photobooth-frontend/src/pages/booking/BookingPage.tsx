import React, { useState, useMemo, useEffect } from 'react'
import { message, Spin } from 'antd'
import { useNavigate } from 'react-router-dom'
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
    icon: '💍',
    desc: 'Viền hoa pastel sang trọng, filter sáng da cô dâu chú rể...',
  },
  {
    id: 'birthday',
    name: 'Sinh Nhật & Thôi Nôi',
    icon: '🎂',
    desc: 'Sticker Y2K tinh nghịch, bóng đá & vương miện vui nhộn...',
  },
  {
    id: 'corporate',
    name: 'Doanh Nghiệp / Gala YEP',
    icon: '🏢',
    desc: 'In logo công ty, khung hình chuẩn CI & xuất file...',
  },
  {
    id: 'prom',
    name: 'Prom & Tri Ân Học Đường',
    icon: '🎓',
    desc: 'Gen Z vibe, hiệu ứng Boomerang, Live GIF...',
  },
  {
    id: 'popup',
    name: 'Brand Pop-up & Khai Trương',
    icon: '🎉',
    desc: 'Thu hút khách check-in, tương tác mạng xã hội kèm mini game trúng thưởng',
  },
]

// 02. Đơn giá thuê theo giờ cố định
const HOURLY_RATE = 1200000 // 1.200.000 đ / giờ

// 03. Quyền lợi tiêu chuẩn (Bao gồm sẵn 100% cho mọi đơn đặt lịch)
const BASE_FEATURES = [
  {
    icon: 'print',
    title: 'In ảnh lấy liền không giới hạn',
    desc: 'Máy in nhiệt DNP Nhật Bản (12-15s/ảnh), chống nước, bền màu 20 năm.',
  },
  {
    icon: 'support_agent',
    title: '1-2 Kỹ thuật viên hỗ trợ',
    desc: 'Túc trực toàn thời gian, hỗ trợ khách tạo dáng và điều phối mượt mà.',
  },
  {
    icon: 'grid_view',
    title: 'Kho layout Frame phong phú',
    desc: 'Chọn thoải mái giữa mẫu Strip 1x4 (4 ảnh) hoặc 2x2 trong thư viện.',
  },
  {
    icon: 'qr_code_scanner',
    title: 'Quét QR nhận ảnh & Live GIF',
    desc: 'Khách chụp xong quét mã trên màn hình nhận ảnh số ngay lập tức.',
  },
  {
    icon: 'cloud_download',
    title: 'Bàn giao Album ảnh gốc 24h',
    desc: 'Toàn bộ file ảnh gốc chất lượng cao tải lên Google Drive gửi cho chủ tiệc.',
  },
  {
    icon: 'schedule',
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
    a: 'Quý khách thanh toán qua ZaloPay / VietQR để hệ thống tự động khóa và giữ lịch ngay lập tức. Trong trường hợp cần đổi ngày hoặc hủy tiệc: KH BOOTH hỗ trợ hoàn 100% tiền nếu báo trước ít nhất 7 ngày, hoàn 50% nếu báo trước 3-7 ngày. Nếu có sự cố kỹ thuật từ phía chúng tôi, cam kết hoàn tiền 100% ngay tức thì.',
  },
  {
    q: 'Bao lâu sau sự kiện thì nhận được toàn bộ file mềm ảnh gốc?',
    a: 'Khách mời có thể quét mã QR trên màn hình buồng chụp để tải ảnh và clip GIF về máy điện thoại ngay lập tức. Đối với toàn bộ album file gốc độ phân giải cao và video hậu trường, chúng tôi sẽ tổng hợp tải lên Google Drive / Cloud bảo mật và gửi link bàn giao cho chủ tiệc trong vòng 24 giờ sau khi sự kiện kết thúc.',
  },
]

export const BookingPage: React.FC = () => {
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuthStore()

  // Default date = 16 days ahead to get 10% early bird discount
  const defaultEventDate = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 16)
    return d.toISOString().split('T')[0]
  }, [])

  // State các bước form
  const [selectedEventType, setSelectedEventType] = useState<string>('wedding')
  const [eventDate, setEventDate] = useState<string>(defaultEventDate)
  const [guestScale, setGuestScale] = useState<string>('150 - 300 khách (Tiệc cưới phổ biến, Year End Party)')
  const [startTime, setStartTime] = useState<string>('18:00')
  const [endTime, setEndTime] = useState<string>('22:00')

  // State Địa chỉ hành chính (API Tỉnh thành / Quận huyện / Phường xã)
  const [addressData, setAddressData] = useState<VietnamAddressData>({
    province: 'Thành phố Hồ Chí Minh',
    district: 'Quận 1',
    ward: 'Phường Đa Kao',
    detailAddress: 'Sảnh Grand Ballroom, GEM Center - 8 Nguyễn Bỉnh Khiêm',
    fullAddress: 'Sảnh Grand Ballroom, GEM Center - 8 Nguyễn Bỉnh Khiêm, Phường Đa Kao, Quận 1, Thành phố Hồ Chí Minh',
    fee: 0,
    feeLabel: 'Miễn phí ship & lắp đặt nội thành',
  })

  // State Addons (chứa UUID thật từ bảng addon)
  const [selectedAddons, setSelectedAddons] = useState<string[]>([])

  // State thông tin liên hệ
  const [contactName, setContactName] = useState<string>(user?.name || 'Nguyễn Minh Hoàng')
  const [phone, setPhone] = useState<string>('0988123456')
  const [email, setEmail] = useState<string>(user?.email || 'hoangwedding.2026@gmail.com')
  const [note, setNote] = useState<string>('Tone màu chủ đạo đám cưới là Trắng kem và Hồng pastel, sảnh tiệc tầng 3 GEM Center cần xe đẩy thiết bị qua thang máy số 2.')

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

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setMySubOverview(null)
      return
    }
    void ensureSubscription(String(user.id))
      .then((res) => setMySubOverview(res))
      .catch(() => setMySubOverview(null))
  }, [isAuthenticated, user?.id, ensureSubscription])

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

  // Kiểm tra điều kiện giảm giá 10% khi đặt trước >= 14 ngày
  const isEarlyBird = useMemo(() => {
    if (!eventDate) return false
    const now = new Date()
    const target = new Date(eventDate)
    const diffDays = (target.getTime() - now.getTime()) / (1000 * 3600 * 24)
    return diffDays >= 14
  }, [eventDate])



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
    const vipDiscountPct = mySubOverview?.benefits?.booking_discount_pct || 0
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
      vipTier: mySubOverview?.current_tier || 'free',
      subtotal,
      total,
    }
  }, [durationHours, selectedAddons, addons, addressData.fee, isEarlyBird, mySubOverview])

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  // Xử lý nộp đơn đặt lịch
  const handleSubmitBooking = async () => {
    if (!isAuthenticated) {
      message.warning('Vui lòng đăng nhập để tiến hành đặt lịch chụp.')
      navigate('/login?redirect=/booking')
      return
    }

    if (hasSlotConflict) {
      message.error(slotConflictMsg || 'Khung giờ bạn chọn đã có khách đặt. Vui lòng chọn khung giờ khác.')
      return
    }

    if (!contactName.trim() || !phone.trim() || !email.trim() || !addressData.fullAddress.trim()) {
      message.error('Vui lòng điền đầy đủ Họ tên, Số điện thoại, Email và Địa chỉ tổ chức sự kiện.')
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
        contact_name: contactName,
        phone,
        email,
        note,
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
      <div className="bg-gradient-to-r from-purple-100 via-pink-100 to-rose-100 border-b border-pink-200/50 py-2.5 px-4 text-center">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-xs md:text-sm font-bold text-purple-900 tracking-wide">
          <span className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-ping inline-block"></span>
          <span>ƯU ĐÃI MÙA CƯỚI & SỰ KIỆN: GIẢM NGAY 10% KHI ĐẶT TRƯỚC ÍT NHẤT 14 NGÀY - TẶNG GÓI THIẾT KẾ FRAME CHUẨN MÀU THƯƠNG HIỆU</span>
        </div>
      </div>

      {/* 2. HERO SECTION */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-10 pb-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-bold uppercase tracking-widest mb-4">
          <span className="material-symbols-outlined text-sm">stars</span>
          DỊCH VỤ PHOTOBOOTH SỰ KIỆN CAO CẤP • CHUẨN Y2K & HÀN QUỐC
        </div>

        <h1 className="text-3xl md:text-5xl lg:text-6xl font-black font-headline text-gray-900 leading-tight">
          Đặt Lịch Photobooth Cho <br className="hidden md:inline" />
          <span className="bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 bg-clip-text text-transparent">
            Sự Kiện Đáng Nhớ Của Bạn
          </span>
        </h1>

        <p className="max-w-3xl mx-auto mt-4 text-sm md:text-base text-gray-600 leading-relaxed">
          Mang buồng chụp ảnh thời thượng, máy in nhiệt DNP lấy liền chỉ sau 15 giây và công nghệ AI Filter độc quyền đến đám cưới, sinh nhật, prom trường học và dạ tiệc doanh nghiệp đẳng cấp.
        </p>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto mt-8">
          <div className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] text-center">
            <div className="text-2xl md:text-3xl font-black text-purple-600 font-headline">1,200+</div>
            <div className="text-xs text-gray-500 font-medium mt-1">Sự kiện phục vụ</div>
          </div>
          <div className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] text-center">
            <div className="text-2xl md:text-3xl font-black text-pink-600 font-headline">15 Giây</div>
            <div className="text-xs text-gray-500 font-medium mt-1">In ảnh lấy ngay</div>
          </div>
          <div className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] text-center">
            <div className="text-2xl md:text-3xl font-black text-amber-500 font-headline">99.4%</div>
            <div className="text-xs text-gray-500 font-medium mt-1">Đánh giá 5 sao</div>
          </div>
          <div className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] text-center">
            <div className="text-2xl md:text-3xl font-black text-emerald-600 font-headline">100%</div>
            <div className="text-xs text-gray-500 font-medium mt-1">Kỹ thuật viên túc trực</div>
          </div>
        </div>
      </div>

      {/* 3. MAIN FORM GRID + LIVE QUOTATION SIDEBAR */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* CỘT TRÁI: CÁC BƯỚC FORM (8 CỘT) */}
          <div className="lg:col-span-8 space-y-8">
            
            {/* BƯỚC 01: CHỌN LOẠI SỰ KIỆN */}
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    01
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Chọn Loại Sự Kiện
                  </h2>
                </div>
                <span className="text-xs text-purple-600 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  Bắt buộc
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-6">Tối ưu phong cách khung hình và bộ đạo cụ phù hợp nhất với chủ đề của bạn.</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {EVENT_TYPES.map((item) => {
                  const isSelected = selectedEventType === item.id
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedEventType(item.id)}
                      className={`relative p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/40 shadow-[0_4px_16px_rgba(168,85,247,0.15)]'
                          : 'border-gray-100 bg-white hover:border-purple-200 hover:bg-gray-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-2xl mb-2 inline-block">{item.icon}</span>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? 'border-purple-600 bg-purple-600 text-white'
                              : 'border-gray-300 bg-white'
                          }`}
                        >
                          {isSelected && <span className="material-symbols-outlined text-[13px]">check</span>}
                        </div>
                      </div>
                      <h4 className="text-sm font-bold text-gray-900 mt-1">{item.name}</h4>
                      <p className="text-xs text-gray-500 mt-1 leading-snug line-clamp-2">{item.desc}</p>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* BƯỚC 02: THỜI GIAN & NOTION CALENDAR TIME-SLOT */}
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    02
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Thời Gian Tổ Chức (Theo Giờ)
                  </h2>
                </div>
                <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  Linh hoạt theo giờ
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-6">Chọn ngày và kéo chọn khung giờ chụp mong muốn trên thanh thời gian Notion Calendar.</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                {/* Ngày diễn ra */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base text-purple-600">calendar_today</span>
                    Ngày diễn ra sự kiện *
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                  />
                  {isEarlyBird ? (
                    <div className="mt-2 text-xs font-bold text-emerald-600 flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">verified</span>
                      Bạn được giảm ngay 10% do đặt sớm trước &gt;14 ngày!
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] text-gray-400">
                      * Đặt trước từ 14 ngày để được giảm thêm 10% tổng đơn
                    </div>
                  )}
                </div>

                {/* Quy mô khách */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base text-purple-600">groups</span>
                    Quy mô khách mời ước tính
                  </label>
                  <select
                    value={guestScale}
                    onChange={(e) => setGuestScale(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                  >
                    <option value="50 - 150 khách (Tiệc thân mật, Sinh nhật nhỏ)">50 - 150 khách (Tiệc thân mật, Sinh nhật nhỏ)</option>
                    <option value="150 - 300 khách (Tiệc cưới phổ biến, Year End Party)">150 - 300 khách (Tiệc cưới phổ biến, Year End Party)</option>
                    <option value="300 - 500 khách (Gala lớn, Hội nghị)">300 - 500 khách (Gala lớn, Hội nghị)</option>
                    <option value="Trên 500 khách (Festival, Đại tiệc)">Trên 500 khách (Festival, Đại tiệc)</option>
                  </select>
                  <div className="mt-2 text-[11px] text-gray-400">
                    Giúp chúng tôi chuẩn bị đủ giấy in dự phòng và phân bổ kỹ thuật viên
                  </div>
                </div>
              </div>

              {/* Component Notion Calendar Timeline */}
              <div className="mt-4">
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
              </div>
            </div>

            {/* BƯỚC 03: QUYỀN LỢI TIÊU CHUẨN (BAO GỒM SẴN) */}
            <div className="bg-gradient-to-br from-purple-50/60 via-pink-50/30 to-white rounded-3xl p-6 md:p-8 border border-purple-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-emerald-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    03
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Quyền Lợi Tiêu Chuẩn Đi Kèm
                  </h2>
                </div>
                <span className="text-xs text-emerald-700 font-bold bg-emerald-100/80 px-3 py-1 rounded-full border border-emerald-300">
                  Bao gồm sẵn 100%
                </span>
              </div>
              <p className="text-xs text-gray-600 mb-6">
                Mọi đơn đặt lịch dù 2 tiếng hay cả ngày đều được hưởng chất lượng dịch vụ cao cấp và trọn gói thiết bị chuyên nghiệp:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {BASE_FEATURES.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white/90 backdrop-blur-sm p-4 rounded-2xl border border-gray-100 shadow-sm flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-base">{item.icon}</span>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 leading-tight">{item.title}</h4>
                      <p className="text-[11px] text-gray-500 mt-1 leading-normal">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* BƯỚC 04: DỊCH VỤ BỔ SUNG & CÁ NHÂN HÓA (ADD-ONS) */}
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    04
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Dịch Vụ Bổ Sung & Cá Nhân Hóa (Add-ons)
                  </h2>
                </div>
                <span className="text-xs text-gray-400 font-bold bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
                  Tùy chọn
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-6">Tăng trải nghiệm ấn tượng và độc quyền cho sự kiện của bạn.</p>

              <div className="space-y-3.5">
                {loadingAddons ? (
                  <div className="py-8 flex justify-center">
                    <Spin />
                  </div>
                ) : addons.length === 0 ? (
                  <div className="text-center py-6 text-xs text-gray-400">
                    Hiện chưa có dịch vụ bổ sung nào khả dụng.
                  </div>
                ) : (
                  addons.map((addon) => {
                    const isChecked = selectedAddons.includes(addon.id)
                    const isFreeAddon = addon.is_free || Number(addon.price) === 0
                    return (
                      <div
                        key={addon.id}
                        onClick={() => toggleAddon(addon.id)}
                        className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-start justify-between gap-4 ${
                          isChecked
                            ? 'border-purple-600 bg-purple-50/30'
                            : 'border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50/50'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`w-5 h-5 rounded-md border mt-0.5 flex items-center justify-center shrink-0 ${
                              isChecked
                                ? 'border-purple-600 bg-purple-600 text-white'
                                : 'border-gray-300 bg-white'
                            }`}
                          >
                            {isChecked && <span className="material-symbols-outlined text-[13px]">check</span>}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-bold text-gray-900">{addon.name}</h4>
                              {addon.tag && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                                  {addon.tag}
                                </span>
                              )}
                            </div>
                            {addon.description && (
                              <p className="text-xs text-gray-500 mt-1 leading-relaxed">{addon.description}</p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {isFreeAddon ? (
                            <span className="text-xs font-bold text-pink-600 bg-pink-50 px-2 py-1 rounded-lg">
                              Miễn Phí
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-purple-700 font-mono">
                              +{Number(addon.price).toLocaleString('vi-VN')}đ
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            {/* BƯỚC 05: ĐỊA ĐIỂM TỔ CHỨC (API 63 TỈNH THÀNH / QUẬN HUYỆN / PHƯỜNG XÃ) */}
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    05
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Địa Điểm Tổ Chức (Chi Tiết Toàn Quốc)
                  </h2>
                </div>
                <span className="text-xs text-purple-600 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  API Tỉnh / Huyện / Xã
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-6">
                Dữ liệu hành chính được đồng bộ trực tiếp từ Open API. Vui lòng chọn Tỉnh/Thành phố, Quận/Huyện để hệ thống tính phí vận chuyển và phân bổ kỹ thuật viên.
              </p>

              <VietnamAddressPicker
                value={{
                  province: addressData.province,
                  district: addressData.district,
                  ward: addressData.ward,
                  detailAddress: addressData.detailAddress,
                }}
                onChange={(data) => setAddressData(data)}
              />
            </div>

            {/* BƯỚC 06: THÔNG TIN NGƯỜI ĐẶT LỊCH */}
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-purple-600 text-white font-black text-sm flex items-center justify-center font-headline shadow-sm">
                    06
                  </span>
                  <h2 className="text-lg md:text-xl font-black font-headline text-gray-900">
                    Thông Tin Người Đặt Lịch
                  </h2>
                </div>
                <span className="text-xs text-gray-400 font-bold bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
                  Bảo mật thông tin
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-6">Để nhân viên gửi xác nhận dịch vụ, hỗ trợ hợp đồng và kết nối Zalo duyệt demo thiết kế frame.</p>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                      Họ và tên người đại diện *
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Nguyễn Minh Hoàng"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                      Số điện thoại (Zalo nhận demo) *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0988 123 456"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                    Địa chỉ Email (Nhận hợp đồng & báo giá PDF) *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="hoangwedding.2026@gmail.com"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                    Ghi chú yêu cầu đặc biệt
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Tone màu chủ đạo đám cưới là Trắng kem và Hồng pastel, sảnh tiệc tầng 3 GEM Center..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
                  />
                </div>
              </div>
            </div>

          </div>

          {/* CỘT PHẢI: LIVE QUOTATION SIDEBAR (4 CỘT) */}
          <div className="lg:col-span-4 sticky top-24">
            <div className="bg-white rounded-3xl p-6 md:p-7 border border-gray-100 shadow-[0_10px_35px_rgba(0,0,0,0.06)] relative overflow-hidden">
              
              {/* Header card */}
              <div className="flex items-center justify-between pb-5 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                  </div>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-gray-400 font-bold ml-1">
                    LIVE QUOTATION
                  </span>
                </div>
                <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                  Auto Calc
                </span>
              </div>

              {/* Title & Info */}
              <div className="py-4 border-b border-gray-100 space-y-3">
                <h3 className="text-lg font-black font-headline text-gray-900">
                  Tóm Tắt Báo Giá Lịch Hẹn
                </h3>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span className="text-gray-400">Loại sự kiện:</span>
                    <span className="font-bold text-gray-900">
                      {EVENT_TYPES.find((e) => e.id === selectedEventType)?.name}
                    </span>
                  </div>

                  <div className="flex justify-between text-gray-600">
                    <span className="text-gray-400">Thời lượng:</span>
                    <span className="font-black text-purple-700">
                      {durationHours} Tiếng ({startTime} - {endTime})
                    </span>
                  </div>

                  <div className="flex justify-between text-gray-600">
                    <span className="text-gray-400">Ngày diễn ra:</span>
                    <span className="font-medium text-gray-900">{eventDate}</span>
                  </div>

                  <div className="flex justify-between text-gray-600">
                    <span className="text-gray-400">Địa điểm:</span>
                    <span className="font-medium text-gray-900 text-right max-w-[170px] truncate" title={addressData.fullAddress}>
                      {addressData.district ? `${addressData.district}, ` : ''}{addressData.province}
                    </span>
                  </div>
                </div>
              </div>

              {/* Chi tiết giá */}
              <div className="py-4 border-b border-gray-100 space-y-2.5 text-xs">
                <div className="flex justify-between text-gray-700">
                  <span>Phí thuê ({durationHours} tiếng x 1.2M):</span>
                  <span className="font-mono font-bold text-gray-900">
                    {quotation.hourlyPrice.toLocaleString('vi-VN')}đ
                  </span>
                </div>

                {selectedAddons.map((addId) => {
                  const item = addons.find((a) => a.id === addId)
                  if (!item) return null
                  const isFreeAddon = item.is_free || Number(item.price) === 0
                  return (
                    <div key={addId} className="flex justify-between text-gray-600">
                      <span className="truncate max-w-[200px]">• {item.name}:</span>
                      <span className="font-mono text-purple-700 font-medium shrink-0">
                        {isFreeAddon ? '0đ (Tặng)' : `+${Number(item.price).toLocaleString('vi-VN')}đ`}
                      </span>
                    </div>
                  )
                })}

                <div className="flex justify-between text-gray-600">
                  <span>• Vận chuyển & KTV:</span>
                  <span className="font-mono text-purple-700 font-medium">
                    {quotation.travelFee === 0 ? '0đ (Miễn phí)' : `+${quotation.travelFee.toLocaleString('vi-VN')}đ`}
                  </span>
                </div>

                {quotation.discount > 0 && (
                  <div className="flex justify-between text-pink-600 font-bold bg-pink-50 p-2 rounded-xl">
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">redeem</span>
                      Ưu đãi đặt sớm (10%):
                    </span>
                    <span className="font-mono">-{quotation.discount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}

                {quotation.vipDiscount > 0 && (
                  <div className="flex justify-between text-amber-700 font-bold bg-amber-50 border border-amber-200 p-2 rounded-xl">
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">workspace_premium</span>
                      Đặc quyền VIP {quotation.vipTier.toUpperCase()} (-{quotation.vipDiscountPct}%):
                    </span>
                    <span className="font-mono">-{quotation.vipDiscount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
              </div>

              {/* Tổng cộng */}
              <div className="pt-5 pb-6">
                <div className="flex items-baseline justify-between mb-1">
                  <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    TỔNG CHI PHÍ DỰ KIẾN
                  </div>
                  <div className="text-2xl md:text-3xl font-black font-headline text-purple-700 font-mono">
                    {quotation.total.toLocaleString('vi-VN')}đ
                  </div>
                </div>
                <p className="text-[11px] text-gray-400 text-right">
                  Đã gồm VAT & Kỹ thuật viên hỗ trợ
                </p>
              </div>

              {/* Nút hành động */}
              <button
                type="button"
                onClick={handleSubmitBooking}
                disabled={submitting || hasSlotConflict}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 text-white font-bold text-sm tracking-wide shadow-[0_8px_25px_rgba(219,39,119,0.35)] hover:shadow-[0_12px_30px_rgba(219,39,119,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-0 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Spin size="small" />
                    <span>Đang khởi tạo đơn giữ chỗ...</span>
                  </>
                ) : hasSlotConflict ? (
                  <>
                    <span className="material-symbols-outlined text-lg">event_busy</span>
                    <span>Khung Giờ Đang Bận — Vui Lòng Chọn Lại</span>
                  </>
                ) : (
                  <>
                    <span>Xác Nhận Đặt Lịch Trong 15 Phút</span>
                    <span className="material-symbols-outlined text-lg">arrow_forward</span>
                  </>
                )}
              </button>

              {/* Cam kết & hotline */}
              <div className="mt-5 pt-4 border-t border-gray-100 text-center">
                <div className="text-xs text-gray-500">Cần tư vấn hợp đồng & báo giá nhanh?</div>
                <a
                  href="tel:19008829"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-purple-700 mt-1 hover:underline"
                >
                  <span className="material-symbols-outlined text-base">call</span>
                  1900 8829 (Zalo / Hotline 24/7)
                </a>
              </div>

              {/* Policy highlights */}
              <div className="mt-5 space-y-2 text-[11px] text-gray-500 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="material-symbols-outlined text-emerald-600 text-sm">local_shipping</span>
                  <span>Miễn phí vận chuyển nội thành TP.HCM</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="material-symbols-outlined text-emerald-600 text-sm">verified_user</span>
                  <span>Hoàn tiền 100% nếu máy in bị trục trặc kỹ thuật</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="material-symbols-outlined text-emerald-600 text-sm">cloud_done</span>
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
                  <span className="text-sm font-bold text-gray-900 flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-purple-600 text-lg">help</span>
                    {item.q}
                  </span>
                  <span
                    className={`material-symbols-outlined text-gray-400 transition-transform ${
                      isOpen ? 'rotate-180 text-purple-600' : ''
                    }`}
                  >
                    expand_more
                  </span>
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
