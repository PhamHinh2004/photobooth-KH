import { useCallback, useEffect, useState } from 'react';
import { Button, Spin, message } from 'antd';
import { ExternalLink, FolderUp, RefreshCw, ShieldAlert } from 'lucide-react';
import { ApiError, roomsApi, type DriveExportRecord } from '../api/rooms.api';

interface DriveExportPanelProps {
  roomId: string;
  isHost: boolean;
  onDriveUrlReady?: (url: string | null) => void;
}

export default function DriveExportPanel({
  roomId,
  isHost,
  onDriveUrlReady,
}: DriveExportPanelProps) {
  const [record, setRecord] = useState<DriveExportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await roomsApi.getDriveExport(roomId);
      setRecord(data);
      onDriveUrlReady?.(data.status === 'DONE' ? data.driveFolderUrl : null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setRecord(null);
        onDriveUrlReady?.(null);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId, onDriveUrlReady]);

  useEffect(() => {
    setLoading(true);
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (!record || (record.status !== 'PENDING' && record.status !== 'UPLOADING')) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchStatus();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [record, fetchStatus]);

  const handleCreateExport = async () => {
    setActionLoading(true);
    try {
      const created = await roomsApi.requestDriveExport(roomId);
      setRecord(created);
      message.success('Đã bắt đầu đẩy album nhóm lên Google Drive');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể khởi tạo lưu Google Drive');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetry = async () => {
    if (!record) return;
    setActionLoading(true);
    try {
      const updated = await roomsApi.retryDriveExport(record.id);
      setRecord(updated);
      message.info('Đang thử tải lại album lên Google Drive...');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Thử lại thất bại');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 text-sm text-slate-600">
        <Spin size="small" />
        <span>Đang kiểm tra trạng thái thư mục Google Drive...</span>
      </div>
    );
  }

  const isUploading = record?.status === 'PENDING' || record?.status === 'UPLOADING';
  const isDone = record?.status === 'DONE' && Boolean(record.driveFolderUrl) && !record.deletedAt;
  const isFailed = record?.status === 'FAILED';
  const isExpired = record?.status === 'EXPIRED' || Boolean(record?.deletedAt);

  const expiryText = record?.expiresAt
    ? new Date(record.expiresAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null;

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <FolderUp size={18} />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Thư mục Google Drive của nhóm</h3>
            <p className="text-xs text-slate-500">Bản trên Google Drive tự động xóa sau 7 ngày</p>
          </div>
        </div>
        {expiryText && isDone && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
            Hết hạn {expiryText}
          </span>
        )}
      </div>

      {isUploading && (
        <div className="mt-3.5 flex items-center gap-3 rounded-xl bg-white/90 px-3.5 py-3 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
          <Spin size="small" />
          <span>
            Đang lưu lên Google Drive… (
            {record.totalFiles > 0 ? `${record.uploadedFiles}/${record.totalFiles}` : 'đang chuẩn bị'}
            )
          </span>
        </div>
      )}

      {isDone && record?.driveFolderUrl && (
        <div className="mt-3.5 space-y-2.5">
          <a
            href={record.driveFolderUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 hover:text-white"
          >
            <ExternalLink size={16} />
            MỞ ALBUM GOOGLE DRIVE
          </a>
          {record.error && (
            <p className="text-xs text-amber-700">{record.error}</p>
          )}
        </div>
      )}

      {isFailed && (
        <div className="mt-3.5 space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3">
          <div className="flex items-start gap-2 text-xs text-rose-700">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Đẩy lên Google Drive chưa thành công</p>
              <p className="mt-0.5 text-rose-600/90">
                {record?.error || 'Có sự cố kết nối Drive. Bạn vẫn tải được ảnh trực tiếp từ web bên dưới.'}
              </p>
            </div>
          </div>
          {isHost && (
            <Button
              size="small"
              icon={<RefreshCw size={13} />}
              loading={actionLoading}
              onClick={handleRetry}
              className="font-semibold"
            >
              Thử lại đẩy lên Drive
            </Button>
          )}
        </div>
      )}

      {isExpired && (
        <div className="mt-3.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-600">
          Thư mục trên Google Drive đã hết hạn 7 ngày và đã tự động xóa.
        </div>
      )}

      {!record && (
        <div className="mt-3.5 space-y-2.5">
          <p className="text-xs text-slate-600">
            {isHost
              ? 'Bấm nút bên dưới để tạo thư mục Google Drive và chia sẻ cho cả nhóm.'
              : 'Đang chờ hệ thống hoặc trưởng phòng đồng bộ thư mục Google Drive...'}
          </p>
          {isHost && (
            <Button
              type="primary"
              block
              loading={actionLoading}
              onClick={handleCreateExport}
              className="h-10 bg-emerald-600 font-bold hover:bg-emerald-700 border-none"
            >
              LƯU ALBUM LÊN GOOGLE DRIVE
            </Button>
          )}
        </div>
      )}

      {isHost && !isExpired && record && (
        <div className="mt-3.5 border-t border-emerald-200/70 pt-3">
          <p className="text-xs text-slate-600">
            🔒 Quyền truy cập:{' '}
            <span className="font-semibold text-slate-800">
              chỉ thành viên trong phòng (email Google) được xem
            </span>
            . Quản trị viên có thể mở link công khai khi cần.
          </p>

          {record.shareMode === 'MEMBERS' && (record.unsharedEmails?.length ?? 0) > 0 && (
            <p className="mt-1.5 text-[11px] text-amber-700">
              💡 Có {record.unsharedEmails.length} thành viên không dùng email Google nên chưa
              nhận được quyền xem trực tiếp. Liên hệ quản trị viên nếu muốn mở link cho cả nhóm.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
