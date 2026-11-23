import axiosInstance from './axios'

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
  addons_total?: number
  discount_total: number
  vip_discount_amount?: number
  vip_tier?: string
  free_frames_limit?: number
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
  booking_addons?: BookingAddonResponse[]
  booking_frames?: Array<{
    id: string
    approved_frame_id: string
    approved_frame?: { id: string; name?: string; thumbnail_url?: string }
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
  blocked_start_time?: string
  blocked_end_time?: string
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
    payload: { status?: BookingResponse['status']; album_delivered?: boolean; note?: string },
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
}
