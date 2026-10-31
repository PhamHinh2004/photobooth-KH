import React, { useMemo } from 'react'

export interface OccupiedSlot {
  id?: string
  start_time: string
  end_time: string
  status: 'holding' | 'booked'
  label: string
  expires_at?: string
}

interface NotionTimePickerProps {
  date: string
  startTime: string
  endTime: string
  onChange: (start: string, end: string) => void
  disabledSlots?: OccupiedSlot[]
}

// Danh sách các mốc giờ từ 08:00 đến 23:00
const TIME_SLOTS = [
  '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
  '14:00', '15:00', '16:00', '17:00', '18:00', '19:00',
  '20:00', '21:00', '22:00', '23:00'
]

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function minutesToTime(m: number): string {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

export const NotionTimePicker: React.FC<NotionTimePickerProps> = ({
  date,
  startTime,
  endTime,
  onChange,
  disabledSlots = []
}) => {
  const startMins = timeToMinutes(startTime)
  const endMins = timeToMinutes(endTime)
  const durationHours = Math.max(1, Math.round((endMins - startMins) / 60))

  // Tính giờ KTV đến setup (trước 90 phút)
  const setupStartMins = Math.max(timeToMinutes('07:00'), startMins - 90)
  const setupStartTime = minutesToTime(setupStartMins)

  // Kiểm tra 1 mốc giờ có trùng vào slot bận hoặc slot đang giữ chỗ không
  const getSlotOccupation = (slot: string): OccupiedSlot | undefined => {
    const slotM = timeToMinutes(slot)
    return disabledSlots.find((d) => {
      const sM = timeToMinutes(d.start_time)
      const eM = timeToMinutes(d.end_time)
      return slotM >= sM && slotM < eM
    })
  }

  // Quick preset durations (2h, 3h, 4h, 5h, 6h)
  const handleSelectDuration = (hours: number) => {
    let newEndMins = startMins + hours * 60
    if (newEndMins > timeToMinutes('23:00')) {
      newEndMins = timeToMinutes('23:00')
      const newStartMins = Math.max(timeToMinutes('08:00'), newEndMins - hours * 60)
      onChange(minutesToTime(newStartMins), minutesToTime(newEndMins))
    } else {
      onChange(startTime, minutesToTime(newEndMins))
    }
  }

  // Handle clicking on a time slot
  const handleSlotClick = (slot: string) => {
    const slotMins = timeToMinutes(slot)
    if (slotMins < startMins) {
      const newEnd = Math.min(timeToMinutes('23:00'), slotMins + durationHours * 60)
      onChange(slot, minutesToTime(newEnd))
    } else if (slotMins === startMins) {
      // Không đổi
    } else {
      const diffHours = (slotMins - startMins) / 60
      if (diffHours < 2) {
        const newEnd = Math.min(timeToMinutes('23:00'), startMins + 120)
        onChange(startTime, minutesToTime(newEnd))
      } else {
        onChange(startTime, slot)
      }
    }
  }

  // Vị trí % trên thanh timeline từ 08:00 (480m) đến 23:00 (1380m) -> 900m
  const baseStart = 8 * 60
  const baseTotal = 15 * 60

  const activeLeftPercent = Math.max(0, Math.min(100, ((startMins - baseStart) / baseTotal) * 100))
  const activeWidthPercent = Math.max(2, Math.min(100 - activeLeftPercent, ((endMins - startMins) / baseTotal) * 100))

  const setupLeftPercent = Math.max(0, Math.min(100, ((setupStartMins - baseStart) / baseTotal) * 100))
  const setupWidthPercent = Math.max(0, Math.min(100 - setupLeftPercent, ((startMins - setupStartMins) / baseTotal) * 100))

  const formattedDate = useMemo(() => {
    if (!date) return ''
    const d = new Date(date)
    return d.toLocaleDateString('vi-VN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }, [date])

  return (
    <div className="bg-white rounded-3xl p-5 md:p-6 border border-gray-100 shadow-[0_4px_25px_rgba(0,0,0,0.03)] font-body">
      {/* Header Calendar View */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-5 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-purple-50 text-purple-600 font-bold text-xs">
              <span className="material-symbols-outlined text-[16px]">calendar_month</span>
            </span>
            <h3 className="text-base font-bold text-gray-900 capitalize">{formattedDate}</h3>
          </div>
          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            Kéo hoặc chọn mốc giờ để đặt khung thời gian chụp (Tối thiểu 2 tiếng)
          </p>
        </div>

        {/* Nút chọn nhanh thời lượng */}
        <div className="flex items-center gap-1.5 bg-gray-50 p-1.5 rounded-2xl border border-gray-100">
          <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider px-2">Thời lượng:</span>
          {[2, 3, 4, 5, 6].map((h) => {
            const isSelected = durationHours === h
            return (
              <button
                key={h}
                type="button"
                onClick={() => handleSelectDuration(h)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border-0 ${
                  isSelected
                    ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-[0_2px_8px_rgba(168,85,247,0.35)] scale-105'
                    : 'bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-100 shadow-sm'
                }`}
              >
                {h}h
              </button>
            )
          })}
        </div>
      </div>

      {/* Thông số khung giờ đã chọn */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-5">
        {/* Setup Buffer */}
        <div className="bg-amber-50/80 border border-amber-200/60 rounded-2xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-lg">build</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Setup máy trước 90p</div>
            <div className="text-sm font-black text-amber-900 font-mono">
              {setupStartTime} - {startTime}
            </div>
            <div className="text-[10px] text-amber-700/80">KTV có mặt (Miễn phí)</div>
          </div>
        </div>

        {/* Khung giờ chụp chính */}
        <div className="bg-purple-50/80 border border-purple-200/70 rounded-2xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <span className="material-symbols-outlined text-lg">photo_camera</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-purple-800 uppercase tracking-wider">Khung giờ chụp chính</div>
            <div className="text-sm font-black text-purple-950 font-mono">
              {startTime} - {endTime}
            </div>
            <div className="text-[10px] text-purple-700 font-bold">{durationHours} tiếng chụp không giới hạn</div>
          </div>
        </div>

        {/* Đơn giá giờ */}
        <div className="bg-emerald-50/80 border border-emerald-200/60 rounded-2xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-lg">payments</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Phí thuê buồng chụp</div>
            <div className="text-sm font-black text-emerald-950 font-mono">
              {(durationHours * 1200000).toLocaleString('vi-VN')} đ
            </div>
            <div className="text-[10px] text-emerald-700">1.200.000 đ / giờ x {durationHours}h</div>
          </div>
        </div>
      </div>

      {/* CHÚ THÍCH TRẠNG THÁI MÀU SẮC (LEGEND) */}
      <div className="flex flex-wrap items-center gap-4 py-2.5 px-3 bg-gray-50/80 rounded-2xl border border-gray-100 text-xs mb-3">
        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Trạng thái:</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
          <span className="text-gray-600">Còn trống (Đặt ngay)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
          <span className="text-amber-800 font-medium">Đang giữ chỗ 15p (Đang quét MoMo)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-gray-400"></span>
          <span className="text-gray-500 font-medium">Đã chốt lịch (Kín chỗ)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
          <span className="text-purple-700 font-bold">Khung giờ bạn đang chọn</span>
        </div>
      </div>

      {/* Notion-style Interactive Timeline Grid */}
      <div className="mt-4 mb-2">
        <div className="flex justify-between items-center text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">
          <span>08:00 (Sáng)</span>
          <span>12:00 (Trưa)</span>
          <span>17:00 (Chiều)</span>
          <span>23:00 (Đêm)</span>
        </div>

        {/* Trục thời gian visual */}
        <div className="relative h-16 bg-gray-50 rounded-2xl border border-gray-200/70 p-1.5 overflow-hidden select-none">
          {/* Lưới vạch chia giờ */}
          <div className="absolute inset-0 flex justify-between px-3 pointer-events-none">
            {TIME_SLOTS.map((slot, idx) => (
              <div key={slot} className="relative h-full flex flex-col items-center">
                <div className={`w-[1px] h-full ${idx % 3 === 0 ? 'bg-gray-300' : 'bg-gray-200/60'}`} />
              </div>
            ))}
          </div>

          {/* Render các dải Slot đã có người đặt hoặc đang giữ chỗ */}
          {disabledSlots.map((d, index) => {
            const occStartM = timeToMinutes(d.start_time)
            const occEndM = timeToMinutes(d.end_time)
            const occLeft = Math.max(0, Math.min(100, ((occStartM - baseStart) / baseTotal) * 100))
            const occWidth = Math.max(2, Math.min(100 - occLeft, ((occEndM - occStartM) / baseTotal) * 100))

            const isHolding = d.status === 'holding'

            return (
              <div
                key={index}
                className={`absolute top-1.5 bottom-1.5 rounded-xl border flex items-center justify-center overflow-hidden z-5 ${
                  isHolding
                    ? 'bg-amber-100/90 border-amber-300 text-amber-900 border-dashed animate-pulse'
                    : 'bg-gray-200/90 border-gray-300 text-gray-700 opacity-90'
                }`}
                style={{
                  left: `${occLeft}%`,
                  width: `${occWidth}%`,
                }}
                title={`${d.label}: ${d.start_time} - ${d.end_time}`}
              >
                <span className="text-[10px] font-bold whitespace-nowrap px-1">
                  {isHolding ? '⏳ Giữ chỗ 15p' : '🔒 Đã kín'}
                </span>
              </div>
            )
          })}

          {/* Dải Buffer Setup (Màu vàng) */}
          <div
            className="absolute top-1.5 bottom-1.5 bg-amber-200/80 border border-amber-300/80 rounded-xl transition-all duration-300 flex items-center justify-center overflow-hidden z-10"
            style={{
              left: `${setupLeftPercent}%`,
              width: `${setupWidthPercent}%`,
            }}
            title={`Setup KTV: ${setupStartTime} - ${startTime}`}
          >
            <span className="text-[10px] font-bold text-amber-800 whitespace-nowrap px-1 hidden md:inline">
              Setup 90p
            </span>
          </div>

          {/* Dải Giờ Chụp Đang Chọn (Màu tím Y2K Gradient phong cách Notion) */}
          <div
            className="absolute top-1 bottom-1 bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 rounded-xl shadow-[0_4px_16px_rgba(219,39,119,0.35)] transition-all duration-300 flex items-center justify-between px-3 text-white z-20"
            style={{
              left: `${activeLeftPercent}%`,
              width: `${activeWidthPercent}%`,
            }}
          >
            <div className="flex items-center gap-1.5 overflow-hidden">
              <span className="material-symbols-outlined text-[15px] animate-bounce">camera</span>
              <span className="text-xs font-black font-mono tracking-tight whitespace-nowrap">
                {startTime} - {endTime} ({durationHours}h)
              </span>
            </div>
            <div className="w-1.5 h-6 bg-white/40 rounded-full shrink-0" />
          </div>
        </div>

        {/* Nút bấm slot giờ bên dưới để chọn chính xác */}
        <div className="grid grid-cols-4 sm:grid-cols-8 md:grid-cols-16 gap-1 mt-3">
          {TIME_SLOTS.map((slot) => {
            const slotM = timeToMinutes(slot)
            const isStart = slot === startTime
            const isEnd = slot === endTime
            const isInRange = slotM >= startMins && slotM <= endMins
            const isSetup = slotM >= setupStartMins && slotM < startMins

            const occ = getSlotOccupation(slot)
            const isBooked = occ?.status === 'booked'
            const isHolding = occ?.status === 'holding'
            const isDisabled = isBooked || isHolding

            return (
              <button
                key={slot}
                type="button"
                disabled={isDisabled}
                onClick={() => !isDisabled && handleSlotClick(slot)}
                className={`py-1.5 rounded-xl text-[11px] font-bold font-mono transition-all cursor-pointer border ${
                  isStart || isEnd
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm scale-105 z-30'
                    : isInRange
                    ? 'bg-purple-100 text-purple-900 border-purple-200'
                    : isSetup
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : isHolding
                    ? 'bg-amber-100 text-amber-900 border-amber-300 cursor-not-allowed opacity-85'
                    : isBooked
                    ? 'bg-gray-100 text-gray-400 border-gray-200 line-through cursor-not-allowed opacity-60'
                    : 'bg-white text-gray-600 border-gray-100 hover:bg-gray-50 hover:text-gray-900'
                }`}
                title={
                  isHolding
                    ? `⏳ Đang giữ chỗ trong 15 phút (khách đang thanh toán MoMo). Sẽ nhả nếu quá hạn!`
                    : isBooked
                    ? `🔒 Khung giờ đã được chốt đặt`
                    : `Chọn mốc ${slot}`
                }
              >
                {slot}
              </button>
            )
          })}
        </div>
      </div>

      {/* Điều chỉnh mốc giờ bắt đầu & kết thúc thủ công */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 mt-2 border-t border-gray-100 text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-500 font-medium">Bắt đầu chụp:</span>
            <select
              value={startTime}
              onChange={(e) => {
                const newStart = e.target.value
                const newStartM = timeToMinutes(newStart)
                const currentEndM = timeToMinutes(endTime)
                if (currentEndM <= newStartM) {
                  onChange(newStart, minutesToTime(Math.min(timeToMinutes('23:00'), newStartM + 120)))
                } else {
                  onChange(newStart, endTime)
                }
              }}
              className="bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold font-mono text-gray-800 focus:outline-none focus:border-purple-500"
            >
              {TIME_SLOTS.slice(0, -2).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-gray-500 font-medium">Kết thúc:</span>
            <select
              value={endTime}
              onChange={(e) => {
                const newEnd = e.target.value
                const newEndM = timeToMinutes(newEnd)
                const currentStartM = timeToMinutes(startTime)
                if (newEndM - currentStartM < 120) {
                  onChange(minutesToTime(Math.max(timeToMinutes('08:00'), newEndM - 120)), newEnd)
                } else {
                  onChange(startTime, newEnd)
                }
              }}
              className="bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold font-mono text-gray-800 focus:outline-none focus:border-purple-500"
            >
              {TIME_SLOTS.slice(2).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-gray-400 text-[11px] italic">
          * Đã bao gồm 90 phút setup trước tiệc & 30 phút dọn dẹp sau tiệc
        </div>
      </div>
    </div>
  )
}
export default NotionTimePicker
