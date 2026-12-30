export interface AccountCachePolicy {
  /** Key lưu trữ persisted trong localStorage */
  readonly storageKey: string
  /** Phiên bản schema cache để tự động reset khi cấu trúc dữ liệu thay đổi */
  readonly version: number
  /** Thời gian cache gói thành viên (Plus/Pro) được coi là còn mới (mặc định 5 phút) */
  readonly subscriptionTtlMs: number
  /** Thời gian cache hồ sơ tài khoản được coi là còn mới (mặc định 10 phút) */
  readonly profileTtlMs: number
  /** Bật cơ chế Stale-While-Revalidate: hiển thị ngay cache cũ và âm thầm làm mới nền khi quá TTL */
  readonly staleWhileRevalidate: boolean
}

export const ACCOUNT_CACHE_CONFIG: AccountCachePolicy = {
  storageKey: 'kh-booth-account-cache',
  version: 1,
  subscriptionTtlMs: 5 * 60 * 1000, // 5 phút
  profileTtlMs: 10 * 60 * 1000, // 10 phút
  staleWhileRevalidate: true,
}

/**
 * Kiểm tra mốc cache còn trong ngưỡng tươi (fresh) theo TTL cấu hình hay chưa
 */
export function isCacheFresh(fetchedAt: number | null | undefined, ttlMs: number): boolean {
  if (!fetchedAt) return false
  return Date.now() - fetchedAt < ttlMs
}

/**
 * Kiểm tra gói thuê bao đang cache có bị quá hạn đồng hồ máy khách hay chưa
 */
export function isCachedPeriodExpired(periodEnd?: string | null): boolean {
  if (!periodEnd) return false
  const endMs = new Date(periodEnd).getTime()
  return Number.isFinite(endMs) && endMs <= Date.now()
}
