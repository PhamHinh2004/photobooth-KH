import axiosInstance from '../../../shared/api/axios';
import type { FrameAspectRatio } from '@/shared/types/frame-aspect-ratio';

export type { FrameAspectRatio };

export interface SlotConfig {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutConfig {
  canvas_width: number;
  canvas_height: number;
  slots: SlotConfig[];
}

export interface AdminFrameItem {
  id: string;
  name: string;
  image_url: string;
  thumbnail_url?: string;
  width: number;
  height: number;
  aspect_ratio?: FrameAspectRatio | string | null;
  session_type_supported: 'single' | 'group' | 'both';
  layout_config: LayoutConfig;
  rating: number;
  rating_count: number;
  is_active: boolean;
  is_booking_only?: boolean;
  required_tier?: 'free' | 'plus' | 'pro';
  sort_order: number;
  usage_count: number;
  type_style_id?: string | null;
  type_style?: {
    id: string;
    name: string;
    description?: string;
    is_active: boolean;
  } | null;
  created_by?: {
    id: string;
    full_name?: string;
    username?: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface AdminFrameQueryParams {
  search?: string;
  typeStyleId?: string;
  sessionType?: 'single' | 'group' | 'both';
  requiredTier?: 'free' | 'plus' | 'pro';
  aspectRatio?: FrameAspectRatio | string;
  isActive?: boolean | string;
  isBookingOnly?: boolean | string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'usage_count' | 'rating' | 'sort_order' | 'name';
  sortOrder?: 'ASC' | 'DESC' | 'asc' | 'desc';
}

export interface AdminFrameListResponse {
  items: AdminFrameItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminFrameStats {
  totalFrames: number;
  activeFrames: number;
  inactiveFrames: number;
  totalUsage: number;
  avgRating: number;
  topFrames: AdminFrameItem[];
}

export interface UpdateFramePayload {
  name?: string;
  aspect_ratio?: FrameAspectRatio | string;
  session_type_supported?: 'single' | 'group' | 'both';
  required_tier?: 'free' | 'plus' | 'pro';
  sort_order?: number;
  is_active?: boolean;
  is_booking_only?: boolean;
  type_style_id?: string | null;
  layout_config?: string | LayoutConfig;
}

export const framesAdminApi = {
  getFrames: async (params?: AdminFrameQueryParams): Promise<AdminFrameListResponse> => {
    const { data } = await axiosInstance.get('/frames/admin', { params });
    return data;
  },

  getStats: async (): Promise<AdminFrameStats> => {
    const { data } = await axiosInstance.get('/frames/admin/stats');
    return data;
  },

  getFrame: async (id: string): Promise<AdminFrameItem> => {
    const { data } = await axiosInstance.get(`/frames/${id}`);
    return data;
  },

  createFrame: async (formData: FormData): Promise<AdminFrameItem> => {
    const { data } = await axiosInstance.post('/frames', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  updateFrame: async (id: string, payload: UpdateFramePayload | FormData): Promise<AdminFrameItem> => {
    const isFormData = payload instanceof FormData;
    const { data } = await axiosInstance.patch(`/frames/${id}`, payload, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : { 'Content-Type': 'application/json' },
    });
    return data;
  },

  updateFrameLayout: async (id: string, layoutConfig: LayoutConfig): Promise<AdminFrameItem> => {
    const { data } = await axiosInstance.patch(`/frames/${id}/layout`, {
      layout_config: layoutConfig,
    });
    return data;
  },

  duplicateFrame: async (id: string): Promise<AdminFrameItem> => {
    const { data } = await axiosInstance.post(`/frames/${id}/duplicate`);
    return data;
  },

  deleteFrame: async (id: string): Promise<{ message: string }> => {
    const { data } = await axiosInstance.delete(`/frames/${id}`);
    return data;
  },
};

