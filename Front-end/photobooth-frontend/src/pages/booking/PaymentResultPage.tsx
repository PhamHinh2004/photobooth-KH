import React, { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Spin } from 'antd'

export const PaymentResultPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const resultCode = searchParams.get('resultCode')
  const orderId = searchParams.get('orderId')
  const message = searchParams.get('message')

  const [loading, setLoading] = useState<boolean>(true)
  const isSuccess = resultCode === '0'

  useEffect(() => {
    // Wait briefly for IPN to process
    const timer = setTimeout(() => {
      setLoading(false)
    }, 1500)
    return () => clearTimeout(timer)
  }, [])

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center font-body pt-20">
        <Spin size="large" />
        <p className="mt-4 text-sm text-gray-500 font-medium">Đang kiểm tra kết quả thanh toán từ ZaloPay...</p>
      </div>
    )
  }

  return (
    <div className="min-h-[85vh] bg-[#FAF9FB] flex items-center justify-center p-4 font-body pt-24 pb-16">
      <div className="max-w-md w-full bg-white rounded-3xl border border-gray-100 shadow-xl p-8 text-center">
        {isSuccess ? (
          <>
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner">
              <span className="material-symbols-outlined text-4xl">check_circle</span>
            </div>

            <h1 className="text-2xl font-black font-headline text-gray-900 mb-2">
              Đặt Lịch & Thanh Toán Thành Công!
            </h1>

            <p className="text-xs text-gray-500 mb-6 leading-relaxed">
              Cảm ơn bạn đã lựa chọn KH BOOTH. Lịch chụp của bạn đã được xác nhận. Đội ngũ kỹ thuật viên sẽ chuẩn bị và có mặt sớm trước 90 phút tại địa điểm sự kiện.
            </p>

            <div className="bg-gray-50 rounded-2xl p-4 text-left text-xs space-y-2 mb-6 border border-gray-100">
              <div className="flex justify-between text-gray-600">
                <span>Cổng thanh toán:</span>
                <span className="font-bold text-[#0068FF]">ZaloPay / VietQR</span>
              </div>
              {orderId && (
                <div className="flex justify-between text-gray-600">
                  <span>Mã giao dịch ZaloPay:</span>
                  <span className="font-mono font-medium text-gray-800">{orderId}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-600">
                <span>Trạng thái:</span>
                <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Đã Xác Nhận
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => navigate('/my-bookings')}
                className="w-full py-3.5 bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 text-white font-bold rounded-2xl shadow-md hover:shadow-lg transition-all text-xs cursor-pointer border-0"
              >
                Xem Danh Sách Đơn Đặt Chỗ
              </button>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-full py-3 text-gray-600 hover:text-gray-900 font-medium text-xs bg-transparent border-0 cursor-pointer"
              >
                Quay về Trang Chủ
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner">
              <span className="material-symbols-outlined text-4xl">cancel</span>
            </div>

            <h1 className="text-2xl font-black font-headline text-gray-900 mb-2">
              Thanh Toán Chưa Hoàn Tất
            </h1>

            <p className="text-xs text-gray-500 mb-6 leading-relaxed">
              {message || 'Giao dịch qua ZaloPay đã bị hủy hoặc không thành công. Bạn có thể thử lại trong vòng 15 phút giữ chỗ.'}
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => navigate('/my-bookings')}
                className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-2xl shadow-md transition-all text-xs cursor-pointer border-0"
              >
                Đến Quản Lý Lịch Hẹn Để Thử Lại
              </button>

              <button
                type="button"
                onClick={() => navigate('/booking')}
                className="w-full py-3 text-gray-600 hover:text-gray-900 font-medium text-xs bg-transparent border-0 cursor-pointer"
              >
                Tạo Đơn Đặt Lịch Mới
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default PaymentResultPage
