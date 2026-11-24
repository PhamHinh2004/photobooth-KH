import React, { useEffect, useMemo, useState } from 'react'
import { Input, Modal, Select, Tag } from 'antd'
import { Check, Film, Layers, Lock, RefreshCw, Search, Sparkles } from 'lucide-react'
import { framesAdminApi, type AdminFrameItem } from '@/api/frames.admin.api'

interface BookingFramesModalProps {
  open: boolean
  initialSelectedIds: string[]
  saving: boolean
  onCancel: () => void
  onSave: (frameIds: string[]) => void
}

const ASPECT_RATIO_OPTIONS = [
  { label: 'Tất cả tỷ lệ', value: 'all' },
  { label: 'Dải 1x4', value: '1x4' },
  { label: 'Lưới 2x2', value: '2x2' },
  { label: 'Lưới 2x3', value: '2x3' },
  { label: 'Lưới 3x2', value: '3x2' },
  { label: 'Lưới 4x2', value: '4x2' },
  { label: 'Lưới 2x4', value: '2x4' },
]

export const BookingFramesModal: React.FC<BookingFramesModalProps> = ({
  open,
  initialSelectedIds,
  saving,
  onCancel,
  onSave,
}) => {
  const [frames, setFrames] = useState<AdminFrameItem[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [scopeFilter, setScopeFilter] = useState<'all' | 'booking_only' | 'public'>('all')
  const [aspectFilter, setAspectFilter] = useState<string>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>(() => initialSelectedIds)

  const loadFrames = async () => {
    try {
      setLoading(true)
      const res = await framesAdminApi.getFrames({
        page: 1,
        limit: 100,
        sortBy: 'created_at',
        sortOrder: 'DESC',
      })
      setFrames(res.items || [])
    } catch {
      setFrames([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    let active = true
    const fetchAll = async () => {
      try {
        setLoading(true)
        const res = await framesAdminApi.getFrames({
          page: 1,
          limit: 100,
          sortBy: 'created_at',
          sortOrder: 'DESC',
        })
        if (active) setFrames(res.items || [])
      } catch {
        if (active) setFrames([])
      } finally {
        if (active) setLoading(false)
      }
    }
    void fetchAll()
    return () => {
      active = false
    }
  }, [open])

  const filteredFrames = useMemo(() => {
    const q = search.trim().toLowerCase()
    return frames.filter((f) => {
      if (scopeFilter === 'booking_only' && !f.is_booking_only) return false
      if (scopeFilter === 'public' && f.is_booking_only) return false
      if (aspectFilter !== 'all' && f.aspect_ratio !== aspectFilter) return false
      if (q && !f.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [frames, search, scopeFilter, aspectFilter])

  const toggleFrame = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={920}
      centered
      destroyOnHidden
      title={
        <div className="flex items-center gap-3 py-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-fuchsia-600 text-white flex items-center justify-center shadow-sm">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="text-base font-bold text-gray-900">
              Chọn Frame cho ca Booking
            </div>
            <div className="text-xs font-normal text-gray-500">
              Có thể gắn cả frame công cộng lẫn frame thiết kế riêng cho sự kiện (ẩn khỏi khách ngoài).
            </div>
          </div>
        </div>
      }
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-gray-100">
          <div className="flex items-center gap-2 text-xs text-gray-600">
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-purple-100 text-purple-700 font-bold">
              {selectedIds.length}
            </span>
            <span>frame đang được chọn cho ca chụp này</span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-rose-600 hover:text-rose-700 font-semibold ml-2 cursor-pointer bg-transparent border-0"
              >
                Bỏ chọn tất cả
              </button>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => onSave(selectedIds)}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-rose-500 via-pink-600 to-purple-600 text-white text-xs font-bold shadow-md shadow-rose-500/20 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer border-0 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang lưu cấu hình...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Lưu {selectedIds.length} Frame vào Booking</span>
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pt-2">
        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2.5 bg-gray-50 p-3 rounded-xl border border-gray-200/80">
          <Input
            prefix={<Search className="w-3.5 h-3.5 text-gray-400 mr-1" />}
            placeholder="Tìm tên frame (vd: Wedding, Y2K, Minimal)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            className="flex-1 min-w-[200px] rounded-lg"
          />

          <div className="flex items-center bg-white p-1 rounded-lg border border-gray-200">
            {[
              { key: 'all', label: 'Tất cả' },
              { key: 'booking_only', label: 'Riêng Booking' },
              { key: 'public', label: 'Kho chung' },
            ].map((tab) => {
              const active = scopeFilter === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setScopeFilter(tab.key as any)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer border-0 ${
                    active
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-transparent text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <Select
            value={aspectFilter}
            onChange={setAspectFilter}
            options={ASPECT_RATIO_OPTIONS}
            className="w-36"
          />

          <button
            type="button"
            onClick={() => void loadFrames()}
            disabled={loading}
            title="Làm mới danh sách frame"
            className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Grid frames */}
        <div className="max-h-[56vh] overflow-y-auto pr-1">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-gray-200 overflow-hidden bg-white animate-pulse"
                >
                  <div className="h-44 bg-gray-200" />
                  <div className="p-3 space-y-2">
                    <div className="h-3.5 bg-gray-200 rounded w-3/4" />
                    <div className="h-3 bg-gray-100 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredFrames.length === 0 ? (
            <div className="py-14 text-center rounded-2xl border border-dashed border-gray-200 bg-gray-50/70">
              <Film className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <div className="text-sm font-semibold text-gray-700">
                Không tìm thấy mẫu frame phù hợp
              </div>
              <div className="text-xs text-gray-400 mt-1">
                Thử đổi từ khóa tìm kiếm hoặc chuyển bộ lọc nguồn frame.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filteredFrames.map((frame, index) => {
                const selectedIndex = selectedIds.indexOf(frame.id)
                const isSelected = selectedIndex !== -1
                const slotsCount = frame.layout_config?.slots?.length || 0

                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => toggleFrame(frame.id)}
                    style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
                    className={`animate-booth-card group relative text-left rounded-2xl overflow-hidden border-2 transition-all duration-200 cursor-pointer bg-white p-0 ${
                      isSelected
                        ? 'border-purple-600 shadow-lg shadow-purple-500/15 ring-2 ring-purple-400/30 -translate-y-0.5'
                        : 'border-gray-200 hover:border-purple-300 hover:shadow-md'
                    }`}
                  >
                    {/* Preview */}
                    <div className="relative h-44 bg-slate-900 p-2.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={frame.thumbnail_url || frame.image_url}
                        alt={frame.name}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      />

                      {/* Selection badge */}
                      <div
                        className={`absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-200 ${
                          isSelected
                            ? 'bg-purple-600 text-white scale-100 shadow-md'
                            : 'bg-black/50 text-white/70 border border-white/30 scale-90 group-hover:scale-100'
                        }`}
                      >
                        {isSelected ? `#${selectedIndex + 1}` : '+'}
                      </div>

                      {/* Badges */}
                      <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                        {frame.is_booking_only && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-600/90 text-white text-[10px] font-bold backdrop-blur-sm">
                            <Lock className="w-2.5 h-2.5" /> Riêng Booking
                          </span>
                        )}
                        {!frame.is_active && !frame.is_booking_only && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-700/90 text-slate-200 text-[10px] font-semibold">
                            Đang ẩn
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] text-slate-200">
                        <span className="px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm font-mono">
                          {frame.aspect_ratio || 'Custom'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm">
                          {slotsCount} ô ảnh
                        </span>
                      </div>
                    </div>

                    {/* Footer info */}
                    <div className="p-2.5">
                      <div className="text-xs font-bold text-gray-900 truncate" title={frame.name}>
                        {frame.name}
                      </div>
                      <div className="flex items-center justify-between mt-1.5 gap-1">
                        <span className="text-[11px] text-gray-500 truncate">
                          {frame.type_style?.name || 'Chưa phân loại'}
                        </span>
                        {frame.required_tier && frame.required_tier !== 'free' && (
                          <Tag
                            color={frame.required_tier === 'pro' ? 'gold' : 'magenta'}
                            className="m-0 text-[10px] leading-tight px-1.5"
                          >
                            <Sparkles className="w-2.5 h-2.5 inline mr-0.5" />
                            {frame.required_tier.toUpperCase()}
                          </Tag>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
