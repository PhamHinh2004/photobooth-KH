export interface BookingCaptureWindowResult {
  opensAt: Date;
  closesAt: Date;
  earlyMinutes: number;
  graceAfterEndMinutes: number;
  isBeforeWindow: boolean;
  isAfterWindow: boolean;
  isWithinWindow: boolean;
  msUntilOpen: number;
  reason: string | null;
}

export function getBookingCaptureEarlyMinutes(configured?: unknown): number {
  const n = Number(configured);
  return Number.isFinite(n) && n >= 0 ? n : 15;
}

export function getBookingCaptureGraceMinutes(configured?: unknown): number {
  const n = Number(configured);
  return Number.isFinite(n) && n >= 0 ? n : 15;
}

function formatDateTimeVN(date: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour12: false,
  }).format(date);
}

export function evaluateBookingCaptureWindow(
  booking: { start_at: Date | string; end_at: Date | string },
  now: Date = new Date(),
  earlyMinutes = 15,
  graceAfterEndMinutes = 15,
): BookingCaptureWindowResult {
  const startAt = new Date(booking.start_at);
  const endAt = new Date(booking.end_at);
  const opensAt = new Date(startAt.getTime() - earlyMinutes * 60 * 1000);
  const closesAt = new Date(endAt.getTime() + graceAfterEndMinutes * 60 * 1000);

  const nowMs = now.getTime();
  const msUntilOpen = Math.max(0, opensAt.getTime() - nowMs);
  const isBeforeWindow = nowMs < opensAt.getTime();
  const isAfterWindow = nowMs > closesAt.getTime();
  const isWithinWindow = !isBeforeWindow && !isAfterWindow;

  let reason: string | null = null;
  if (isBeforeWindow) {
    reason = `Chưa đến giờ mở Booth. Chỉ được phép chụp trước giờ hẹn ${earlyMinutes} phút (mở từ ${formatDateTimeVN(opensAt)}).`;
  } else if (isAfterWindow) {
    reason = `Đã quá thời gian chụp của đơn đặt lịch (kết thúc lúc ${formatDateTimeVN(endAt)}).`;
  }

  return {
    opensAt,
    closesAt,
    earlyMinutes,
    graceAfterEndMinutes,
    isBeforeWindow,
    isAfterWindow,
    isWithinWindow,
    msUntilOpen,
    reason,
  };
}
