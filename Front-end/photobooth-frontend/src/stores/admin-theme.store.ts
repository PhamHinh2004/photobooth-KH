import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type AdminThemeMode = 'daylight' | 'darkroom'

interface AdminThemeState {
  mode: AdminThemeMode
  setMode: (mode: AdminThemeMode) => void
  toggleMode: () => void
}

export const useAdminThemeStore = create<AdminThemeState>()(
  persist(
    (set, get) => ({
      mode: 'daylight',
      setMode: (mode) => set({ mode }),
      toggleMode: () =>
        set({ mode: get().mode === 'daylight' ? 'darkroom' : 'daylight' }),
    }),
    {
      name: 'kh-admin-theme-mode',
    },
  ),
)
