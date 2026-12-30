import React from 'react';
import { DeleteFilled, CloseOutlined } from '@ant-design/icons';
import type { AdminFrameItem } from '@/features/frame-studio/api/frames.admin.api';

interface FrameDeleteConfirmModalProps {
  open: boolean;
  frame: AdminFrameItem | null;
  isLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const FrameDeleteConfirmModal: React.FC<FrameDeleteConfirmModalProps> = ({
  open,
  frame,
  isLoading,
  onConfirm,
  onCancel,
}) => {
  if (!open || !frame) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm transition-opacity"
        onClick={!isLoading ? onCancel : undefined}
      />

      {/* In-app Modal Card */}
      <div className="relative bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-gray-100 z-10 animate-in fade-in zoom-in-95 duration-200">
        <button
          onClick={onCancel}
          disabled={isLoading}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <CloseOutlined className="text-sm" />
        </button>

        <div className="text-center mb-5">
          <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center text-2xl mb-3 shadow-inner bg-red-50 text-red-500 border border-red-200/60">
            <DeleteFilled />
          </div>
          <h3 className="text-lg font-black text-gray-900 m-0">Xác Nhận Xóa Frame?</h3>
          <p className="text-xs text-gray-500 mt-1 m-0">
            Hành động này sẽ xóa vĩnh viễn khung hình khỏi hệ thống
          </p>
        </div>

        <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl mb-4 border border-gray-100">
          <div className="w-12 h-14 bg-slate-900 rounded-xl p-1 flex items-center justify-center flex-shrink-0">
            <img
              src={frame.thumbnail_url || frame.image_url}
              alt={frame.name}
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <div className="font-bold text-gray-900 truncate text-sm">{frame.name}</div>
            <div className="text-gray-400 mt-0.5">
              Lượt dùng: {frame.usage_count.toLocaleString()} · {frame.layout_config?.slots?.length || 0} slots
            </div>
          </div>
        </div>

        <div className="p-4 bg-red-50/90 rounded-2xl border border-red-200/90 text-red-900 text-xs space-y-1.5 mb-6">
          <div className="font-bold flex items-center gap-1.5 text-red-800 text-xs">
            <span>🚨</span> Rủi ro không thể hoàn tác:
          </div>
          <p className="m-0 text-[11px] leading-relaxed text-red-900/90">
            File ảnh đồ họa trên cloud storage và toàn bộ cấu hình vùng cắt (slots) sẽ bị xóa hoàn toàn.
          </p>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-all shadow-md shadow-red-500/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {isLoading ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </div>
    </div>
  );
};

