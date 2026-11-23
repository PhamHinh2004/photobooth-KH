import React, { useEffect, useMemo, useState } from 'react'

export interface OccupiedSlot {
  id?: string
  start_time: string
  end_time: string
  blocked_start_time?: string
  blocked_end_time?: string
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
  isRealtimeConnected?: boolean
  onConflictChange?: (hasConflict: boolean, conflictMessage: string | null) => void
}

// Danh sách các mốc giờ từ 08:00 đến 23:00
const TIME_SLOTS = [
  '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
  '14:00', '15:00', '16:00', '17:00', '18:00', '19:00',
  '20:00', '21:00', '22:00', '23:00'
]

const SETUP_MINUTES = 90
const CLEANUP_MINUTES = 30
const MIN_DURATION_MINUTES = 120
const DAY_START_MINUTES = 8 * 60
const DAY_END_MINUTES = 23 * 60

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function minutesToTime(m: number): string {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

function formatCountdown(expiresAt?: string, nowMs?: number): string | null {
  if (!expiresAt || !nowMs) return null
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000))
  const mm = String(Math.floor(diffSec / 60)).padStart(2, '0')
  const ss = String(diffSec % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

export const NotionTimePicker: React.FC<NotionTimePickerProps> = ({
  date,
  startTime,
  endTime,
  onChange,
  disabledSlots = [],
  isRealtimeConnected = false,
  onConflictChange,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const hasHoldingSlot = disabledSlots.some((s) => s.status === 'holding' && s.expires_at)
  useEffect(() => {
    if (!hasHoldingSlot) return
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasHoldingSlot])

  const startMins = timeToMinutes(startTime)
  const endMins = timeToMinutes(endTime)
  const durationHours = Math.max(1, Math.round((endMins - startMins) / 60))

  // Tính khoảng thời gian setup & dọn dẹp của đơn đang chọn
  const setupStartMins = Math.max(0, startMins - SETUP_MINUTES)
  const setupStartTime = minutesToTime(setupStartMins)
  const cleanupEndMins = Math.min(24 * 60, endMins + CLEANUP_MINUTES)
  const cleanupEndTime = minutesToTime(cleanupEndMins)

  // Chuẩn hóa danh sách khoảng bị chiếm (kèm blocked buffer)
  const normalizedOccupied = useMemo(() => {
    return disabledSlots.map((slot) => {
      const eventStartM = timeToMinutes(slot.start_time)
      const eventEndM = timeToMinutes(slot.end_time)
      const blockedStartM = slot.blocked_start_time
        ? timeToMinutes(slot.blocked_start_time)
        : Math.max(0, eventStartM - SETUP_MINUTES)
      const blockedEndM = slot.blocked_end_time
        ? timeToMinutes(slot.blocked_end_time)
        : Math.min(24 * 60, eventEndM + CLEANUP_MINUTES)

      return {
        ...slot,
        eventStartM,
        eventEndM,
        blockedStartM,
        blockedEndM,
      }
    })
  }, [disabledSlots])

  const findConflictForRange = (candidateStartM: number, candidateEndM: number) => {
    const newBlockedStart = candidateStartM - SETUP_MINUTES
    const newBlockedEnd = candidateEndM + CLEANUP_MINUTES
    return normalizedOccupied.find(
      (occ) => newBlockedStart < occ.blockedEndM && newBlockedEnd > occ.blockedStartM,
    )
  }

  const currentConflict = useMemo(
    () => findConflictForRange(startMins, endMins),
    [startMins, endMins, normalizedOccupied],
  )

  const conflictMessage = currentConflict
    ? `Khung giờ ${startTime} - ${endTime} (cần ${setupStartTime} - ${cleanupEndTime} cho Setup & Dọn dẹp) đang trùng với lịch ${
        currentConflict.status === 'holding' ? 'đang giữ chỗ 15p' : 'đã có khách đặt'
      } (${currentConflict.start_time} - ${currentConflict.end_time}).`
    : null

  useEffect(() => {
    onConflictChange?.(Boolean(currentConflict), conflictMessage)
  }, [Boolean(currentConflict), conflictMessage])

  const getSlotOccupation = (slot: string) => {
    const slotM = timeToMinutes(slot)
    const direct = normalizedOccupied.find(
      (d) => slotM >= d.eventStartM && slotM < d.eventEndM,
    )
    if (direct) return { occ: direct, kind: 'event' as const }

    const buffer = normalizedOccupied.find(
      (d) => slotM >= d.blockedStartM && slotM < d.blockedEndM,
    )
    if (buffer) return { occ: buffer, kind: 'buffer' as const }

    return null
  }

  const suggestedSlot = useMemo(() => {
    if (!currentConflict) return null
    const durationM = Math.max(MIN_DURATION_MINUTES, endMins - startMins)
    for (let s = DAY_START_MINUTES; s + durationM <= DAY_END_MINUTES; s += 60) {
      if (!findConflictForRange(s, s + durationM)) {
        return { start: minutesToTime(s), end: minutesToTime(s + durationM) }
      }
    }
    return null
  }, [currentConflict, startMins, endMins, normalizedOccupied])

  const handleSelectDuration = (hours: number) => {
    let newStartMins = startMins
    let newEndMins = newStartMins + hours * 60
    if (newEndMins > DAY_END_MINUTES) {
      newEndMins = DAY_END_MINUTES
      newStartMins = Math.max(DAY_START_MINUTES, newEndMins - hours * 60)
    }
    onChange(minutesToTime(newStartMins), minutesToTime(newEndMins))
  }

  const handleSlotClick = (slot: string) => {
    const slotMins = timeToMinutes(slot)
    if (slotMins < startMins) {
      const newEnd = Math.min(DAY_END_MINUTES, slotMins + durationHours * 60)
      onChange(slot, minutesToTime(newEnd))
    } else if (slotMins === startMins) {
      // Giữ nguyên
    } else {
      const diffMins = slotMins - startMins
      if (diffMins < MIN_DURATION_MINUTES) {
        const newEnd = Math.min(DAY_END_MINUTES, startMins + MIN_DURATION_MINUTES)
        onChange(startTime, minutesToTime(newEnd))
      } else {
        onChange(startTime, slot)
      }
    }
  }

  const baseStart = DAY_START_MINUTES
  const baseTotal = DAY_END_MINUTES - DAY_START_MINUTES

  const toPct = (mins: number) =>
    Math.max(0, Math.min(100, ((mins - baseStart) / baseTotal) * 100))

  const activeLeftPercent = toPct(startMins)
  const activeRightPercent = toPct(endMins)
  const activeWidthPercent = Math.max(2, activeRightPercent - activeLeftPercent)

  const setupLeftPercent = toPct(setupStartMins)
  const setupWidthPercent = Math.max(0, activeLeftPercent - setupLeftPercent)

  const cleanupLeftPercent = activeRightPercent
  const cleanupRightPercent = toPct(cleanupEndMins)
  const cleanupWidthPercent = Math.max(0, cleanupRightPercent - cleanupLeftPercent)

  const formattedDate = useMemo(() => {
    if (!date) return ''
    const d = new Date(`${date}T00:00:00+07:00`)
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
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-purple-50 text-purple-600 font-bold text-xs">
              <span className="material-symbols-outlined text-[16px]">calendar_month</span>
            </span>
            <h3 className="text-base font-bold text-gray-900 capitalize">{formattedDate}</h3>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                isRealtimeConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-50 text-gray-500 border-gray-200'
              }`}
              title={
                isRealtimeConnected
                  ? 'Đang kết nối WebSocket — cập nhật lịch bận theo thời gian thực'
                  : 'Đang kết nối lại máy chủ realtime...'
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isRealtimeConnected ? 'bg-emerald-500 animate-ping' : 'bg-gray-400'
                }`}
              />
              {isRealtimeConnected ? 'LIVE SYNC' : 'CONNECTING'}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            Chọn mốc giờ trống (tối thiểu 2 tiếng). Lịch bận của khách khác cập nhật tự động tức thì.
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
        {/* Setup & Cleanup Buffer */}
        <div className="bg-amber-50/80 border border-amber-200/60 rounded-2xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-lg">build</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Setup & Dọn dẹp</div>
            <div className="text-xs font-black text-amber-900 font-mono">
              {setupStartTime}-{startTime} & {endTime}-{cleanupEndTime}
            </div>
            <div className="text-[10px] text-amber-700/80">90p setup + 30p thu dọn (Miễn phí)</div>
          </div>
        </div>

        {/* Khung giờ chụp chính */}
        <div
          className={`rounded-2xl p-3 flex items-center gap-3 border ${
            currentConflict
              ? 'bg-rose-50 border-rose-300'
              : 'bg-purple-50/80 border-purple-200/70'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm ${
              currentConflict
                ? 'bg-rose-600'
                : 'bg-gradient-to-br from-purple-600 to-pink-500'
            }`}
          >
            <span className="material-symbols-outlined text-lg">
              {currentConflict ? 'event_busy' : 'photo_camera'}
            </span>
          </div>
          <div>
            <div
              className={`text-[11px] font-bold uppercase tracking-wider ${
                currentConflict ? 'text-rose-800' : 'text-purple-800'
              }`}
            >
              {currentConflict ? 'Khung giờ bị trùng' : 'Khung giờ chụp chính'}
            </div>
            <div
              className={`text-sm font-black font-mono ${
                currentConflict ? 'text-rose-950' : 'text-purple-950'
              }`}
            >
              {startTime} - {endTime}
            </div>
            <div
              className={`text-[10px] font-bold ${
                currentConflict ? 'text-rose-600' : 'text-purple-700'
              }`}
            >
              {durationHours} tiếng chụp không giới hạn
            </div>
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

      {/* Danh sách các khung giờ đã có người đặt trong ngày */}
      {normalizedOccupied.length > 0 && (
        <div className="mb-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="material-symbols-outlined text-sm text-rose-500">schedule</span>
              <span>Khung giờ đã có khách đặt trong ngày ({normalizedOccupied.length})</span>
            </div>
            <span className="text-[11px] text-slate-500">
              Đã bao gồm 90p setup trước & 30p dọn dẹp sau
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {normalizedOccupied.map((occ, idx) => {
              const isHolding = occ.status === 'holding'
              const countdown = isHolding ? formatCountdown(occ.expires_at, nowMs) : null
              const bStart = occ.blocked_start_time || minutesToTime(occ.blockedStartM)
              const bEnd = occ.blocked_end_time || minutesToTime(occ.blockedEndM)
              return (
                <div
                  key={occ.id || idx}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                    isHolding
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isHolding ? 'bg-amber-500 animate-pulse' : 'bg-rose-500'
                    }`}
                  />
                  <span className="font-mono font-bold">
                    {occ.start_time} - {occ.end_time}
                  </span>
                  <span className="text-[10px] opacity-75 font-mono">
                    (Khóa: {bStart}-{bEnd})
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      isHolding ? 'bg-amber-200/70 text-amber-900' : 'bg-rose-200/70 text-rose-900'
                    }`}
                  >
                    {isHolding ? `Giữ chỗ${countdown ? ` ${countdown}` : ''}` : 'Đã đặt'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Banner cảnh báo xung đột & gợi ý giờ trống */}
      {currentConflict && (
        <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <span className="material-symbols-outlined text-lg text-rose-600 shrink-0">warning</span>
            <div>
              <div className="font-bold">Khung giờ bạn chọn đang xung đột với lịch đã đặt</div>
              <div className="mt-0.5 leading-relaxed">{conflictMessage}</div>
            </div>
          </div>
          {suggestedSlot && (
            <button
              type="button"
              onClick={() => onChange(suggestedSlot.start, suggestedSlot.end)}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer border-0 shadow-sm transition-colors"
            >
              Chọn giờ trống: {suggestedSlot.start} - {suggestedSlot.end}
            </button>
          )}
        </div>
      )}

      {/* CHÚ THÍCH TRẠNG THÁI MÀU SẮC (LEGEND) */}
      <div className="flex flex-wrap items-center gap-4 py-2.5 px-3 bg-gray-50/80 rounded-2xl border border-gray-100 text-xs mb-3">
        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Trạng thái:</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
          <span className="text-gray-600">Còn trống (Đặt ngay)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
          <span className="text-amber-800 font-medium">Đang giữ chỗ 15p</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
          <span className="text-rose-800 font-medium">Đã chốt lịch (Kín chỗ)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 border border-slate-400"></span>
          <span className="text-gray-600">Setup / Dọn dẹp (khóa)</span>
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

          {/* Render các dải Slot đã có người đặt hoặc đang giữ chỗ (kèm vùng buffer khóa) */}
          {normalizedOccupied.map((d, index) => {
            const occLeft = toPct(d.eventStartM)
            const occRight = toPct(d.eventEndM)
            const occWidth = Math.max(2, occRight - occLeft)

            const bufLeft = toPct(d.blockedStartM)
            const bufRight = toPct(d.blockedEndM)
            const bufWidth = Math.max(2, bufRight - bufLeft)

            const isHolding = d.status === 'holding'
            const countdown = isHolding ? formatCountdown(d.expires_at, nowMs) : null

            return (
              <React.Fragment key={d.id || index}>
                {/* Vùng khóa setup/dọn dẹp của đơn khác */}
                <div
                  className="absolute top-2 bottom-2 rounded-lg bg-slate-200/80 border border-dashed border-slate-300 z-[4]"
                  style={{ left: `${bufLeft}%`, width: `${bufWidth}%` }}
                  title={`Khóa setup & dọn dẹp: ${d.blocked_start_time || minutesToTime(d.blockedStartM)} - ${d.blocked_end_time || minutesToTime(d.blockedEndM)}`}
                />
                {/* Vùng chụp chính của đơn khác */}
                <div
                  className={`absolute top-1.5 bottom-1.5 rounded-xl border flex items-center justify-center overflow-hidden z-[6] ${
                    isHolding
                      ? 'bg-amber-100/95 border-amber-400 text-amber-900 border-dashed'
                      : 'bg-rose-100/95 border-rose-300 text-rose-900'
                  }`}
                  style={{
                    left: `${occLeft}%`,
                    width: `${occWidth}%`,
                  }}
                  title={`${d.label}: ${d.start_time} - ${d.end_time}`}
                >
                  <span className="text-[10px] font-bold whitespace-nowrap px-1">
                    {isHolding
                      ? `⏳ ${d.start_time}-${d.end_time}${countdown ? ` (${countdown})` : ''}`
                      : `🔒 ${d.start_time}-${d.end_time}`}
                  </span>
                </div>
              </React.Fragment>
            )
          })}

          {/* Dải Buffer Setup trước 90p */}
          <div
            className="absolute top-1.5 bottom-1.5 bg-amber-200/80 border border-amber-300/80 rounded-l-xl transition-all duration-300 flex items-center justify-center overflow-hidden z-10"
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

          {/* Dải Buffer Dọn dẹp sau 30p */}
          <div
            className="absolute top-1.5 bottom-1.5 bg-amber-200/60 border border-amber-300/70 rounded-r-xl transition-all duration-300 flex items-center justify-center overflow-hidden z-10"
            style={{
              left: `${cleanupLeftPercent}%`,
              width: `${cleanupWidthPercent}%`,
            }}
            title={`Dọn dẹp: ${endTime} - ${cleanupEndTime}`}
          />

          {/* Dải Giờ Chụp Đang Chọn */}
          <div
            className={`absolute top-1 bottom-1 rounded-xl transition-all duration-300 flex items-center justify-between px-3 text-white z-20 ${
              currentConflict
                ? 'bg-gradient-to-r from-rose-600 to-red-600 shadow-[0_4px_16px_rgba(225,29,72,0.4)] ring-2 ring-rose-300'
                : 'bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 shadow-[0_4px_16px_rgba(219,39,119,0.35)]'
            }`}
            style={{
              left: `${activeLeftPercent}%`,
              width: `${activeWidthPercent}%`,
            }}
          >
            <div className="flex items-center gap-1.5 overflow-hidden">
              <span className="material-symbols-outlined text-[15px]">
                {currentConflict ? 'error' : 'camera'}
              </span>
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
            const isSetupOrCleanup =
              (slotM >= setupStartMins && slotM < startMins) ||
              (slotM > endMins && slotM <= cleanupEndMins)

            const occupation = getSlotOccupation(slot)
            const isBooked = occupation?.kind === 'event' && occupation.occ.status === 'booked'
            const isHolding = occupation?.kind === 'event' && occupation.occ.status === 'holding'
            const isBufferBlocked = occupation?.kind === 'buffer'
            const isDisabled = Boolean(occupation)

            return (
              <button
                key={slot}
                type="button"
                disabled={isDisabled}
                onClick={() => !isDisabled && handleSlotClick(slot)}
                className={`py-1.5 rounded-xl text-[11px] font-bold font-mono transition-all border ${
                  isBooked
                    ? 'bg-rose-100 text-rose-500 border-rose-200 line-through cursor-not-allowed'
                    : isHolding
                    ? 'bg-amber-100 text-amber-800 border-amber-300 cursor-not-allowed'
                    : isBufferBlocked
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : isStart || isEnd
                    ? currentConflict
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm cursor-pointer'
                      : 'bg-purple-600 text-white border-purple-600 shadow-sm scale-105 z-30 cursor-pointer'
                    : isInRange
                    ? currentConflict
                      ? 'bg-rose-100 text-rose-900 border-rose-300 cursor-pointer'
                      : 'bg-purple-100 text-purple-900 border-purple-200 cursor-pointer'
                    : isSetupOrCleanup
                    ? 'bg-amber-50 text-amber-800 border-amber-200 cursor-pointer'
                    : 'bg-white text-gray-600 border-gray-100 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 cursor-pointer'
                }`}
                title={
                  isHolding
                    ? `⏳ Đang giữ chỗ (${occupation?.occ.start_time} - ${occupation?.occ.end_time})`
                    : isBooked
                    ? `🔒 Đã có khách đặt (${occupation?.occ.start_time} - ${occupation?.occ.end_time})`
                    : isBufferBlocked
                    ? `🔧 Thời gian setup/dọn dẹp của đơn ${occupation?.occ.start_time} - ${occupation?.occ.end_time}`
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
                if (currentEndM - newStartM < MIN_DURATION_MINUTES) {
                  onChange(newStart, minutesToTime(Math.min(DAY_END_MINUTES, newStartM + MIN_DURATION_MINUTES)))
                } else {
                  onChange(newStart, endTime)
                }
              }}
              className="bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold font-mono text-gray-800 focus:outline-none focus:border-purple-500"
            >
              {TIME_SLOTS.slice(0, -2).map((t) => {
                const occ = getSlotOccupation(t)
                return (
                  <option key={t} value={t} disabled={Boolean(occ)}>
                    {t} {occ ? (occ.occ.status === 'holding' ? '(Giữ chỗ)' : occ.kind === 'buffer' ? '(Setup/Dọn)' : '(Đã đặt)') : ''}
                  </option>
                )
              })}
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
                if (newEndM - currentStartM < MIN_DURATION_MINUTES) {
                  onChange(minutesToTime(Math.max(DAY_START_MINUTES, newEndM - MIN_DURATION_MINUTES)), newEnd)
                } else {
                  onChange(startTime, newEnd)
                }
              }}
              className="bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold font-mono text-gray-800 focus:outline-none focus:border-purple-500"
            >
              {TIME_SLOTS.slice(2).map((t) => {
                const tM = timeToMinutes(t)
                const hasRangeConflict =
                  tM > startMins && Boolean(findConflictForRange(startMins, tM))
                return (
                  <option key={t} value={t} disabled={hasRangeConflict}>
                    {t} {hasRangeConflict ? '(Trùng lịch)' : ''}
                  </option>
                )
              })}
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
