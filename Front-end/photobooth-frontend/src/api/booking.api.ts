import axiosInstance from './axios'

export interface CalculatePricePayload {
  start_at: string
  end_at: string
  district?: string
  city?: string
  frame_ids?: string[]
}

export interface PriceBreakdownResponse {
  subtotal: number
  discount_total: number
  travel_fee: number
  total: number
  duration_hours: number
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
  due_at?: string
}

export interface BookingResponse {
  id: string
  account_id: string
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
  payment?: {
    id: string
    booking_id: string
    payment_link_id: string | null
    amount: number
    status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded'
    paid_at: string | null
  }
  refund?: {
    id: string
    amount: number
    reason: string
    status: 'pending' | 'processed' | 'rejected'
  }
}

export interface CreateBookingResponse {
  booking: BookingResponse
  payment_url: string
  qr_code_url?: string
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
  status: 'holding' | 'booked'
  label: string
  expires_at?: string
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

  // Tạo lại link/mã VietQR ZaloPay nếu đơn pending
  recreatePaymentUrl: async (id: string): Promise<{ payment_url: string; qr_code_url?: string; expires_at: string }> => {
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
}
