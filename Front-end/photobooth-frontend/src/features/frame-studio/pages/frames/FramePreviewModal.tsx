import React, { useState } from 'react';
import { Modal, Tag, Switch, message } from 'antd';
import {
  CopyOutlined,
  EyeOutlined,
  FormatPainterOutlined,
  EditOutlined,
  DownloadOutlined,
  StarFilled,
  FireOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { AdminFrameItem } from '@/features/frame-studio/api/frames.admin.api';

interface FramePreviewModalProps {
  frame: AdminFrameItem | null;
  open: boolean;
  onClose: () => void;
  onEdit: (frame: AdminFrameItem) => void;
}

const sessionLabels: Record<string, { label: string; color: string }> = {
  single: { label: 'Chụp Cá Nhân (Solo)', color: 'blue' },
  group: { label: 'Chụp Nhóm (Group)', color: 'purple' },
  both: { label: 'Hỗ Trợ Cả Hai', color: 'green' },
};

export const FramePreviewModal: React.FC<FramePreviewModalProps> = ({
  frame,
  open,
  onClose,
  onEdit,
}) => {
  const navigate = useNavigate();
  const [showSlots, setShowSlots] = useState(true);

  if (!frame) return null;

  const canvasWidth = frame.layout_config?.canvas_width || frame.width || 1024;
  const canvasHeight = frame.layout_config?.canvas_height || frame.height || 1536;
  const slots = frame.layout_config?.slots || [];
  const sessionInfo = sessionLabels[frame.session_type_supported] || sessionLabels.both;

  const handleCopyId = () => {
    navigator.clipboard.writeText(frame.id);
    message.success('Đã sao chép ID frame');
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={1000}
      centered
      className="modern-frame-modal"
      title={
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-[#e94560]">
            <EyeOutlined />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900 m-0">{frame.name}</h3>
            <p className="text-xs text-gray-400 m-0">Chi tiết thông số & cấu hình vùng cắt (slots)</p>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-4">
        {/* Left: Frame Interactive Canvas / Mockup */}
        <div className="md:col-span-6 bg-slate-900/95 rounded-2xl p-4 flex flex-col items-center justify-center relative min-h-[440px] overflow-hidden border border-slate-800">
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 bg-slate-800/80 backdrop-blur px-3 py-1.5 rounded-full border border-slate-700 text-xs text-slate-200">
            <span>Hiển thị slot ảnh:</span>
            <Switch
              size="small"
              checked={showSlots}
              onChange={setShowSlots}
              className="bg-slate-600"
            />
          </div>

          <div className="absolute top-3 right-3 z-20">
            <span
              className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                frame.is_active ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'
              }`}
            >
              {frame.is_active ? 'Đang hoạt động' : 'Tạm ẩn'}
            </span>
          </div>

          {/* Canvas Box */}
          <div
            className="relative max-h-[460px] max-w-full flex items-center justify-center my-6"
            style={{
              aspectRatio: `${canvasWidth} / ${canvasHeight}`,
              width: canvasWidth > canvasHeight ? '100%' : 'auto',
              height: canvasHeight >= canvasWidth ? '440px' : 'auto',
            }}
          >
            {/* Base Frame Image */}
            <img
              src={frame.image_url}
              alt={frame.name}
              className="w-full h-full object-contain pointer-events-none drop-shadow-2xl rounded-md"
            />

            {/* Slots Overlay */}
            {showSlots &&
              slots.map((slot, idx) => {
                const left = (slot.x / canvasWidth) * 100;
                const top = (slot.y / canvasHeight) * 100;
                const width = (slot.width / canvasWidth) * 100;
                const height = (slot.height / canvasHeight) * 100;

                return (
                  <div
                    key={idx}
                    className="absolute border-2 border-dashed border-[#e94560] bg-[#e94560]/20 backdrop-blur-[1px] flex flex-col items-center justify-center transition-all hover:bg-[#e94560]/35 group rounded-sm"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `${width}%`,
                      height: `${height}%`,
                    }}
                  >
                    <span className="bg-[#e94560] text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow">
                      Slot {idx + 1}
                    </span>
                    <span className="text-[9px] text-white font-medium opacity-90 hidden group-hover:block mt-0.5 drop-shadow">
                      {Math.round(slot.width)} × {Math.round(slot.height)}
                    </span>
                  </div>
                );
              })}
          </div>

          <div className="text-[11px] text-slate-400 text-center z-10">
            Kích thước gốc: <span className="text-slate-200 font-semibold">{canvasWidth} × {canvasHeight} px</span> · Tổng {slots.length} ô slot ảnh
          </div>
        </div>

        {/* Right: Metadata & Specifications */}
        <div className="md:col-span-6 flex flex-col justify-between">
          <div className="space-y-4">
            {/* Quick Metrics */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-pink-50/60 rounded-xl border border-pink-100/80">
                <div className="text-[11px] font-bold text-gray-500 uppercase">Lượt dùng</div>
                <div className="text-lg font-black text-[#e94560] flex items-center gap-1 mt-0.5">
                  <FireOutlined className="text-base" /> {frame.usage_count.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100/80">
                <div className="text-[11px] font-bold text-gray-500 uppercase">Đánh giá</div>
                <div className="text-lg font-black text-amber-600 flex items-center gap-1 mt-0.5">
                  <StarFilled className="text-amber-500 text-base" /> {Number(frame.rating || 0).toFixed(1)}
                  <span className="text-xs font-normal text-gray-400">({frame.rating_count})</span>
                </div>
              </div>
              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100/80">
                <div className="text-[11px] font-bold text-gray-500 uppercase">Tỷ lệ</div>
                <div className="text-lg font-black text-blue-600 mt-0.5">
                  {frame.aspect_ratio || 'Tùy chỉnh'}
                </div>
              </div>
            </div>

            {/* Info Table */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-2.5 text-sm">
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500 font-medium">Type Style:</span>
                <div>
                  {frame.type_style ? (
                    <Tag color="purple" className="font-semibold rounded-md">
                      {frame.type_style.name}
                    </Tag>
                  ) : (
                    <Tag color="default" className="text-gray-400 rounded-md">Chưa phân loại</Tag>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500 font-medium">Phiên chụp:</span>
                <Tag color={sessionInfo.color} className="font-semibold rounded-md">
                  {sessionInfo.label}
                </Tag>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500 font-medium">Thứ tự ưu tiên:</span>
                <span className="font-bold text-gray-700">{frame.sort_order ?? 0}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500 font-medium">ID Khung:</span>
                <div className="flex items-center gap-1 font-mono text-xs text-gray-600">
                  <span className="truncate max-w-[150px]">{frame.id}</span>
                  <button onClick={handleCopyId} className="hover:text-[#e94560] p-1">
                    <CopyOutlined />
                  </button>
                </div>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-gray-500 font-medium">Ngày tạo:</span>
                <span className="text-gray-600 text-xs">
                  {new Date(frame.created_at).toLocaleString('vi-VN')}
                </span>
              </div>
            </div>

            {/* Slot list preview */}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1">
                <AppstoreOutlined /> Tọa độ từng Slot ({slots.length})
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {slots.map((s, i) => (
                  <div
                    key={i}
                    className="flex justify-between items-center text-xs bg-white p-2 rounded-lg border border-gray-200/70 font-mono text-gray-600"
                  >
                    <span className="font-bold text-[#e94560]">#Slot {i + 1}</span>
                    <span>X: {Math.round(s.x)} | Y: {Math.round(s.y)}</span>
                    <span className="text-gray-400">W: {Math.round(s.width)} × H: {Math.round(s.height)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-4 border-t border-gray-100 flex flex-wrap gap-2 mt-4">
            <button
              onClick={() => {
                onClose();
                onEdit(frame);
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-all"
            >
              <EditOutlined /> Sửa thông tin
            </button>
            <button
              onClick={() => {
                onClose();
                navigate(`/admin/frame-editor`);
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-[#e94560] hover:bg-[#d63851] text-white rounded-xl text-xs font-bold shadow-md shadow-[#e94560]/20 transition-all"
            >
              <FormatPainterOutlined /> Mở Canvas Editor
            </button>
            <a
              href={frame.image_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-xs font-bold transition-all"
              title="Tải ảnh gốc"
            >
              <DownloadOutlined />
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
};

