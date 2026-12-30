import React from 'react';
import {
  ExclamationCircleFilled,
  CheckCircleFilled,
  CloseOutlined,
} from '@ant-design/icons';
import type { AdminFrameItem } from '@/features/frame-studio/api/frames.admin.api';

interface FrameStatusConfirmModalProps {
  open: boolean;
  frame: AdminFrameItem | null;
  nextStatus: boolean;
  isLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const FrameStatusConfirmModal: React.FC<FrameStatusConfirmModalProps> = ({
  open,
  frame,
  nextStatus,
  isLoading,
  onConfirm,
  onCancel,
}) => {
  if (!open || !frame) return null;

  const isDeactivating = !nextStatus;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop with blur */}
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm transition-opacity"
        onClick={!isLoading ? onCancel : undefined}
      />

      {/* In-app Modal Card */}
      <div className="relative bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-gray-100 z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Close Button */}
        <button
          onClick={onCancel}
          disabled={isLoading}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <CloseOutlined className="text-sm" />
        </button>

        {/* Icon & Header */}
        <div className="text-center mb-5">
          <div
            className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center text-2xl mb-3 shadow-inner ${
              isDeactivating
                ? 'bg-amber-50 text-amber-500 border border-amber-200/60'
                : 'bg-emerald-50 text-emerald-500 border border-emerald-200/60'
            }`}
          >
            {isDeactivating ? <ExclamationCircleFilled /> : <CheckCircleFilled />}
          </div>
          <h3 className="text-lg font-black text-gray-900 m-0">
            {isDeactivating ? 'Xác Nhận Tạm Ẩn Frame?' : 'Kích Hoạt Khung Hình?'}
          </h3>
          <p className="text-xs text-gray-500 mt-1 m-0">
            {isDeactivating
              ? 'Hành động này sẽ thay đổi trạng thái hiển thị của khung ảnh'
              : 'Khung ảnh sẽ hiển thị công khai ngay lập tức'}
          </p>
        </div>

        {/* Frame Info Preview Card */}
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
              Tỷ lệ: {frame.aspect_ratio || 'Tùy chỉnh'} · {frame.layout_config?.slots?.length || 0} slots
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  frame.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                }`}
              >
                Hiện tại: {frame.is_active ? 'Đang hoạt động' : 'Đang ẩn'}
              </span>
              <span className="text-gray-300">→</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  nextStatus
                    ? 'bg-emerald-100 text-emerald-700 font-extrabold'
                    : 'bg-red-100 text-red-700 font-extrabold'
                }`}
              >
                Mới: {nextStatus ? 'Kích hoạt' : 'Tạm ẩn'}
              </span>
            </div>
          </div>
        </div>

        {/* Warning / Risk Box */}
        {isDeactivating ? (
          <div className="p-4 bg-amber-50/90 rounded-2xl border border-amber-200/90 text-amber-900 text-xs space-y-2 mb-6">
            <div className="font-bold flex items-center gap-1.5 text-amber-800 text-xs">
              <span>⚠️</span> Cảnh báo rủi ro vận hành:
            </div>
            <ul className="list-disc pl-4 space-y-1 text-amber-900/90 leading-relaxed m-0 text-[11px]">
              <li>
                Khách hàng tại các booth chụp sẽ <strong>ngay lập tức không thể tìm thấy hoặc chọn</strong> frame này.
              </li>
              <li>Các phiên chụp nhóm đang chọn frame này (nếu có) có thể cần chọn lại khung khác.</li>
              <li>
                Dữ liệu lịch sử các bức ảnh đã chụp trước đó <strong>vẫn được bảo toàn 100%</strong>.
              </li>
            </ul>
          </div>
        ) : (
          <div className="p-4 bg-emerald-50/90 rounded-2xl border border-emerald-200/90 text-emerald-900 text-xs space-y-1.5 mb-6">
            <div className="font-bold flex items-center gap-1.5 text-emerald-800 text-xs">
              <span>✓</span> Thông tin kích hoạt:
            </div>
            <p className="m-0 text-[11px] leading-relaxed text-emerald-900/90">
              {frame.is_booking_only
                ? 'Khung hình dành riêng cho Booking sẽ được bật trạng thái hoạt động ngay lập tức.'
                : 'Khung hình sẽ được đưa vào danh sách hiển thị công khai và gửi thông báo tới khách hàng ngay lập tức.'}
            </p>
          </div>
        )}

        {/* Action Buttons */}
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
            className={`flex-1 py-2.5 px-4 rounded-xl text-white font-bold text-xs transition-all shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 ${
              isDeactivating
                ? 'bg-red-500 hover:bg-red-600 shadow-red-500/25'
                : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/25'
            }`}
          >
            {isLoading ? (
              <span>Đang lưu...</span>
            ) : isDeactivating ? (
              <span>Xác nhận tạm ẩn</span>
            ) : (
              <span>Kích hoạt ngay</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

