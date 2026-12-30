import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Calendar, Camera, Clock, CreditCard, Lock, Sparkles, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatCurrency, isEnglishLang } from '@/shared/i18n/backend-i18n'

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
  hourlyRate?: number
  setupMinutes?: number
  cleanupMinutes?: number
  minDurationHours?: number
  holdDurationMinutes?: number
}

// Danh sách các mốc giờ từ 08:00 đến 23:00
const TIME_SLOTS = [
  '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
  '14:00', '15:00', '16:00', '17:00', '18:00', '19:00',
  '20:00', '21:00', '22:00', '23:00',
]

const AXIS_LABELS = [
  { time: '08:00', label: '08:00' },
  { time: '11:00', label: '11:00' },
  { time: '14:00', label: '14:00' },
  { time: '17:00', label: '17:00' },
  { time: '20:00', label: '20:00' },
  { time: '23:00', label: '23:00' },
]

const DEFAULT_HOURLY_RATE = 1200000
const DEFAULT_SETUP_MINUTES = 90
const DEFAULT_CLEANUP_MINUTES = 30
const DEFAULT_MIN_DURATION_HOURS = 2
const DEFAULT_HOLD_MINUTES = 15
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
  hourlyRate = DEFAULT_HOURLY_RATE,
  setupMinutes = DEFAULT_SETUP_MINUTES,
  cleanupMinutes = DEFAULT_CLEANUP_MINUTES,
  minDurationHours = DEFAULT_MIN_DURATION_HOURS,
  holdDurationMinutes = DEFAULT_HOLD_MINUTES,
}) => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const minDurationMinutes = Math.max(60, minDurationHours * 60)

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
  const setupStartMins = Math.max(0, startMins - setupMinutes)
  const setupStartTime = minutesToTime(setupStartMins)
  const cleanupEndMins = Math.min(24 * 60, endMins + cleanupMinutes)
  const cleanupEndTime = minutesToTime(cleanupEndMins)

  // Chuẩn hóa danh sách khoảng bị chiếm (kèm blocked buffer)
  const normalizedOccupied = useMemo(() => {
    return disabledSlots.map((slot) => {
      const eventStartM = timeToMinutes(slot.start_time)
      const eventEndM = timeToMinutes(slot.end_time)
      const blockedStartM = slot.blocked_start_time
        ? timeToMinutes(slot.blocked_start_time)
        : Math.max(0, eventStartM - setupMinutes)
      const blockedEndM = slot.blocked_end_time
        ? timeToMinutes(slot.blocked_end_time)
        : Math.min(24 * 60, eventEndM + cleanupMinutes)

      return {
        ...slot,
        eventStartM,
        eventEndM,
        blockedStartM,
        blockedEndM,
      }
    })
  }, [disabledSlots, setupMinutes, cleanupMinutes])

  const findConflictForRange = useCallback(
    (candidateStartM: number, candidateEndM: number) => {
      const newBlockedStart = candidateStartM - setupMinutes
      const newBlockedEnd = candidateEndM + cleanupMinutes
      return normalizedOccupied.find(
        (occ) => newBlockedStart < occ.blockedEndM && newBlockedEnd > occ.blockedStartM,
      )
    },
    [normalizedOccupied, setupMinutes, cleanupMinutes],
  )

  const currentConflict = useMemo(
    () => findConflictForRange(startMins, endMins),
    [findConflictForRange, startMins, endMins],
  )

  const conflictMessage = currentConflict
    ? t('bookingFull.timePicker.conflictMsg', {
        start: startTime,
        end: endTime,
        setup: setupStartTime,
        cleanup: cleanupEndTime,
        statusLabel:
          currentConflict.status === 'holding'
            ? t('bookingFull.timePicker.statusHolding', { hold: holdDurationMinutes })
            : t('bookingFull.timePicker.statusBooked'),
        occStart: currentConflict.start_time,
        occEnd: currentConflict.end_time,
      })
    : null

  const hasConflict = Boolean(currentConflict)
  const onConflictChangeRef = useRef(onConflictChange)
  useEffect(() => {
    onConflictChangeRef.current = onConflictChange
  }, [onConflictChange])

  useEffect(() => {
    onConflictChangeRef.current?.(hasConflict, conflictMessage)
  }, [hasConflict, conflictMessage])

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

  const suggestedSlot = (() => {
    if (!currentConflict) return null
    const durationM = Math.max(minDurationMinutes, endMins - startMins)
    for (let s = DAY_START_MINUTES; s + durationM <= DAY_END_MINUTES; s += 60) {
      if (!findConflictForRange(s, s + durationM)) {
        return { start: minutesToTime(s), end: minutesToTime(s + durationM) }
      }
    }
    return null
  })()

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
      if (diffMins < minDurationMinutes) {
        const newEnd = Math.min(DAY_END_MINUTES, startMins + minDurationMinutes)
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
  const activeWidthPercent = Math.max(3, activeRightPercent - activeLeftPercent)

  const setupLeftPercent = toPct(setupStartMins)
  const setupWidthPercent = Math.max(0, activeLeftPercent - setupLeftPercent)

  const cleanupLeftPercent = activeRightPercent
  const cleanupRightPercent = toPct(cleanupEndMins)
  const cleanupWidthPercent = Math.max(0, cleanupRightPercent - cleanupLeftPercent)

  const floatingCenterPercent = Math.max(12, Math.min(88, activeLeftPercent + activeWidthPercent / 2))

  const formattedDate = useMemo(() => {
    if (!date) return ''
    const d = new Date(`${date}T00:00:00+07:00`)
    return d.toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'vi-VN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }, [date, i18n.language])

  return (
    <div className="bg-slate-50/70 rounded-2xl p-4 md:p-5 border border-slate-200/80 font-body">
      {/* Header Calendar View */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-purple-100 text-purple-700">
              <Calendar className="w-4 h-4" />
            </span>
            <h3 className="text-sm md:text-base font-bold text-slate-900 capitalize">{formattedDate}</h3>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                isRealtimeConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
              title={
                isRealtimeConnected
                  ? t('bookingFull.timePicker.wsConnectedTitle')
                  : t('bookingFull.timePicker.wsConnectingTitle')
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isRealtimeConnected ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'
                }`}
              />
              {isRealtimeConnected ? t('bookingFull.timePicker.liveSync') : t('bookingFull.timePicker.connecting')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('bookingFull.timePicker.subtitle', { minHours: minDurationHours })}
          </p>
        </div>

        {/* Nút chọn nhanh thời lượng */}
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs shrink-0">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-2">{t('bookingFull.timePicker.durationLabel')}</span>
          {[1, 2, 3, 4, 5, 6]
            .filter((h) => h >= minDurationHours)
            .map((h) => {
              const isSelected = durationHours === h
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleSelectDuration(h)}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                    isSelected
                      ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-sm'
                      : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {h}h
                </button>
              )
            })}
        </div>
      </div>

      {/* 3 Thẻ thông số khung giờ đã chọn */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-4">
        {/* Setup & Cleanup Buffer */}
        <div className="bg-white border border-amber-200/80 rounded-2xl p-3.5 flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">{t('bookingFull.timePicker.setupCardTitle')}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold font-mono text-amber-950">
              <span className="bg-amber-100/80 px-1.5 py-0.5 rounded whitespace-nowrap">
                {setupStartTime}–{startTime}
              </span>
              <span className="text-amber-500">&amp;</span>
              <span className="bg-amber-100/80 px-1.5 py-0.5 rounded whitespace-nowrap">
                {endTime}–{cleanupEndTime}
              </span>
            </div>
            <div className="text-[11px] text-amber-700/90 mt-1 whitespace-nowrap">
              {t('bookingFull.timePicker.setupCardNote', { setup: setupMinutes, cleanup: cleanupMinutes })}
            </div>
          </div>
        </div>

        {/* Khung giờ chụp chính */}
        <div
          className={`bg-white rounded-2xl p-3.5 flex items-start gap-3 border min-w-0 ${
            currentConflict ? 'bg-rose-50/40 border-rose-300' : 'border-purple-200/80'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs ${
              currentConflict ? 'bg-rose-600' : 'bg-gradient-to-br from-purple-600 to-pink-600'
            }`}
          >
            {currentConflict ? <AlertTriangle className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className={`text-[11px] font-bold uppercase tracking-wider ${
                currentConflict ? 'text-rose-700' : 'text-purple-700'
              }`}
            >
              {currentConflict ? t('bookingFull.timePicker.mainSlotConflict') : t('bookingFull.timePicker.mainSlotTitle')}
            </div>
            <div
              className={`text-base font-black font-mono mt-0.5 whitespace-nowrap ${
                currentConflict ? 'text-rose-900' : 'text-slate-900'
              }`}
            >
              {startTime} – {endTime}
            </div>
            <div
              className={`text-[11px] font-semibold mt-0.5 ${
                currentConflict ? 'text-rose-600' : 'text-purple-600'
              }`}
            >
              {t('bookingFull.timePicker.unlimitedHours', { hours: durationHours })}
            </div>
          </div>
        </div>

        {/* Đơn giá giờ */}
        <div className="bg-white border border-emerald-200/80 rounded-2xl p-3.5 flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">{t('bookingFull.timePicker.rentalCardTitle')}</div>
            <div className="text-base font-black text-emerald-950 font-mono mt-0.5 whitespace-nowrap">
              {formatCurrency(durationHours * hourlyRate, isEn)}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5 whitespace-nowrap">
              {t('bookingFull.timePicker.hourlyFormula', {
                rate: formatCurrency(hourlyRate, isEn),
                hours: durationHours,
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Danh sách các khung giờ đã có người đặt trong ngày */}
      {normalizedOccupied.length > 0 && (
        <div className="mb-4 p-3.5 rounded-2xl bg-white border border-slate-200/80">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Clock className="w-3.5 h-3.5 text-rose-500" />
              <span>{t('bookingFull.timePicker.occupiedHeader', { count: normalizedOccupied.length })}</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {t('bookingFull.timePicker.occupiedNote', { setup: setupMinutes, cleanup: cleanupMinutes })}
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
                    {occ.start_time} – {occ.end_time}
                  </span>
                  <span className="text-[10px] opacity-75 font-mono">
                    {t('bookingFull.timePicker.lockedRange', { start: bStart, end: bEnd })}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      isHolding ? 'bg-amber-200/70 text-amber-900' : 'bg-rose-200/70 text-rose-900'
                    }`}
                  >
                    {isHolding ? t('bookingFull.timePicker.holdingBadge', { countdown: countdown ? ` ${countdown}` : '' }) : t('bookingFull.timePicker.bookedBadge')}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Banner cảnh báo xung đột & gợi ý giờ trống */}
      {currentConflict && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{t('bookingFull.timePicker.conflictBannerTitle')}</div>
              <div className="mt-0.5 leading-relaxed">{conflictMessage}</div>
            </div>
          </div>
          {suggestedSlot && (
            <button
              type="button"
              onClick={() => onChange(suggestedSlot.start, suggestedSlot.end)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer border-0 shadow-sm transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('bookingFull.timePicker.suggestSlotBtn', { start: suggestedSlot.start, end: suggestedSlot.end })}</span>
            </button>
          )}
        </div>
      )}

      {/* CHÚ THÍCH TRẠNG THÁI MÀU SẮC (LEGEND) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 px-3.5 bg-white rounded-xl border border-slate-200/80 text-xs mb-4">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('bookingFull.timePicker.legendLabel')}</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-slate-600">{t('bookingFull.timePicker.legendAvailable')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span className="text-amber-800 font-medium">{t('bookingFull.timePicker.legendHolding', { hold: holdDurationMinutes })}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          <span className="text-rose-800 font-medium">{t('bookingFull.timePicker.legendBooked')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 border border-amber-400" />
          <span className="text-slate-600">{t('bookingFull.timePicker.legendBuffer', { setup: setupMinutes, cleanup: cleanupMinutes })}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
          <span className="text-purple-700 font-bold">{t('bookingFull.timePicker.legendSelected')}</span>
        </div>
      </div>

      {/* Notion-style Interactive Timeline Grid (cùng 1 hệ tọa độ %) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 md:p-4">
        {/* Callout badge nổi phía trên thanh timeline để không bao giờ bị cắt chữ */}
        <div className="relative h-7 mb-1.5 hidden sm:block">
          <div
            className={`absolute top-0 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold font-mono whitespace-nowrap shadow-xs border transition-all duration-300 ${
              currentConflict
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
            style={{ left: `${floatingCenterPercent}%` }}
          >
            <Camera className="w-3 h-3" />
            <span>
              {t('bookingFull.timePicker.floatingPill', { start: startTime, end: endTime, hours: durationHours })}
            </span>
          </div>
        </div>

        {/* Nhãn mốc trục thời gian đặt đúng tọa độ % */}
        <div className="relative h-5 text-[10px] font-bold font-mono text-slate-400 mb-1">
          {AXIS_LABELS.map((item, idx) => {
            const pct = toPct(timeToMinutes(item.time))
            const alignClass =
              idx === 0
                ? 'translate-x-0'
                : idx === AXIS_LABELS.length - 1
                  ? '-translate-x-full'
                  : '-translate-x-1/2'
            return (
              <span
                key={item.time}
                className={`absolute top-0 whitespace-nowrap ${alignClass}`}
                style={{ left: `${pct}%` }}
              >
                {item.label}
              </span>
            )
          })}
        </div>

        {/* Trục thời gian visual */}
        <div className="relative h-14 bg-slate-50 rounded-xl border border-slate-200/90 overflow-hidden select-none">
          {/* Vạch chia từng giờ đúng tọa độ % */}
          <div className="absolute inset-0 pointer-events-none">
            {TIME_SLOTS.slice(1, -1).map((slot, idx) => {
              const pct = toPct(timeToMinutes(slot))
              const isMajor = (idx + 1) % 3 === 0
              return (
                <div
                  key={slot}
                  className={`absolute top-0 bottom-0 w-px ${
                    isMajor ? 'bg-slate-300/90' : 'bg-slate-200/70'
                  }`}
                  style={{ left: `${pct}%` }}
                />
              )
            })}
          </div>

          {/* Render các dải Slot đã có người đặt hoặc đang giữ chỗ */}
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
                <div
                  className="absolute top-2 bottom-2 rounded-md bg-slate-200/80 border border-dashed border-slate-300 z-[4]"
                  style={{ left: `${bufLeft}%`, width: `${bufWidth}%` }}
                  title={t('bookingFull.timePicker.bufferTitle', { start: d.blocked_start_time || minutesToTime(d.blockedStartM), end: d.blocked_end_time || minutesToTime(d.blockedEndM) })}
                />
                <div
                  className={`absolute top-1.5 bottom-1.5 rounded-lg border flex items-center justify-center overflow-hidden z-[6] px-1 ${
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
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold font-mono whitespace-nowrap truncate">
                    {isHolding ? <Clock className="w-2.5 h-2.5 shrink-0" /> : <Lock className="w-2.5 h-2.5 shrink-0" />}
                    {occWidth >= 12 && (
                      <span>
                        {d.start_time}–{d.end_time}
                        {countdown ? ` (${countdown})` : ''}
                      </span>
                    )}
                  </span>
                </div>
              </React.Fragment>
            )
          })}

          {/* Dải Buffer Setup trước 90p */}
          {setupWidthPercent > 0 && (
            <div
              className="absolute top-1.5 bottom-1.5 bg-amber-200/85 border border-amber-300 rounded-l-lg transition-all duration-300 flex items-center justify-center overflow-hidden z-10"
              style={{
                left: `${setupLeftPercent}%`,
                width: `${setupWidthPercent}%`,
              }}
              title={t('bookingFull.timePicker.setupTitle', { start: setupStartTime, end: startTime })}
            >
              {setupWidthPercent >= 8 && (
                <span className="text-[10px] font-bold text-amber-900 whitespace-nowrap px-1 hidden md:inline">
                  Setup
                </span>
              )}
            </div>
          )}

          {/* Dải Buffer Dọn dẹp sau 30p */}
          {cleanupWidthPercent > 0 && (
            <div
              className="absolute top-1.5 bottom-1.5 bg-amber-200/70 border border-amber-300 rounded-r-lg transition-all duration-300 flex items-center justify-center overflow-hidden z-10"
              style={{
                left: `${cleanupLeftPercent}%`,
                width: `${cleanupWidthPercent}%`,
              }}
              title={t('bookingFull.timePicker.cleanupTitle', { start: endTime, end: cleanupEndTime })}
            />
          )}

          {/* Dải Giờ Chụp Đang Chọn */}
          <div
            className={`absolute top-1 bottom-1 rounded-lg transition-all duration-300 flex items-center justify-center px-2 text-white z-20 overflow-hidden ${
              currentConflict
                ? 'bg-gradient-to-r from-rose-600 to-red-600 shadow-md ring-2 ring-rose-300'
                : 'bg-gradient-to-r from-purple-600 via-pink-600 to-rose-500 shadow-md'
            }`}
            style={{
              left: `${activeLeftPercent}%`,
              width: `${activeWidthPercent}%`,
            }}
          >
            <div className="flex items-center gap-1 min-w-0">
              {currentConflict ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Camera className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="text-[11px] font-black font-mono tracking-tight whitespace-nowrap">
                {activeWidthPercent >= 22
                  ? `${startTime} – ${endTime} (${durationHours}h)`
                  : `${durationHours}h`}
              </span>
            </div>
          </div>
        </div>

        {/* Lưới 8 cột x 2 hàng cân đối để chọn chính xác mốc giờ */}
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-4">
          {TIME_SLOTS.map((slot) => {
            const slotM = timeToMinutes(slot)
            const isStart = slot === startTime
            const isEnd = slot === endTime
            const isInRange = slotM > startMins && slotM < endMins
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
                className={`relative min-h-[42px] py-1.5 px-1 rounded-xl text-xs font-bold font-mono transition-all duration-150 border flex flex-col items-center justify-center leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                  isBooked
                    ? 'bg-rose-50 text-rose-400 border-rose-200 line-through cursor-not-allowed'
                    : isHolding
                    ? 'bg-amber-50 text-amber-800 border-amber-300 cursor-not-allowed'
                    : isBufferBlocked
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : isStart || isEnd
                    ? currentConflict
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm cursor-pointer'
                      : 'bg-purple-600 text-white border-purple-600 shadow-sm cursor-pointer'
                    : isInRange
                    ? currentConflict
                      ? 'bg-rose-100 text-rose-900 border-rose-300 cursor-pointer'
                      : 'bg-purple-100 text-purple-900 border-purple-200 cursor-pointer'
                    : isSetupOrCleanup
                    ? 'bg-amber-50/90 text-amber-800 border-amber-200 hover:border-amber-300 cursor-pointer'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 cursor-pointer'
                }`}
                title={
                  isHolding
                    ? t('bookingFull.timePicker.slotHoldingTitle', { start: occupation?.occ.start_time, end: occupation?.occ.end_time })
                    : isBooked
                    ? t('bookingFull.timePicker.slotBookedTitle', { start: occupation?.occ.start_time, end: occupation?.occ.end_time })
                    : isBufferBlocked
                    ? t('bookingFull.timePicker.slotBufferTitle', { start: occupation?.occ.start_time, end: occupation?.occ.end_time })
                    : t('bookingFull.timePicker.slotSelectTitle', { slot })
                }
              >
                <span>{slot}</span>
                {(isStart || isEnd) && (
                  <span className="text-[9px] font-sans font-semibold opacity-90 uppercase tracking-tight">
                    {isStart ? t('bookingFull.timePicker.startShort') : t('bookingFull.timePicker.endShort')}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Điều chỉnh mốc giờ bắt đầu & kết thúc thủ công */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <span className="text-slate-600 font-semibold">{t('bookingFull.timePicker.startLabel')}</span>
              <select
                value={startTime}
                onChange={(e) => {
                  const newStart = e.target.value
                  const newStartM = timeToMinutes(newStart)
                  const currentEndM = timeToMinutes(endTime)
                  if (currentEndM - newStartM < minDurationMinutes) {
                    onChange(newStart, minutesToTime(Math.min(DAY_END_MINUTES, newStartM + minDurationMinutes)))
                  } else {
                    onChange(newStart, endTime)
                  }
                }}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold font-mono text-slate-800 focus:outline-none focus:border-purple-500"
              >
                {TIME_SLOTS.slice(0, -Math.max(1, minDurationHours)).map((slotTime) => {
                  const occ = getSlotOccupation(slotTime)
                  return (
                    <option key={slotTime} value={slotTime} disabled={Boolean(occ)}>
                      {slotTime} {occ ? (occ.occ.status === 'holding' ? t('bookingFull.timePicker.optHolding') : occ.kind === 'buffer' ? t('bookingFull.timePicker.optBuffer') : t('bookingFull.timePicker.optBooked')) : ''}
                    </option>
                  )
                })}
              </select>
            </label>

            <label className="flex items-center gap-2">
              <span className="text-slate-600 font-semibold">{t('bookingFull.timePicker.endLabel')}</span>
              <select
                value={endTime}
                onChange={(e) => {
                  const newEnd = e.target.value
                  const newEndM = timeToMinutes(newEnd)
                  const currentStartM = timeToMinutes(startTime)
                  if (newEndM - currentStartM < minDurationMinutes) {
                    onChange(minutesToTime(Math.max(DAY_START_MINUTES, newEndM - minDurationMinutes)), newEnd)
                  } else {
                    onChange(startTime, newEnd)
                  }
                }}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold font-mono text-slate-800 focus:outline-none focus:border-purple-500"
              >
                {TIME_SLOTS.slice(Math.max(1, minDurationHours)).map((slotTime) => {
                  const tM = timeToMinutes(slotTime)
                  const hasRangeConflict =
                    tM > startMins && Boolean(findConflictForRange(startMins, tM))
                  return (
                    <option key={slotTime} value={slotTime} disabled={hasRangeConflict}>
                      {slotTime} {hasRangeConflict ? t('bookingFull.timePicker.optConflict') : ''}
                    </option>
                  )
                })}
              </select>
            </label>
          </div>

          <div className="text-slate-500 text-[11px]">
            {t('bookingFull.timePicker.footerNote', { setup: setupMinutes, cleanup: cleanupMinutes })}
          </div>
        </div>
      </div>
    </div>
  )
}
export default NotionTimePicker
