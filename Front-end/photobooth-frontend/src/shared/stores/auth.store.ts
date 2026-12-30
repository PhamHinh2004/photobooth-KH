import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/shared/types/auth.types'
import { ACCOUNT_CACHE_CONFIG } from '@/shared/config/account-cache.config'

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
}

interface AuthActions {
  setAuth: (user: User, token: string) => void
  setUser: (user: User) => void
  logout: () => void
}

type AuthStore = AuthState & AuthActions

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      // Initial state
      user: null,
      token: null,
      isAuthenticated: false,

      // Actions
      setAuth: (user, token) =>
        set({
          user,
          token,
          isAuthenticated: true,
        }),

      setUser: (user) =>
        set({ user }),

      logout: () => {
        try {
          localStorage.removeItem(ACCOUNT_CACHE_CONFIG.storageKey)
        } catch {
          // ignore storage errors
        }
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        })
      },
    }),
    {
      name: 'photobooth-auth', // key trong localStorage
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
)
