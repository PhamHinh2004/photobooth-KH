export type SupportedLang = 'vi' | 'en'

export function isEnglishLang(lang?: string | null): boolean {
  return Boolean(lang && lang.toLowerCase().startsWith('en'))
}

export function formatCurrency(amount: number | string | null | undefined, isEn: boolean): string {
  const num = Number(amount ?? 0)
  const safeNum = Number.isFinite(num) ? num : 0
  const formatted = new Intl.NumberFormat(isEn ? 'en-US' : 'vi-VN').format(safeNum)
  return isEn ? `${formatted} VND` : `${formatted}đ`
}

interface PlanTranslation {
  name: string
  description: string
  features: string[]
}

const PLAN_EN_BY_CODE: Record<string, PlanTranslation> = {
  PLUS_7D: {
    name: 'KH Plus • 7-Day Pass',
    description:
      'Unlock the entire exclusive Plus frame collection for hangouts, anniversaries, and graduations over 7 days.',
    features: [
      'Unlock all Plus-tier frame templates',
      'Room host unlocks Plus frames for the entire LiveKit group booth',
      'Download full-HD original photos & instant QR sharing',
    ],
  },
  PLUS_30D: {
    name: 'KH Plus • Monthly Plan',
    description:
      'Enjoy the full Plus frame library updated weekly with fresh designs for 30 days.',
    features: [
      'Unlock all Plus-tier frame templates for 30 days',
      'Room host unlocks Plus frames for the entire LiveKit group booth',
      'Get +1 bonus custom frame free when booking an event booth',
    ],
  },
  PRO_30D: {
    name: 'KH Pro • VIP Monthly Plan',
    description:
      'Ultimate privileges: unlock 100% of Pro & Plus frames plus exclusive VIP perks for event photobooth bookings.',
    features: [
      'Unlock 100% of limited-edition Pro & Plus frame collections',
      'Room host unlocks all VIP frames for LiveKit group rooms',
      'Instant 5% VIP discount + 2 extra frames for event photobooth bookings',
      'Automatic prorated credit when upgrading from Plus',
    ],
  },
  PRO_365D: {
    name: 'KH Pro • Annual Plan (Save 33%)',
    description:
      'A full year of unlimited creativity with the entire VIP frame catalog and highest event privileges.',
    features: [
      'Unlock 100% of Pro & Plus frame collections for 365 days',
      'Save 33% compared to paying monthly',
      'Instant 10% VIP discount + 3 extra frames for event photobooth bookings',
      'Highlighted VIP Pro badge on your profile',
    ],
  },
}

const PLAN_CODE_BY_VI_NAME: Array<[RegExp, string]> = [
  [/pass\s*tuần|7\s*ngày/i, 'PLUS_7D'],
  [/plus.*tháng/i, 'PLUS_30D'],
  [/pro.*tháng/i, 'PRO_30D'],
  [/pro.*năm|33%/i, 'PRO_365D'],
]

export function localizeSubscriptionPlan<
  T extends { code?: string; name?: string; description?: string | null; features?: string[] }
>(plan: T, isEn: boolean): T {
  if (!isEn || !plan) return plan
  const codeKey =
    (plan.code && PLAN_EN_BY_CODE[plan.code.toUpperCase()] ? plan.code.toUpperCase() : undefined) ||
    PLAN_CODE_BY_VI_NAME.find(([re]) => re.test(plan.name || ''))?.[1]

  if (!codeKey) return plan
  const tr = PLAN_EN_BY_CODE[codeKey]
  return {
    ...plan,
    name: tr.name,
    description: plan.description ? tr.description : plan.description,
    features: Array.isArray(plan.features) && plan.features.length > 0 ? tr.features : plan.features,
  }
}

interface AddonTranslation {
  name: string
  description: string
  tag?: string
}

const ADDON_EN_BY_NAME: Record<string, AddonTranslation> = {
  'thiết kế frame in độc quyền theo nhận diện': {
    name: 'Custom Brand-Identity Print Frame Design',
    description: 'Dedicated designer creates 3 custom demo layouts 5 days before your event with unlimited revisions',
    tag: 'Most Popular',
  },
  'nâng cấp kiosk màn hình 4k 43-inch cảm ứng': {
    name: '4K 43-Inch Touchscreen Kiosk Upgrade',
    description: 'Premium metallic standing photobooth kiosk with an ultra-large 4K display and signature RGB LED trim',
    tag: 'Luxury',
  },
  'ai filter độc quyền thương hiệu / tone tiệc': {
    name: 'Exclusive Brand / Party-Tone AI Filters',
    description: 'Smart studio skin-smoothing AI filters plus anime and cyberpunk transformation styles',
    tag: 'AI Exclusive',
  },
  'backdrop kim tuyến lấp lánh y2k metallic hologram': {
    name: 'Y2K Metallic Hologram Sequin Backdrop',
    description: '2.4m × 2.4m shimmering backdrop with stage-ready reflective lighting effects for party photos',
  },
  'cuốn album lưu niệm ký tên cho khách mời': {
    name: 'Guestbook Keepsake Photo Album',
    description: 'Foil-stamped leather or linen cover album with metallic markers and instant-photo mounting tape',
  },
  'màn hình phụ live slideshow chiếu trực tiếp sân khấu': {
    name: 'Secondary Live Slideshow Stage Display',
    description: 'Sync captured photos live to the event main LED screen via HDMI or Cloud',
  },
  'bộ phụ kiện props chụp hình độc quyền y2k': {
    name: 'Exclusive Y2K Photobooth Props Kit',
    description: 'Y2K pixel sunglasses, bunny-ear headbands, and witty handheld hashtag signs',
    tag: 'Free',
  },
}

const ADDON_TAG_EN: Record<string, string> = {
  'phổ biến nhất': 'Most Popular',
  'sang trọng': 'Luxury',
  'độc quyền ai': 'AI Exclusive',
  'miễn phí': 'Free',
  'mới': 'New',
  'nổi bật': 'Featured',
}

export function localizeAddon<
  T extends { name?: string; description?: string | null; tag?: string | null }
>(addon: T, isEn: boolean): T {
  if (!isEn || !addon) return addon
  const key = (addon.name || '').trim().toLowerCase()
  const matched = ADDON_EN_BY_NAME[key]
  const tagLower = (addon.tag || '').trim().toLowerCase()
  const localizedTag = addon.tag
    ? matched?.tag || ADDON_TAG_EN[tagLower] || addon.tag
    : addon.tag

  if (!matched) {
    return localizedTag !== addon.tag ? { ...addon, tag: localizedTag } : addon
  }

  return {
    ...addon,
    name: matched.name,
    description: addon.description ? matched.description : addon.description,
    tag: localizedTag,
  }
}

const EVENT_TYPE_EN: Record<string, string> = {
  'tiệc cưới hôn lễ': 'Wedding Reception',
  'sinh nhật & thôi nôi': 'Birthday & Milestone',
  'doanh nghiệp / gala yep': 'Corporate / Gala YEP',
  'prom & tri ân học đường': 'Prom & School Graduation',
  'brand pop-up & khai trương': 'Brand Pop-up & Grand Opening',
  'sự kiện': 'Event',
}

export function localizeBookingEventType(eventType: string | null | undefined, isEn: boolean): string {
  if (!eventType) return isEn ? 'Event' : 'Sự kiện'
  if (!isEn) return eventType
  return EVENT_TYPE_EN[eventType.trim().toLowerCase()] || eventType
}

const GUEST_SCALE_EN: Record<string, string> = {
  '50 - 150 khách (tiệc thân mật, sinh nhật nhỏ)': '50 - 150 guests (Intimate party, Small birthday)',
  '150 - 300 khách (tiệc cưới phổ biến, year end party)': '150 - 300 guests (Standard wedding, Year-End Party)',
  '300 - 500 khách (gala lớn, hội nghị)': '300 - 500 guests (Large gala, Conference)',
  'trên 500 khách (festival, đại tiệc)': 'Over 500 guests (Festival, Grand event)',
}

export function localizeTravelFeeLabel(label: string | null | undefined, isEn: boolean): string {
  const raw = (label || '').trim()
  if (!raw || !isEn) return raw
  const lower = raw.toLowerCase()
  if (lower.includes('vui lòng chọn tỉnh')) return 'Please select a Province / City to calculate travel fee'
  if (lower.includes('ngoại thành tp.hcm')) return '+200,000 VND (Outer HCMC)'
  if (lower.includes('miễn phí ship')) return 'Free shipping & setup within inner HCMC'
  if (lower.includes('tỉnh lân cận')) return '+500,000 VND (Nearby provinces)'
  if (lower.includes('miền bắc')) return '+1,500,000 VND (Northern Vietnam & Hanoi)'
  if (lower.includes('miền trung')) return '+1,000,000 VND (Central & Mekong Delta)'
  return raw
}

export function localizeBookingAddOnSummary(summary: string | null | undefined, isEn: boolean): string {
  const raw = (summary || '').trim()
  if (!raw || !isEn) return raw

  // Match pattern built by BookingPage:
  // `[Thuê 4 giờ: 18:00 - 22:00] + Khu vực: ... (...) + Quy mô: ... Dịch vụ thêm: ...`
  const m = raw.match(
    /^\[Thuê\s+(\d+)\s+giờ:\s*([^\]]+)\]\s*\+\s*Khu vực:\s*(.+?)\s*\(([^)]+)\)\s*\+\s*Quy mô:\s*(.+?)\.\s*Dịch vụ thêm:\s*(.+)$/i
  )
  if (!m) {
    return raw
  }

  const [, hours, timeRange, area, feeLabel, scale, addonsStr] = m
  const localizedFee = localizeTravelFeeLabel(feeLabel, true)
  const localizedScale = GUEST_SCALE_EN[scale.trim().toLowerCase()] || scale.trim()
  const localizedAddons =
    addonsStr.trim().toLowerCase() === 'không có'
      ? 'None'
      : addonsStr
          .split(',')
          .map((part) => {
            const p = part.trim()
            return ADDON_EN_BY_NAME[p.toLowerCase()]?.name || p
          })
          .join(', ')

  return `[${hours}-hr rental: ${timeRange}] • Area: ${area.trim()} (${localizedFee}) • Scale: ${localizedScale} • Add-ons: ${localizedAddons}`
}

export function localizeBookingReason(reason: string | null | undefined, isEn: boolean): string {
  const raw = (reason || '').trim()
  if (!raw || !isEn) return raw

  if (/quá hạn 15 phút chờ thanh toán/i.test(raw)) {
    return 'Expired after 15-minute payment hold'
  }
  if (/người dùng chủ động hủy gia hạn/i.test(raw)) {
    return 'Auto-renewal cancelled by user'
  }
  if (/thay thế bởi phiên thanh toán gói mới/i.test(raw)) {
    return 'Replaced by a newer subscription checkout session'
  }

  let m = raw.match(/^Chưa đến giờ mở Booth\.\s*Chỉ được phép chụp trước giờ hẹn (\d+) phút \(mở từ ([^)]+)\)\.?$/i)
  if (m) {
    return `Booth is not open yet. Shooting is allowed ${m[1]} minutes before the scheduled start (opens at ${m[2]}).`
  }

  m = raw.match(/^Đã quá thời gian chụp của đơn đặt lịch \(kết thúc lúc ([^)]+)\)\.?$/i)
  if (m) {
    return `The booking capture window has ended (closed at ${m[1]}).`
  }

  m = raw.match(/^Khách hủy đơn chưa thanh toán:\s*(.+)$/i)
  if (m) {
    return `Customer cancelled unpaid booking: ${m[1]}`
  }

  m = raw.match(/^Khách hủy đơn trước (\d+) ngày:\s*(.+?)\s*\(Hoàn (\d+)%\)$/i)
  if (m) {
    return `Cancelled ${m[1]} days in advance: ${m[2]} (${m[3]}% refund)`
  }

  m = raw.match(/^Thanh toán (.+?) trễ khi slot lịch đã có khách khác đặt\. Đã tạo yêu cầu hoàn tiền\.?$/i)
  if (m) {
    return `Late ${m[1]} payment after the slot was taken by another booking. Refund request created.`
  }

  return raw
}

export function localizeTimelineSlotLabel(label: string | null | undefined, isEn: boolean): string {
  const raw = (label || '').trim()
  if (!raw || !isEn) return raw
  if (/giữ chỗ/i.test(raw)) return '15-min hold'
  if (/đã có khách đặt/i.test(raw)) return 'Booked'
  return raw
}

export function localizeChatSessionTitle(title: string | null | undefined, isEn: boolean): string {
  const raw = (title || '').trim()
  if (!raw) return isEn ? 'New conversation' : 'Cuộc trò chuyện mới'
  if (!isEn) return raw
  if (raw.toLowerCase() === 'cuộc trò chuyện mới') return 'New conversation'
  return raw
}

export function localizeChatMessage(content: string | null | undefined, isEn: boolean): string {
  const raw = (content || '').trim()
  if (!raw || !isEn) return raw

  if (raw === 'Tin nhắn của bạn đã được ghi nhận. Admin sẽ tiếp nhận và phản hồi sớm nhất!') {
    return 'Your message has been received. An Admin will join and reply shortly!'
  }
  if (raw === 'Tin nhắn của bạn đã được gửi trực tiếp tới Admin.') {
    return 'Your message has been sent directly to the Admin.'
  }
  if (raw === 'Đã kết nối yêu cầu gặp Admin. Chuyên viên sẽ tham gia ngay trong giây lát...') {
    return 'Your request to speak with an Admin has been connected. A specialist will join shortly...'
  }
  if (raw === 'Yêu cầu kết nối Admin của bạn đã được chuyển đến hệ thống. Vui lòng chờ nhân viên trong giây lát!') {
    return 'Your Admin support request has been forwarded. Please wait a moment for our team!'
  }
  if (raw === 'Khách hàng đã chuyển sang tiếp tục trò chuyện cùng Trợ lý AI Photobooth. Phiên hỗ trợ trực tiếp đã hoàn tất.') {
    return 'Switched back to KH Booth AI Assistant. The live support session has ended.'
  }
  if (raw === 'Bạn đã tiếp tục trò chuyện cùng Trợ lý AI Photobooth.') {
    return 'You have resumed chatting with KH Booth AI Assistant.'
  }
  const suggestMatch = raw.match(/^Vấn đề này liên quan đến (.+?)\.\s*Bạn có muốn kết nối với Admin để được kiểm tra và xử lý trực tiếp không\?$/i)
  if (suggestMatch) {
    return `This issue involves ${suggestMatch[1]}. Would you like to connect with an Admin for direct assistance?`
  }

  return raw
}

export function localizeAnalyticsBreakdownLabel(key: string, fallbackLabel: string, isEn: boolean): string {
  if (!isEn) return fallbackLabel
  const map: Record<string, string> = {
    useFrame: 'Apply frame',
    shares: 'Shares',
    saves: 'Saves',
    comments: 'Comments',
    likes: 'Likes',
    views: 'Views',
  }
  return map[key] || fallbackLabel
}

export function localizeAnalyticsText(value: string | null | undefined, isEn: boolean): string {
  const raw = (value || '').trim()
  if (!raw || !isEn) return raw
  if (raw === 'Không rõ frame') return 'Unknown frame'
  if (raw === 'Frame Chuẩn') return 'Standard Frame'
  if (raw === 'Người dùng KH Booth') return 'KH Booth User'
  if (raw === 'Người dùng') return 'User'
  const postNum = raw.match(/^Bài viết #([A-Z0-9-]+)$/i)
  if (postNum) return `Post #${postNum[1]}`
  return raw
}

const EXACT_ERROR_EN: Record<string, string> = {
  'Email/Username hoặc mật khẩu không chính xác': 'Incorrect email/username or password',
  'Tài khoản này được đăng nhập bằng mạng xã hội': 'This account signs in via social login (Google/Facebook)',
  'Email đã được sử dụng': 'Email is already in use',
  'Số điện thoại đã được sử dụng': 'Phone number is already in use',
  'Tên người dùng (username) đã tồn tại': 'Username already exists',
  'OTP không hợp lệ hoặc đã hết hạn': 'OTP is invalid or has expired',
  'Bạn chỉ có thể gửi lại mã sau 2 phút': 'You can request another code after 2 minutes',
  'Bạn chỉ có thể gửi lại OTP sau 2 phút': 'You can resend the OTP after 2 minutes',
  'Email chưa tồn tại trong hệ thống': 'Email does not exist in the system',
  'Reset token không hợp lệ hoặc đã hết hạn': 'Reset token is invalid or has expired',
  'Mật khẩu xác nhận không khớp': 'Password confirmation does not match',
  'Không tìm thấy tài khoản': 'Account not found',
  'Tài khoản đăng nhập qua mạng xã hội không thể đổi mật khẩu': 'Social-login accounts cannot change passwords',
  'Mật khẩu hiện tại không đúng': 'Current password is incorrect',
  'Mật khẩu mới không được giống mật khẩu cũ': 'New password must be different from your current password',
  'Đăng xuất thành công': 'Signed out successfully',
  'Đổi mật khẩu thành công': 'Password changed successfully',
  'Đặt lại mật khẩu thành công.': 'Password reset successfully.',
  'Không tìm thấy thông tin đặt lịch': 'Booking not found',
  'Bạn không có quyền thao tác trên đơn này': 'You are not authorized to modify this booking',
  'Bạn không có quyền hủy lịch này': 'You are not authorized to cancel this booking',
  'Bạn không có quyền xem thông tin đặt lịch này': 'You are not authorized to view this booking',
  'Vui lòng đặt lịch trước ít nhất 2 giờ để đội ngũ chuẩn bị thiết bị': 'Please book at least 2 hours in advance for equipment preparation',
  'Vui lòng đặt lịch trước ít nhất 2 giờ so với thời điểm hiện tại': 'Please book at least 2 hours ahead of the current time',
  'Thời gian bắt đầu và kết thúc không hợp lệ': 'Invalid start and end time',
  'Thời gian bắt đầu hoặc kết thúc không hợp lệ': 'Invalid start or end time',
  'Đơn đã quá hạn và khung giờ này đã có khách khác đặt. Vui lòng tạo đơn mới.': 'This booking expired and the slot has been taken. Please create a new booking.',
  'Một hoặc nhiều mẫu frame bạn chọn không tồn tại trên hệ thống': 'One or more selected frames no longer exist',
  'Gói thuê bao không tồn tại hoặc đã ngừng kinh doanh': 'Subscription plan does not exist or is no longer available',
  'Không tìm thấy đơn đăng ký gói thuê bao': 'Subscription order not found',
  'Bạn không có quyền truy cập đơn này': 'You are not authorized to access this order',
  'Không tìm thấy mẫu frame yêu cầu': 'Requested frame template not found',
  'Phòng không tồn tại': 'Room not found',
  'Phòng chụp không tồn tại': 'Photobooth room not found',
  'Phòng đã đầy': 'Room is full',
  'Phòng không thể tham gia lúc này': 'Room cannot be joined right now',
  'Thời gian chờ phòng đã hết': 'Room waiting time has expired',
  'Phiên chụp nhóm đã kết thúc': 'Group photo session has ended',
  'Phòng đã bắt đầu chụp': 'Room has already started shooting',
  'Buổi chụp này đã bắt đầu': 'This photo session has already started',
  'Buổi chụp đã bắt đầu': 'The photo session has already started',
  'Buổi chụp chưa hoàn tất': 'The photo session is not completed yet',
  'Buổi chụp đã hoàn tất': 'The photo session is already completed',
  'Bạn không ở trong phòng này': 'You are not in this room',
  'Bạn không phải host của phòng này': 'You are not the host of this room',
  'Bạn không phải là thành viên của phòng chụp này, không có quyền truy cập album!': 'You are not a member of this room and cannot access this album.',
  'Thư mục lưu trữ đã hết hạn 7 ngày và đã tự động xóa để bảo mật.': 'This archive expired after 7 days and was automatically deleted for privacy.',
  'Chỉ chủ phòng được chọn mẫu frame cho phòng chụp nhóm': 'Only the room host can choose a frame for the group room',
  'Chỉ chủ phòng được đổi quyền chỉnh ảnh': 'Only the room host can change editing permissions',
  'Chỉ chủ phòng được chỉnh ảnh trong phòng này': 'Only the room host can edit photos in this room',
  'Chỉ chủ phòng được lưu ảnh đã chỉnh': 'Only the room host can save the edited photo',
  'Chỉ trưởng phòng được chia sẻ media của buổi chụp': 'Only the room host can share session media',
  'Chỉ trưởng phòng được chốt ảnh trước khi hết giờ': 'Only the room host can finalize before the timer ends',
  'Tất cả thành viên cần vào phòng và bật camera trước khi chụp': 'All participants must join and turn on their camera before shooting',
  'Tất cả thành viên cần vào phòng và bật camera trước': 'All participants must join and enable their cameras first',
  'Số ô của frame phải chia hết cho số thành viên': 'The number of frame slots must be divisible by the participant count',
  'Thời gian chỉnh ảnh đã kết thúc': 'Photo editing time has ended',
  'Canvas đã thay đổi; hãy đồng bộ lại trước khi chốt ảnh': 'Canvas changed; please sync again before finalizing',
  'Một thành viên khác đang chỉnh đối tượng này': 'Another member is currently editing this item',
  'Hãy tham gia canvas chỉnh ảnh trước': 'Please join the shared editing canvas first',
  'Đã đạt giới hạn số lượng đối tượng': 'Maximum item limit reached',
  'Bạn không thể báo cáo nội dung của chính mình': 'You cannot report your own content',
  'Bạn đã báo cáo nội dung này': 'You have already reported this content',
  'Đã gửi báo cáo để admin xem xét': 'Report submitted for admin review',
  'Không tìm thấy bài viết': 'Post not found',
  'Không tìm thấy bình luận': 'Comment not found',
  'Không tìm thấy bộ sưu tập': 'Collection not found',
  'Tên bộ sưu tập đã tồn tại': 'Collection name already exists',
  'Bạn không có quyền xem dữ liệu phân tích của bài viết này': 'You do not have permission to view analytics for this post',
  'Không tìm thấy phiên hội thoại': 'Chat session not found',
  'Không tìm thấy phiên chat': 'Chat session not found',
  'Không tìm thấy phiên trò chuyện': 'Chat session not found',
  'Không tìm thấy khung ảnh': 'Frame not found',
  'Không tìm thấy frame': 'Frame not found',
  // Accounts & Auth DTO / Service
  'Email đã tồn tại trong hệ thống': 'Email already exists in the system',
  'Username đã tồn tại trong hệ thống': 'Username already exists in the system',
  'Tài khoản không tồn tại': 'Account not found',
  'Tài khoản không tồn tại hoặc đã bị khóa': 'Account does not exist or has been locked',
  'Mật khẩu cũ không chính xác': 'Current password is incorrect',
  'Mật khẩu cũ không được để trống': 'Current password is required',
  'Mật khẩu mới phải chứa ít nhất 6 ký tự': 'New password must be at least 6 characters',
  'Mật khẩu mới phải có chữ hoa, chữ thường và số': 'New password must include uppercase, lowercase, and a number',
  'Mật khẩu mới phải có ít nhất 8 ký tự': 'New password must be at least 8 characters',
  'Email không đúng định dạng': 'Invalid email format',
  'Email không hợp lệ': 'Invalid email address',
  'Email không được để trống': 'Email is required',
  'Mật khẩu phải chứa ít nhất 6 ký tự': 'Password must be at least 6 characters',
  'Mật khẩu phải có ít nhất 6 ký tự': 'Password must be at least 6 characters',
  'Mật khẩu phải là chuỗi ký tự': 'Password must be a string',
  'Mật khẩu không được để trống': 'Password is required',
  'Mật khẩu mới không được để trống': 'New password is required',
  'Email hoặc username không hợp lệ': 'Invalid email or username',
  'Họ và tên không được để trống': 'Full name is required',
  'Số điện thoại Việt Nam không hợp lệ': 'Invalid Vietnamese phone number',
  'Số điện thoại không được để trống': 'Phone number is required',
  'Số điện thoại không hợp lệ': 'Invalid phone number',
  'Reset token không được để trống': 'Reset token is required',
  'OTP phải gồm 6 chữ số': 'OTP must be 6 digits',
  'OTP phải chỉ gồm chữ số': 'OTP must contain digits only',
  'Username không được để trống': 'Username is required',
  'Username phải là chuỗi ký tự': 'Username must be a string',
  'Role không hợp lệ': 'Invalid role',
  // Add-ons & Bookings & Subscriptions
  'Không tìm thấy dịch vụ Add-on': 'Add-on service not found',
  'Tên dịch vụ add-on không được để trống': 'Add-on name is required',
  'Nhóm phân loại không hợp lệ': 'Invalid category',
  'Khung giờ này (kèm thời gian setup 30 phút) vừa có khách khác giữ chỗ hoặc đặt trước. Vui lòng chọn giờ khác.': 'This time slot (including setup buffer) was just held or booked by another guest. Please pick another slot.',
  'SePayService chưa được khởi tạo': 'SePayService is not initialized',
  'Không tìm thấy giao dịch thanh toán cho đơn gói thuê bao này': 'Payment transaction for this subscription order was not found',
  'Không tìm thấy thông tin thanh toán của đơn': 'Payment details for this booking were not found',
  'Không tìm thấy yêu cầu hoàn tiền': 'Refund request not found',
  'Một hoặc nhiều mẫu frame không tồn tại trên hệ thống': 'One or more frame templates do not exist',
  'Frame này chưa được gắn vào đơn đặt lịch': 'This frame is not attached to the booking',
  'Mẫu frame này chưa được gắn vào đơn đặt lịch': 'This frame template is not attached to the booking',
  'Vui lòng gắn ít nhất 1 frame vào booking trước khi bắt đầu chụp ảnh': 'Please attach at least 1 frame to the booking before shooting',
  'Thời gian bắt đầu không được để trống': 'Start time is required',
  'Thời gian bắt đầu phải là ISO datetime hợp lệ': 'Start time must be a valid ISO datetime',
  'Thời gian kết thúc không được để trống': 'End time is required',
  'Thời gian kết thúc phải là ISO datetime hợp lệ': 'End time must be a valid ISO datetime',
  'Vui lòng cung cấp lý do hủy lịch chụp': 'Please provide a cancellation reason',
  'Họ tên người liên hệ không được để trống': 'Contact name is required',
  'Loại sự kiện không được để trống (vd: Đám cưới, Sinh nhật, Tiệc công ty)': 'Event type is required (e.g., Wedding, Birthday, Corporate)',
  'Địa chỉ tổ chức sự kiện không được để trống': 'Event address is required',
  'Trạng thái xử lý hoàn tiền không được để trống': 'Refund status is required',
  'Trạng thái xử lý không hợp lệ (processed hoặc rejected)': 'Invalid status (must be processed or rejected)',
  'Danh sách frame_ids không được chứa phần tử trùng lặp': 'frame_ids must not contain duplicates',
  'Mỗi frame_id phải là UUID hợp lệ': 'Each frame_id must be a valid UUID',
  'due_at phải là ISO datetime hợp lệ': 'due_at must be a valid ISO datetime',
  'frame_id phải là UUID hợp lệ': 'frame_id must be a valid UUID',
  'frame_ids phải là một mảng': 'frame_ids must be an array',
  'Chế độ chia sẻ Google Drive không hợp lệ': 'Invalid Google Drive share mode',
  'Trạng thái booking không hợp lệ': 'Invalid booking status',
  'Giao dịch đang được xử lý đồng thời, vui lòng đợi giây lát.': 'A payment is already being processed; please wait a moment.',
  'Không tìm thấy bản ghi thanh toán gói thuê bao': 'Subscription payment record not found',
  'Không tìm thấy đơn thuê bao liên kết': 'Linked subscription order not found',
  'Không tìm thấy cấu hình gói thuê bao': 'Subscription plan configuration not found',
  'Bạn hiện không có gói thuê bao nào đang hoạt động để hủy.': 'You have no active subscription to cancel.',
  'Gói thuê bao đã hết hạn hoặc không tồn tại, vui lòng đăng ký mới.': 'Your subscription has expired or does not exist. Please subscribe again.',
  'Không tìm thấy gói thuê bao': 'Subscription plan not found',
  'X-Idempotency-Key này đã được gắn với một gói thanh toán khác. Vui lòng tạo mã định danh mới.': 'This X-Idempotency-Key is already bound to another payment. Please generate a new request.',
  // Chatbox & Notifications & Posts & Customers & Photos
  'Không tìm thấy tin nhắn hoặc bạn không có quyền xóa': 'Message not found or you lack permission to delete it',
  'Bạn không có quyền truy cập phiên chat này': 'You do not have permission to access this chat session',
  'Không tìm thấy cuộc trò chuyện': 'Conversation not found',
  'Khách hàng đang tương tác cùng AI và chưa gửi yêu cầu hỗ trợ.': 'Customer is chatting with AI and has not requested admin support yet.',
  'Cuộc trò chuyện đã có Admin khác tiếp nhận.': 'Another Admin has already taken this conversation.',
  'Cuộc trò chuyện đang ở chế độ Trợ lý AI.': 'The conversation is currently in AI Assistant mode.',
  'Khách hàng đang ở chế độ Trợ lý AI, không thể gửi tin nhắn.': 'Customer is in AI Assistant mode; cannot send admin message.',
  'Thông báo không tồn tại': 'Notification not found',
  'Không tìm thấy lượt chụp': 'Photo session not found',
  'Bạn không phải chủ lượt chụp này': 'You do not own this photo session',
  'Lượt chụp này không dùng frame nên không thể đánh giá': 'This session did not use a frame and cannot be reviewed',
  'Trạng thái bài viết không hợp lệ': 'Invalid post status',
  'Bạn chỉ có thể thao tác trên bài viết của chính mình': 'You can only modify your own posts',
  'Bài viết đã bị admin ẩn do vi phạm và không thể tự hiển thị lại': 'This post was hidden by an admin for policy violations and cannot be republished',
  'Tên bộ sưu tập phải có từ 1 đến 80 ký tự': 'Collection name must be between 1 and 80 characters',
  'Bài viết chưa được lưu': 'Post has not been saved yet',
  'Bạn không có quyền chỉnh sửa bài viết này': 'You do not have permission to edit this post',
  'Không tìm thấy ảnh lịch sử': 'History photo not found',
  'Ảnh này không thuộc buổi chụp nhóm': 'This photo does not belong to a group session',
  'Không xác định được phòng của ảnh nhóm này': 'Could not determine the room for this group photo',
  'Không tìm thấy phòng của ảnh nhóm': 'Group room for this photo was not found',
  'Tài khoản này đã được liên kết với một hồ sơ khách hàng': 'This account is already linked to a customer profile',
  'birthday phải theo định dạng YYYY-MM-DD': 'Birthday must use YYYY-MM-DD format',
  'fullName không được để trống': 'Full name is required',
  'fullName phải là chuỗi ký tự': 'Full name must be a string',
  'gender không hợp lệ': 'Invalid gender',
  'Vui lòng chọn file tải lên': 'Please choose a file to upload',
  'Vui lòng cung cấp url ảnh': 'Please provide an image URL',
  'Không tìm thấy ảnh': 'Photo not found',
  'Link đã hết hạn hoặc không tồn tại': 'This link has expired or does not exist',
  'Không tìm thấy đơn đặt lịch': 'Booking not found',
  'Vui lòng chọn file để upload': 'Please choose a file to upload',
  // Drive Exports & Group Rooms
  'Loại nguồn không hợp lệ (chỉ hỗ trợ room hoặc booking)': 'Invalid source type (only room or booking supported)',
  'Chưa có tiến trình lưu Google Drive cho nguồn này': 'No Google Drive export task found for this source',
  'Bản ghi xuất Drive không tồn tại': 'Drive export record not found',
  'Chỉ có thể thử lại khi trạng thái là FAILED': 'Retry is only available when status is FAILED',
  'Bạn không thuộc phòng chụp nhóm này': 'You do not belong to this group room',
  'Không tìm thấy booking': 'Booking not found',
  'Bạn không có quyền xem album của booking này': 'You do not have permission to view this booking album',
  'Chỉ trưởng phòng mới có quyền thực hiện thao tác này': 'Only the room host can perform this action',
  'Mã phòng không hợp lệ': 'Invalid room code',
  'Media của buổi chụp không hợp lệ': 'Invalid session media',
  'Thao tác canvas không hợp lệ': 'Invalid canvas operation',
  'Khóa đối tượng không hợp lệ': 'Invalid item key',
  'Vị trí đối tượng không hợp lệ': 'Invalid item position',
  'Phiên đăng nhập không hợp lệ': 'Invalid login session',
  'File không hợp lệ': 'Invalid file',
  'Thiếu file original hoặc processed': 'Missing original or processed file',
  'Ảnh nền PNG không hợp lệ': 'Invalid background PNG image',
  'Icon PNG không hợp lệ': 'Invalid PNG icon',
  'Ảnh kết quả PNG không hợp lệ': 'Invalid result PNG image',
  'Phiên bản canvas không hợp lệ': 'Invalid canvas version',
  'Chế độ chỉnh ảnh không hợp lệ': 'Invalid photo editing mode',
  'Không thể đổi quyền sau khi buổi chụp bắt đầu': 'Cannot change permissions after the shoot starts',
  'Chỉ dùng đồng bộ chuẩn bị cho chế độ mỗi thành viên chỉnh ảnh riêng': 'Readiness sync is only for individual-editing mode',
  'Không tìm thấy thành viên vừa tham gia': 'Newly joined participant not found',
  'Không tìm thấy thành viên trong phòng': 'Participant not found in this room',
  'Phòng chưa chọn frame': 'No frame selected for this room yet',
  'Không tìm thấy frame của phòng': 'Room frame not found',
  'Phòng chưa bắt đầu lượt chụp': 'The room has not started shooting yet',
  'Lượt chụp không hợp lệ': 'Invalid shooting round',
  'Lượt chụp hiện tại chưa sẵn sàng': 'Current shooting round is not ready',
  'Slot ảnh không hợp lệ': 'Invalid photo slot',
  'Ảnh raw đã hết hạn hoặc chưa có, cần chụp lại': 'Raw photo expired or missing — please retake',
  'Phòng không sử dụng chế độ cùng chỉnh sửa': 'Room is not using shared editing mode',
  'Không tìm thấy frame hợp lệ để chỉnh sửa': 'No valid frame found for editing',
  'Video hậu trường không tồn tại': 'Behind-the-scenes video not found',
  'GIF nhóm không tồn tại': 'Group GIF not found',
  'Ảnh nền phải là PNG hợp lệ và không vượt quá 50 MB': 'Background image must be a valid PNG up to 50 MB',
  'Chưa khởi tạo canvas chỉnh ảnh nhóm': 'Group editing canvas is not initialized yet',
  'Icon phải là ảnh PNG hợp lệ, tối đa 2048 x 2048': 'Icon must be a valid PNG up to 2048 x 2048 px',
  'Thao tác chỉnh ảnh không hợp lệ': 'Invalid editing operation',
  'Mã đối tượng không hợp lệ hoặc đã tồn tại': 'Item ID is invalid or already exists',
  'Thuộc tính cập nhật không hợp lệ': 'Invalid update properties',
  'Đối tượng chỉnh sửa không tồn tại': 'Editing item not found',
  'Góc xoay không hợp lệ': 'Invalid rotation angle',
  'Kích thước đối tượng không hợp lệ': 'Invalid item dimensions',
  'Trạng thái lật đối tượng không hợp lệ': 'Invalid item flip state',
  'Nội dung đối tượng không hợp lệ': 'Invalid item content',
  'Màu chữ không hợp lệ': 'Invalid text color',
  'Kiểu chữ không hợp lệ': 'Invalid font style',
  'Độ đậm chữ không hợp lệ': 'Invalid font weight',
  'Đối tượng cần xóa không tồn tại': 'Item to delete not found',
  'Chỉ người tạo hoặc trưởng phòng được xóa đối tượng này': 'Only the creator or room host can delete this item',
  'Loại thao tác chỉnh ảnh không hợp lệ': 'Invalid edit action type',
  'Ảnh kết quả phải là PNG hợp lệ và không vượt quá 50 MB': 'Result image must be a valid PNG up to 50 MB',
  'Ảnh nhóm đã được chốt': 'Group photo has already been finalized',
  'Kích thước ảnh kết quả không khớp với canvas': 'Result image dimensions do not match canvas',
  'Loại đối tượng không hợp lệ': 'Invalid item type',
  'Dữ liệu đối tượng không hợp lệ': 'Invalid item data',
  'Sticker không nằm trong danh mục cho phép': 'Sticker is not in the allowed catalog',
  'Icon không hợp lệ': 'Invalid icon',
  'Hãy hoàn tất canvas chỉnh sửa chung để lưu ảnh nhóm': 'Please finish the shared editing canvas to save the group photo',
  'Chưa đủ ảnh từ các slot': 'Not enough photos from all slots yet',
  'Chưa có kết quả': 'No result available yet',
}

export function localizeBackendErrorMessage(msg: string, isEn: boolean): string {
  const raw = (msg || '').trim()
  if (!raw || !isEn) return raw
  if (EXACT_ERROR_EN[raw]) return EXACT_ERROR_EN[raw]

  // Dynamic patterns
  const subTier = raw.match(/^Bạn đang sử dụng gói hạng "([^"]+)" cao hơn và còn hạn đến ([^.]+)\./i)
  if (subTier) {
    return `You already have a higher "${subTier[1]}" plan valid until ${subTier[2]}. Please wait until your current period ends or cancel renewal before switching to a lower tier.`
  }

  const bookingStatus = raw.match(/^Đơn đang ở trạng thái "([^"]+)", không thể thanh toán$/i)
  if (bookingStatus) {
    return `Booking status is "${bookingStatus[1]}" and cannot be paid.`
  }

  const cancelStatus = raw.match(/^Không thể hủy lịch khi đang ở trạng thái "([^"]+)"$/i)
  if (cancelStatus) {
    return `Cannot cancel booking while status is "${cancelStatus[1]}".`
  }

  const boothOpenStatus = raw.match(/^Chỉ có thể mở Booth cho đơn đã xác nhận hoặc đang thực hiện \(hiện tại: ([^)]+)\)$/i)
  if (boothOpenStatus) {
    return `Booth can only open for confirmed or in-progress bookings (current: ${boothOpenStatus[1]}).`
  }

  const attrUpdate = raw.match(/^Không thể cập nhật thuộc tính (.+)$/i)
  if (attrUpdate) {
    return `Cannot update property ${attrUpdate[1]}`
  }

  return localizeBookingReason(raw, true)
}
