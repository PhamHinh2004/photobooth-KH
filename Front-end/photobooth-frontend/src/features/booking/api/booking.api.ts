import axiosInstance from '../../../shared/api/axios'
import i18n from '@/shared/i18n'
import { isEnglishLang } from '@/shared/i18n/backend-i18n'
import type { Frame, GifRecord, PhotoRecord, RecordingRecord } from '@/shared/types/capture.types'
import type { AdminDriveExportItem, DriveShareMode } from '../../admin/api/driveExports.admin.api'

export type TravelZoneMatchType = 'city_and_district' | 'city_only' | 'fallback'

export interface TravelFeeZoneConfig {
  id: string
  code: string | null
  name: string
  name_en: string
  description: string | null
  fee: number
  is_free: boolean
  match_type: TravelZoneMatchType
  provinces: string[]
  districts: string[]
  priority: number
  is_active: boolean
  sort_order: number
}

export interface BookingPricingConfig {
  hourly_rate: number
  hourly_rate_addon_id: string | null
  extra_frame_price: number
  extra_frame_addon_id: string | null
  free_frames_limit: number
  early_bird_enabled: boolean
  early_bird_days: number
  early_bird_discount_pct: number
  min_duration_hours: number
  setup_buffer_minutes: number
  cleanup_buffer_minutes: number
  hold_duration_minutes: number
  travel_zones: TravelFeeZoneConfig[]
  updated_at: string
}

export interface CalculatePricePayload {
  start_at: string
  end_at: string
  district?: string
  city?: string
  frame_ids?: string[]
  addon_ids?: string[]
}

export interface PriceBreakdownResponse {
  subtotal: number
  hourly_rate?: number
  hourly_total?: number
  addons_total?: number
  extra_frames_count?: number
  extra_frame_price?: number
  extra_frames_total?: number
  discount_total: number
  early_bird_applied?: boolean
  early_bird_days?: number
  early_bird_discount_pct?: number
  early_bird_discount_amount?: number
  vip_discount_amount?: number
  vip_tier?: string
  free_frames_limit?: number
  travel_fee: number
  travel_zone_code?: string | null
  travel_zone_name?: string | null
  travel_zone_name_en?: string | null
  total: number
  duration_hours: number
  pricing_updated_at?: string
}

export interface CreateBookingPayload {
  start_at: string
  end_at: string
  event_type: string
  add_on?: string
  address: string
  district?: string
  city?: string
  contact_name: string
  phone: string
  email: string
  note?: string
  frame_ids?: string[]
  addon_ids?: string[]
  due_at?: string
}

export interface BookingAddonResponse {
  id: string
  booking_id: string
  addon_id: string | null
  price_at_booking: number
  addon_name_snapshot: string
  quantity: number
  created_at: string
}

export interface BookingResponse {
  id: string
  account_id: string
  account?: {
    id: string
    username?: string
    email?: string
    full_name?: string
    phone?: string
  }
  event_type: string
  add_on: string | null
  address: string
  start_at: string
  end_at: string
  blocked_start_at: string
  blocked_end_at: string
  contact_name: string
  phone: string
  email: string
  note: string | null
  subtotal: number
  addons_total?: number
  discount_total: number
  travel_fee: number
  total: number
  status: 'pending_payment' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'expired'
  expires_at: string
  confirmed_at: string | null
  cancelled_at: string | null
  album_delivered_at: string | null
  cancel_reason: string | null
  created_at: string
  updated_at: string
  sessions_count?: number
  drive_export?: Pick<
    AdminDriveExportItem,
    | 'id'
    | 'sourceType'
    | 'sourceId'
    | 'status'
    | 'shareMode'
    | 'sharedEmails'
    | 'unsharedEmails'
    | 'driveFolderUrl'
    | 'totalFiles'
    | 'uploadedFiles'
    | 'error'
    | 'expiresAt'
    | 'deletedAt'
    | 'createdAt'
    | 'finishedAt'
  > | null
  booking_addons?: BookingAddonResponse[]
  booking_frames?: Array<{
    id: string
    booking_id?: string
    approved_frame_id: string
    sort_order?: number
    due_at?: string | null
    approved_frame?: Frame | null
  }>
  payment?: {
    id: string
    booking_id: string
    payment_link_id: string | null
    transaction_id?: string | null
    amount: number
    status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded'
    paid_at: string | null
    created_at?: string
  }
  refund?: {
    id: string
    amount: number
    reason: string
    status: 'pending' | 'processed' | 'rejected'
    processed_at?: string | null
    note?: string | null
  }
}

export interface BankTransferInfo {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
  transfer_content: string
  amount: number
  qr_image_url: string
}

export interface CreateBookingResponse {
  booking: BookingResponse
  payment_url: string
  qr_code_url?: string
  qr_type?: 'image_url' | 'raw_text'
  payment_provider?: 'sepay' | 'zalopay'
  payment_amount?: number
  original_amount?: number
  is_test_amount_override?: boolean
  order_code?: string
  bank_info?: BankTransferInfo
  expires_at: string
  is_confirmed?: boolean
}

export interface OccupiedSlotResponse {
  id: string
  start_at: string
  end_at: string
  blocked_start_at: string
  blocked_end_at: string
  start_time: string
  end_time: string
  blocked_start_time?: string
  blocked_end_time?: string
  status: 'holding' | 'booked'
  label: string
  expires_at?: string
}

export interface BookingBoothResponse {
  booking: BookingResponse
  frames: Frame[]
  can_capture: boolean
  capture_blocked_reason: string | null
  capture_window?: {
    opens_at: string
    closes_at: string
    early_minutes: number
    grace_minutes: number
    is_before_window: boolean
    is_after_window: boolean
    is_within_window: boolean
    ms_until_open: number
  }
  stats: {
    frame_count: number
    total_sessions: number
    last_captured_at: string | null
  }
}

export interface BookingSessionItem {
  id: string
  booking_id: string | null
  session_type: 'single' | 'group'
  status: string
  created_at: string
  photo?: (PhotoRecord & { frame?: Frame | null }) | null
  recording?: RecordingRecord | null
  gif?: GifRecord | null
}

export interface BookingSessionsResponse {
  booking_id: string
  summary: {
    total_sessions: number
    total_photos: number
    total_recordings: number
    total_gifs: number
  }
  data: BookingSessionItem[]
}

export const BOOKING_CAPTURE_EARLY_MINUTES = 15
export const BOOKING_CAPTURE_GRACE_MINUTES = 15

export function formatTimeRemainingShort(ms: number): string {
  const isEn = isEnglishLang(i18n.language)
  const totalSecs = Math.max(0, Math.ceil(ms / 1000))
  const days = Math.floor(totalSecs / 86400)
  const hours = Math.floor((totalSecs % 86400) / 3600)
  const mins = Math.floor((totalSecs % 3600) / 60)
  const secs = totalSecs % 60
  if (days > 0) return isEn ? `${days}d ${hours}h` : `${days} ngày ${hours} giờ`
  if (hours > 0) return isEn ? `${hours}h ${mins}m` : `${hours} giờ ${mins} phút`
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export interface QueryBookingParams {
  page?: number
  limit?: number
  status?: string
  search?: string
  from_date?: string
  to_date?: string
}

export const bookingApi = {
  // Lấy cấu hình bảng giá Booking động từ bảng addon
  getPricingConfig: async (): Promise<BookingPricingConfig> => {
    const res = await axiosInstance.get('/bookings/pricing-config')
    return res.data
  },

  // Tính toán bảng giá
  calculatePrice: async (payload: CalculatePricePayload): Promise<PriceBreakdownResponse> => {
    const res = await axiosInstance.post('/bookings/calculate-price', payload)
    return res.data
  },

  // Kiểm tra lịch trống
  checkAvailability: async (start_at: string, end_at: string): Promise<{ isAvailable: boolean; message: string }> => {
    const res = await axiosInstance.post('/bookings/check-availability', { start_at, end_at })
    return res.data
  },

  // Lấy danh sách khung giờ đã kín hoặc đang giữ chỗ 15 phút trong ngày
  getOccupiedSlots: async (date: string): Promise<OccupiedSlotResponse[]> => {
    const res = await axiosInstance.get('/bookings/occupied-slots', { params: { date } })
    return res.data
  },

  // Tạo đơn đặt lịch (kèm mã VietQR / ZaloPay)
  createBooking: async (payload: CreateBookingPayload): Promise<CreateBookingResponse> => {
    const res = await axiosInstance.post('/bookings', payload)
    return res.data
  },

  // Lấy danh sách lịch đặt của tôi
  getMyBookings: async (params?: QueryBookingParams): Promise<{ data: BookingResponse[]; meta: any }> => {
    const res = await axiosInstance.get('/bookings/my-bookings', { params })
    return res.data
  },

  // Chi tiết đơn đặt lịch
  getBookingDetail: async (id: string): Promise<BookingResponse> => {
    const res = await axiosInstance.get(`/bookings/${id}`)
    return res.data
  },

  // Tạo lại link/mã VietQR nếu đơn pending
  recreatePaymentUrl: async (
    id: string,
  ): Promise<{
    payment_url: string
    qr_code_url?: string
    qr_type?: 'image_url' | 'raw_text'
    payment_provider?: 'sepay' | 'zalopay'
    payment_amount?: number
    original_amount?: number
    is_test_amount_override?: boolean
    order_code?: string
    bank_info?: BankTransferInfo
    expires_at: string
  }> => {
    const res = await axiosInstance.post(`/bookings/${id}/payment-url`)
    return res.data
  },

  // Hủy đơn đặt lịch
  cancelBooking: async (id: string, reason: string): Promise<BookingResponse> => {
    const res = await axiosInstance.post(`/bookings/${id}/cancel`, { reason })
    return res.data
  },

  // Giả lập thanh toán thành công (ZaloPay Sandbox)
  simulateZaloPaySuccess: async (
    bookingId: string,
  ): Promise<{ success: boolean; message: string; return_code?: number; return_message?: string; booking?: BookingResponse }> => {
    const res = await axiosInstance.post('/bookings/payment/zalopay-simulate-success', { bookingId })
    return res.data
  },

  // ==========================================
  // ADMIN APIs (Bookings, Transactions, Merchant, Refunds)
  // ==========================================

  getAdminBookings: async (params?: QueryBookingParams): Promise<{ data: BookingResponse[]; meta: any }> => {
    const res = await axiosInstance.get('/bookings/admin/all', { params })
    return res.data
  },

  getAdminBookingStats: async (): Promise<{
    total: number
    pending_payment: number
    confirmed: number
    in_progress: number
    completed: number
    cancelled: number
    expired: number
  }> => {
    const res = await axiosInstance.get('/bookings/admin/stats')
    return res.data
  },

  updateAdminBookingStatus: async (
    id: string,
    payload: {
      status?: BookingResponse['status']
      album_delivered?: boolean
      share_mode?: DriveShareMode
      auto_export_drive?: boolean
      note?: string
    },
  ): Promise<BookingResponse> => {
    const res = await axiosInstance.patch(`/bookings/admin/${id}/status`, payload)
    return res.data
  },

  getAdminRefunds: async (): Promise<any[]> => {
    const res = await axiosInstance.get('/bookings/admin/refunds')
    return res.data
  },

  processAdminRefund: async (
    refundId: string,
    payload: { status: 'processed' | 'rejected'; note?: string },
  ): Promise<any> => {
    const res = await axiosInstance.post(`/bookings/admin/refunds/${refundId}/process`, payload)
    return res.data
  },

  getAdminTransactions: async (params?: {
    page?: number
    limit?: number
    status?: string
    search?: string
    from_date?: string
    to_date?: string
  }): Promise<{
    data: Array<{
      id: string
      booking_id: string
      payment_link_id: string | null
      transaction_id: string | null
      amount: number
      status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded'
      paid_at: string | null
      created_at: string
      booking?: BookingResponse
    }>
    summary: {
      total_count: number
      paid_count: number
      paid_amount: number
      pending_count: number
      pending_amount: number
      refunded_count: number
      refunded_amount: number
      failed_cancelled_count: number
    }
    meta: { page: number; limit: number; total: number; total_pages: number }
  }> => {
    const res = await axiosInstance.get('/bookings/admin/transactions', { params })
    return res.data
  },

  getAdminMerchantOverview: async (): Promise<{
    merchant: {
      provider: string
      merchant_name: string
      app_id: number
      environment: 'SANDBOX' | 'PRODUCTION'
      status: string
      key1_masked: string
      key2_masked: string
      endpoint: string
      query_endpoint: string
      refund_endpoint: string
      callback_url: string
      redirect_url: string
      supported_methods: string[]
    }
    reconciliation: {
      gross_revenue: number
      total_refunded: number
      net_revenue: number
      paid_transactions: number
      pending_transactions: number
      pending_refund_requests: number
      success_rate: number
    }
  }> => {
    const res = await axiosInstance.get('/bookings/admin/merchant')
    return res.data
  },

  setAdminBookingFrames: async (
    bookingId: string,
    payload: { frame_ids: string[]; due_at?: string },
  ): Promise<BookingResponse> => {
    const res = await axiosInstance.put(`/bookings/admin/${bookingId}/frames`, payload)
    return res.data
  },

  addAdminBookingFrame: async (
    bookingId: string,
    payload: { frame_id: string; due_at?: string },
  ): Promise<BookingResponse> => {
    const res = await axiosInstance.post(`/bookings/admin/${bookingId}/frames`, payload)
    return res.data
  },

  removeAdminBookingFrame: async (
    bookingId: string,
    frameId: string,
  ): Promise<BookingResponse> => {
    const res = await axiosInstance.delete(`/bookings/admin/${bookingId}/frames/${frameId}`)
    return res.data
  },

  getAdminBookingBooth: async (bookingId: string): Promise<BookingBoothResponse> => {
    const res = await axiosInstance.get(`/bookings/admin/${bookingId}/booth`)
    return res.data
  },

  startAdminBookingBooth: async (bookingId: string): Promise<BookingBoothResponse> => {
    const res = await axiosInstance.post(`/bookings/admin/${bookingId}/booth/start`)
    return res.data
  },

  getAdminBookingSessions: async (bookingId: string): Promise<BookingSessionsResponse> => {
    const res = await axiosInstance.get(`/bookings/admin/${bookingId}/sessions`)
    return res.data
  },
}
