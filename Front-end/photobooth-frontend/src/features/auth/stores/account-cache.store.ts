import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { authApi } from '@/features/auth/api/auth.api'
import { subscriptionApi, type MySubscriptionOverview } from '@/features/subscription/api/subscription.api'
import type { CustomerProfile } from '@/shared/types/auth.types'
import {
  ACCOUNT_CACHE_CONFIG,
  isCacheFresh,
  isCachedPeriodExpired,
} from '@/shared/config/account-cache.config'
import { useAuthStore } from '../../../shared/stores/auth.store'

interface AccountCacheState {
  /** Gắn cache theo accountId để tự động cô lập giữa các tài khoản đăng nhập */
  accountId: string | null
  profile: CustomerProfile | null
  profileFetchedAt: number | null
  subscriptionOverview: MySubscriptionOverview | null
  subscriptionFetchedAt: number | null
}

interface AccountCacheActions {
  /** Tải thông tin gói thành viên dùng Cache + Deduplication (chỉ gọi API khi chưa có hoặc hết TTL) */
  ensureSubscription: (accountId: string, options?: { force?: boolean }) => Promise<MySubscriptionOverview | null>
  /** Tải thông tin hồ sơ dùng Cache + Deduplication */
  ensureProfile: (accountId: string, options?: { force?: boolean }) => Promise<CustomerProfile | null>
  /** Cập nhật trực tiếp snapshot gói vào cache sau khi thanh toán/hủy/khôi phục */
  setSubscriptionOverview: (accountId: string, overview: MySubscriptionOverview | null) => void
  /** Cập nhật trực tiếp snapshot hồ sơ vào cache sau khi user chỉnh sửa profile */
  setProfile: (accountId: string, profile: CustomerProfile | null) => void
  /** Đánh dấu cache gói cần làm mới (hoặc fetch lại ngay) sau các thao tác thay đổi quyền */
  invalidateSubscription: (accountId?: string | null) => Promise<MySubscriptionOverview | null>
  /** Xóa toàn bộ cache khi đăng xuất hoặc đổi tài khoản */
  clearAccountCache: () => void
}

type AccountCacheStore = AccountCacheState & AccountCacheActions

// In-flight request deduplication: nếu nhiều component mount cùng lúc chỉ bắn 1 HTTP request duy nhất
let inflightSubPromise: Promise<MySubscriptionOverview | null> | null = null
let inflightProfilePromise: Promise<CustomerProfile | null> | null = null

export const useAccountCacheStore = create<AccountCacheStore>()(
  persist(
    (set, get) => ({
      accountId: null,
      profile: null,
      profileFetchedAt: null,
      subscriptionOverview: null,
      subscriptionFetchedAt: null,

      setSubscriptionOverview: (accountId, overview) => {
        set({
          accountId,
          subscriptionOverview: overview,
          subscriptionFetchedAt: Date.now(),
        })
      },

      setProfile: (accountId, profile) => {
        set({
          accountId,
          profile,
          profileFetchedAt: Date.now(),
        })
      },

      clearAccountCache: () => {
        inflightSubPromise = null
        inflightProfilePromise = null
        set({
          accountId: null,
          profile: null,
          profileFetchedAt: null,
          subscriptionOverview: null,
          subscriptionFetchedAt: null,
        })
      },

      ensureSubscription: async (accountId, options) => {
        if (!accountId) return null
        const force = Boolean(options?.force)
        const state = get()

        // Nếu đổi sang tài khoản khác thì xóa dữ liệu cũ ngay lập tức
        if (state.accountId && state.accountId !== accountId) {
          get().clearAccountCache()
        }

        const current = get()
        const sameAccount = current.accountId === accountId
        const cachedSub = sameAccount ? current.subscriptionOverview : null
        const activePeriodEnd = cachedSub?.active_subscription?.current_period_end
        const expiredLocally = isCachedPeriodExpired(activePeriodEnd)

        // Cache Hit và còn trong TTL -> không cần gọi API lại khi chuyển trang
        if (
          !force &&
          sameAccount &&
          cachedSub &&
          !expiredLocally &&
          isCacheFresh(current.subscriptionFetchedAt, ACCOUNT_CACHE_CONFIG.subscriptionTtlMs)
        ) {
          return cachedSub
        }

        const fetchLatest = async () => {
          if (inflightSubPromise) return inflightSubPromise
          inflightSubPromise = subscriptionApi
            .getMyOverview()
            .then((overview) => {
              set({
                accountId,
                subscriptionOverview: overview,
                subscriptionFetchedAt: Date.now(),
              })
              return overview
            })
            .catch(() => get().subscriptionOverview)
            .finally(() => {
              inflightSubPromise = null
            })
          return inflightSubPromise
        }

        // Stale-While-Revalidate: nếu đã có cache cũ -> trả về ngay để UI không bị giật/load lại,
        // đồng thời âm thầm cập nhật ở nền
        if (!force && ACCOUNT_CACHE_CONFIG.staleWhileRevalidate && cachedSub && !expiredLocally) {
          void fetchLatest()
          return cachedSub
        }

        return fetchLatest()
      },

      ensureProfile: async (accountId, options) => {
        if (!accountId) return null
        const force = Boolean(options?.force)
        const state = get()

        if (state.accountId && state.accountId !== accountId) {
          get().clearAccountCache()
        }

        const current = get()
        const sameAccount = current.accountId === accountId
        const cachedProfile = sameAccount ? current.profile : null

        if (
          !force &&
          sameAccount &&
          cachedProfile &&
          isCacheFresh(current.profileFetchedAt, ACCOUNT_CACHE_CONFIG.profileTtlMs)
        ) {
          return cachedProfile
        }

        const fetchLatest = async () => {
          if (inflightProfilePromise) return inflightProfilePromise
          inflightProfilePromise = authApi
            .getMyProfile()
            .then((profile) => {
              set({
                accountId,
                profile,
                profileFetchedAt: Date.now(),
              })
              const authUser = useAuthStore.getState().user
              if (authUser && profile.image && authUser.avatarUrl !== profile.image) {
                useAuthStore.getState().setUser({ ...authUser, avatarUrl: profile.image })
              }
              return profile
            })
            .catch(() => get().profile)
            .finally(() => {
              inflightProfilePromise = null
            })
          return inflightProfilePromise
        }

        if (!force && ACCOUNT_CACHE_CONFIG.staleWhileRevalidate && cachedProfile) {
          void fetchLatest()
          return cachedProfile
        }

        return fetchLatest()
      },

      invalidateSubscription: async (targetAccountId) => {
        const accId = targetAccountId || get().accountId || useAuthStore.getState().user?.id
        set({ subscriptionFetchedAt: null })
        if (!accId) return null
        return get().ensureSubscription(String(accId), { force: true })
      },
    }),
    {
      name: ACCOUNT_CACHE_CONFIG.storageKey,
      version: ACCOUNT_CACHE_CONFIG.version,
      partialize: (state) => ({
        accountId: state.accountId,
        profile: state.profile,
        profileFetchedAt: state.profileFetchedAt,
        subscriptionOverview: state.subscriptionOverview,
        subscriptionFetchedAt: state.subscriptionFetchedAt,
      }),
    },
  ),
)
