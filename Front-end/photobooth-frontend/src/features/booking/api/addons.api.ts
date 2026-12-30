import axiosInstance from '../../../shared/api/axios'

export type AddonCategory =
  | 'equipment'
  | 'design'
  | 'props'
  | 'digital'
  | 'premium'
  | 'base_pricing'
  | 'travel_fee'

export interface AddonItem {
  id: string
  code?: string | null
  name: string
  description: string | null
  price: number
  category: AddonCategory | string
  tag: string | null
  icon_url: string | null
  metadata?: Record<string, any> | null
  is_active: boolean
  is_free: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface CreateAddonPayload {
  code?: string
  name: string
  description?: string
  price?: number
  category?: AddonCategory | string
  tag?: string
  icon_url?: string
  metadata?: Record<string, any>
  is_active?: boolean
  is_free?: boolean
  sort_order?: number
}

export type UpdateAddonPayload = Partial<CreateAddonPayload>

export interface QueryAddonParams {
  category?: string
  is_active?: string
  search?: string
}

export const addonsApi = {
  getPublicAddons: async (): Promise<AddonItem[]> => {
    const res = await axiosInstance.get<AddonItem[]>('/addons')
    return res.data
  },

  getAdminAddons: async (params?: QueryAddonParams): Promise<AddonItem[]> => {
    const res = await axiosInstance.get<AddonItem[]>('/addons/admin/all', { params })
    return res.data
  },

  createAddon: async (payload: CreateAddonPayload): Promise<AddonItem> => {
    const res = await axiosInstance.post<AddonItem>('/addons/admin', payload)
    return res.data
  },

  updateAddon: async (id: string, payload: UpdateAddonPayload): Promise<AddonItem> => {
    const res = await axiosInstance.patch<AddonItem>(`/addons/admin/${id}`, payload)
    return res.data
  },

  deleteAddon: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    const res = await axiosInstance.delete<{ deleted: boolean; id: string }>(`/addons/admin/${id}`)
    return res.data
  },
}
