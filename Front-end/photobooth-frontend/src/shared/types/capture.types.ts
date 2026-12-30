import type { FrameAspectRatio } from './frame-aspect-ratio'

export type { FrameAspectRatio }

// Types cho Photos module
export interface LayoutSlot {
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutConfig {
  canvas_width: number
  canvas_height: number
  slots: LayoutSlot[]
}

export interface FrameTypeStyle {
  id: string
  name: string
  description?: string | null
  is_active?: boolean
  sort_order?: number
}

export interface Frame {
  id: string
  name: string
  image_url: string
  thumbnail_url: string
  aspect_ratio: FrameAspectRatio | string
  session_type_supported: string
  required_tier?: 'free' | 'plus' | 'pro'
  can_use?: boolean
  is_locked?: boolean
  layout_config: LayoutConfig
  sort_order: number
  is_active: boolean
  is_booking_only?: boolean
  type_style_id?: string | null
  type_style?: FrameTypeStyle | null
  category?: string
  tags?: string[]
  rating?: number
  rating_count?: number
}

export interface PhotoRecord {
  id: string
  customer_id?: string
  account_id?: string
  booking_id?: string | null
  frame_id: string | null
  media_type: string
  session_type: string
  original_file_url: string
  processed_file_url: string | null
  thumbnail_url: string | null
  status: string
  share_token: string
  download_count: number
  created_at: string
}

export interface RecordingRecord {
  id: string
  file_url: string | null
  thumbnail_url: string | null
  status: string
}

export interface GifRecord {
  id: string
  gif_type: string
  image_url: string
}

export type CaptureStep = 
  | 'package-select'
  | 'frame-select'
  | 'capturing'
  | 'review'
  | 'filter'
  | 'result'

export interface PackageOption {
  id: string
  title: string
  subtitle: string
  slotsCount: number
  shotsCount: number
  dimensions: string
  icon: string
  category: 'strip' | 'grid' | 'large'
  orientation?: string
  isPopular?: boolean
}

export interface FilterPreset {
  id: string
  name: string
  description: string
  cssFilter: string
  brightness: number
  contrast: number
  saturate: number
  sepia: number
  hueRotate: number
}

export interface PhotoSticker {
  id: string
  src: string
  label: string
  x: number
  y: number
  size: number
  rotation: number
  outlineColor: string
  outlineWidth: number
  type?: 'text'
  fontFamily?: string
  fontWeight?: number
  textColor?: string
}

export interface PhotoEditorDraft {
  selectedFilter: FilterPreset
  skinRetouchStrength?: number
  backgroundRemovedPhotos: (string | null)[]
  slotBackgrounds: string[]
  slotBackgroundImages: (string | null)[]
  backgroundColor: string
  stickers: PhotoSticker[]
  textSticker: string
  textColor: string
  selectedFont: string
  fontWeight: number
  customPreview: string | null
  customOutlineColor: string
  customOutlineWidth: number
  selectedStickerId: string | null
}
