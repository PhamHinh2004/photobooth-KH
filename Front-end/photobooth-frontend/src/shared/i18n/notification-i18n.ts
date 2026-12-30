import type { TFunction } from 'i18next'
import { NotificationType, type NotificationItem } from '@/shared/types/notification.types'
import { localizeBookingEventType } from './backend-i18n'

export function formatNotificationRelativeTime(
  dateStr: string,
  t: TFunction,
  isEn: boolean,
): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHour = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHour / 24)

  if (diffSec < 45) return t('notifications.timeJustNow')
  if (diffMin < 60) return t('notifications.timeMinutesAgo', { count: diffMin })
  if (diffHour < 24) return t('notifications.timeHoursAgo', { count: diffHour })
  if (diffDay === 1) return t('notifications.timeYesterday')
  if (diffDay < 7) return t('notifications.timeDaysAgo', { count: diffDay })
  if (diffDay < 30) return t('notifications.timeWeeksAgo', { count: Math.floor(diffDay / 7) })
  return date.toLocaleDateString(isEn ? 'en-US' : 'vi-VN', { day: '2-digit', month: '2-digit' })
}

function translateKnownVietnamesePatterns(raw: string, type: string): string {
  const text = raw.trim()
  if (!text) return text

  // 1. Google Drive / Album Ready (Group room)
  const driveRoomMatch = text.match(
    /^Toàn bộ (\d+) file đã được lưu lên Google Drive \(tự động xóa sau (\d+) ngày vào ([^)]+)\)\./i,
  )
  if (driveRoomMatch) {
    const [, files, days, expireDate] = driveRoomMatch
    return `All ${files} files have been saved to Google Drive (auto-deleted after ${days} days on ${expireDate}). Check Gmail or click here to open now!`
  }

  // 2. Google Drive / Album Ready (Event booking)
  const driveEventMatch = text.match(
    /^Toàn bộ (\d+) file ảnh\/video sự kiện đã được tải lên Google Drive \(lưu trữ đến ([^)]+)\)\.?/i,
  )
  if (driveEventMatch) {
    const [, files, expireDate] = driveEventMatch
    return `All ${files} event photo/video files have been uploaded to Google Drive (stored until ${expireDate}).`
  }

  // 3. Room Media Ready (R2 / Storage folder)
  const roomMediaMatch = text.match(
    /^Tất cả ảnh \((\d+)\), video hậu trường và gif đã được tải lên thư mục lưu trữ\.[\s\S]*?hết hạn ngày ([^)]+)\)/i,
  )
  if (roomMediaMatch) {
    const [, photoCount, expireDate] = roomMediaMatch
    return `All photos (${photoCount}), behind-the-scenes video, and GIF are uploaded. Note: the folder is kept for 7 days (expires ${expireDate}) — click to download now!`
  }

  // 4. Album Expiring / Failed
  if (text.includes('sẽ bị xóa sau 2 ngày nữa')) {
    return 'Your group photo folder on Google Drive will be deleted in 2 days. Download your photos and videos now!'
  }
  if (text.includes('Không thể đồng bộ lên Google Drive lúc này')) {
    return 'Could not sync to Google Drive right now. You can click Retry or download photos directly from the website.'
  }

  // 5. Group Room Events
  if (type === NotificationType.ROOM_PARTICIPANT_JOINED || text === 'đã tham gia phòng chụp của bạn') {
    return 'joined your photobooth room'
  }
  if (
    type === NotificationType.ROOM_COUNTDOWN_STARTED ||
    text.includes('Host đã bắt đầu phiên chụp ảnh')
  ) {
    return 'Host has started the photo session — get ready to strike a pose!'
  }

  // 6. Social Interactions
  if (type === NotificationType.POST_LIKED || text === 'đã thích bài viết của bạn') {
    return 'liked your post'
  }
  if (type === NotificationType.POST_REPOSTED || text === 'đã đăng lại bài viết của bạn') {
    return 'reposted your post'
  }
  const commentLikedQuote = text.match(/^đã thích bình luận của bạn:\s*"([\s\S]+)"$/i)
  if (commentLikedQuote) {
    return `liked your comment: "${commentLikedQuote[1]}"`
  }
  if (type === NotificationType.COMMENT_LIKED || text === 'đã thích bình luận của bạn') {
    return 'liked your comment'
  }
  if (text.endsWith('đã bình luận về bài viết của bạn')) {
    return 'commented on your post'
  }
  if (text.endsWith('đã trả lời bình luận của bạn')) {
    return 'replied to your comment'
  }

  // 7. Trending & Milestones
  const trendingMatch = text.match(/đạt\s+(.+?)\s+với\s+(\d+)\s+điểm tương tác/i)
  if (trendingMatch) {
    const rankDisplay = trendingMatch[1].replace(/^Hạng\s+/i, 'Rank ')
    return `Congrats! Your post reached ${rankDisplay} with ${trendingMatch[2]} engagement points. Click to view your performance report!`
  }
  const milestoneMatch = text.match(/chạm mốc\s+(\d+)\s+lượt xem/i)
  if (milestoneMatch) {
    return `Awesome! Your post just hit ${milestoneMatch[1]} views. The community loves your content — keep shining! ✨`
  }
  const rankUpMatch = text.match(/bứt phá từ\s+(.+?)\s+lên\s+(.+?)\s+trên Bảng xếp hạng/i)
  if (rankUpMatch) {
    return `Awesome! Your post climbed from ${rankUpMatch[1]} to ${rankUpMatch[2]} on the Trending Leaderboard!`
  }
  const rankDecreasedStillTop = text.match(/tụt từ\s+([^\s]+)\s+xuống\s+([^\s]+)\s+do các bài viết khác/i)
  if (rankDecreasedStillTop) {
    return `Your post moved down from ${rankDecreasedStillTop[1]} to ${rankDecreasedStillTop[2]} as other posts gained more engagement. Keep interacting to climb back up!`
  }
  const rankDecreasedDropped = text.match(/rớt khỏi Top 10 xu hướng \(trước đó là ([^)]+)\)/i)
  if (rankDecreasedDropped) {
    return `Your post dropped out of the Top 10 Trending leaderboard (previously ${rankDecreasedDropped[1]}). Share and interact more to reclaim your spot!`
  }
  const rankDownMatch = text.match(/từ\s+(.+?)\s+xuống\s+(.+?)\s+trên Bảng xếp hạng/i)
  if (rankDownMatch) {
    return `Your post moved from ${rankDownMatch[1]} to ${rankDownMatch[2]} on the Trending Leaderboard.`
  }

  // 8. Frames
  const frameReleased = text.match(/^Khung ảnh mới "([^"]+)" vừa chính thức ra mắt!/i)
  if (frameReleased) {
    return `New frame "${frameReleased[1]}" just launched! Click here to shoot solo with it now.`
  }
  const frameActivated = text.match(/^Khung ảnh "([^"]+)" đã được mở lại!/i)
  if (frameActivated) {
    return `Frame "${frameActivated[1]}" is back online! Click here to shoot solo with it now.`
  }
  const frameDeactivated = text.match(/^Khung ảnh "([^"]+)" hiện đang tạm thời được đóng để bảo trì/i)
  if (frameDeactivated) {
    return `Frame "${frameDeactivated[1]}" is temporarily paused for maintenance.`
  }

  // 9. Event Bookings
  const bookingConfirmed = text.match(/^Đơn đặt lịch chụp \[([^\]]+)\] vào ngày ([^\s]+) đã được thanh toán/i)
  if (bookingConfirmed) {
    const evName = localizeBookingEventType(bookingConfirmed[1], true)
    return `Your [${evName}] photobooth booking on ${bookingConfirmed[2]} has been paid via SePay / VietQR and confirmed.`
  }
  const bookingCancelled = text.match(/^Lịch chụp \[([^\]]+)\] đã bị hủy\./i)
  if (bookingCancelled) {
    const evName = localizeBookingEventType(bookingCancelled[1], true)
    const refundPct = text.match(/(\d+)%/)
    return refundPct
      ? `Your [${evName}] booking was cancelled. Refund eligibility: ${refundPct[1]}%.`
      : `Your [${evName}] booking has been cancelled.`
  }
  const bookingExpired = text.match(/^Đơn giữ chỗ \[([^\]]+)\] đã quá 15 phút/i)
  if (bookingExpired) {
    const evName = localizeBookingEventType(bookingExpired[1], true)
    return `Your [${evName}] reservation expired after 15 minutes without payment. The time slot has been released.`
  }
  const bookingRefunded = text.match(/^Yêu cầu hoàn trả ([^\s]+) cho đơn \[([^\]]+)\]/i)
  if (bookingRefunded) {
    const amountEn = bookingRefunded[1].replace(/đ$/i, ' VND')
    const evName = localizeBookingEventType(bookingRefunded[2], true)
    return `Your refund of ${amountEn} for [${evName}] has been processed.`
  }
  const bookingReminder24h = text.match(/^Buổi chụp Photobooth \[([^\]]+)\] của bạn sẽ diễn ra lúc ([^\s]+) tại (.+?)\.\s*Đội ngũ chúng tôi/i)
  if (bookingReminder24h) {
    const evName = localizeBookingEventType(bookingReminder24h[1], true)
    return `Your [${evName}] photobooth session starts at ${bookingReminder24h[2]} at ${bookingReminder24h[3]}. Our team will arrive 30 minutes early for equipment setup.`
  }
  if (type === NotificationType.BOOKING_PRESTART_REMINDER && text.includes('Sắp tới giờ chụp')) {
    return 'Reminder: Your photobooth event session is about to begin!'
  }

  // 10. Subscriptions
  const subActivated = text.match(/mở khóa toàn bộ đặc quyền hạng ([A-Z]+) đến hết ngày ([^.\s]+)/i)
  if (subActivated) {
    return `Your account has unlocked all ${subActivated[1].toUpperCase()} perks through ${subActivated[2]}.`
  }
  const subCancelled = text.match(/sử dụng đầy đủ đặc quyền hạng ([A-Z]+) cho đến hết ngày ([^.\s]+)/i)
  if (subCancelled) {
    return `You will keep full ${subCancelled[1].toUpperCase()} perks until ${subCancelled[2]}.`
  }
  const subExpiring = text.match(/Gói thành viên của bạn sẽ hết hạn vào ngày ([^.\s]+)/i)
  if (subExpiring) {
    return `Your membership expires on ${subExpiring[1]}. Renew early to stack your remaining days!`
  }
  if (text.includes('chuyển về hạng Free')) {
    return 'Your account has returned to the Free tier. Renew anytime to unlock exclusive frames again.'
  }

  // 11. Support / Misc
  if (text.includes('Khách hàng đang chờ Admin tiếp nhận')) {
    return 'A customer is waiting for an Admin to join the support chat.'
  }
  if (type === NotificationType.GIFT_READY && text.includes('Quà tặng')) {
    return 'Your photo gift is ready to view!'
  }

  // Fallback to original message (e.g. custom admin announcement or user chat snippet)
  return text
}

export function localizeNotificationMessage(item: NotificationItem, isEn: boolean): string {
  const raw = item.message || item.title || ''
  if (!isEn) return raw
  return translateKnownVietnamesePatterns(raw, item.type)
}
