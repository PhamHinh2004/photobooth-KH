import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t, i18n } = useTranslation();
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
      message.success(t('groupCapture.drive.createSuccess'));
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('groupCapture.drive.createError'));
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
      message.info(t('groupCapture.drive.retryInfo'));
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('groupCapture.drive.retryError'));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 text-sm text-slate-600">
        <Spin size="small" />
        <span>{t('groupCapture.drive.checkingStatus')}</span>
      </div>
    );
  }

  const isUploading = record?.status === 'PENDING' || record?.status === 'UPLOADING';
  const isDone = record?.status === 'DONE' && Boolean(record.driveFolderUrl) && !record.deletedAt;
  const isFailed = record?.status === 'FAILED';
  const isExpired = record?.status === 'EXPIRED' || Boolean(record?.deletedAt);
  const dateLocale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';

  const expiryText = record?.expiresAt
    ? new Date(record.expiresAt).toLocaleDateString(dateLocale, {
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
            <h3 className="text-sm font-bold text-slate-900">{t('groupCapture.drive.title')}</h3>
            <p className="text-xs text-slate-500">{t('groupCapture.drive.retentionHint')}</p>
          </div>
        </div>
        {expiryText && isDone && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
            {t('groupCapture.drive.expiresBadge', { date: expiryText })}
          </span>
        )}
      </div>

      {isUploading && (
        <div className="mt-3.5 flex items-center gap-3 rounded-xl bg-white/90 px-3.5 py-3 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
          <Spin size="small" />
          <span>
            {t('groupCapture.drive.uploadingProgress', {
              progress:
                record.totalFiles > 0
                  ? `${record.uploadedFiles}/${record.totalFiles}`
                  : t('groupCapture.drive.preparing'),
            })}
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
            {t('groupCapture.drive.openDriveBtn')}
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
              <p className="font-semibold">{t('groupCapture.drive.failedTitle')}</p>
              <p className="mt-0.5 text-rose-600/90">
                {record?.error || t('groupCapture.drive.failedFallbackDesc')}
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
              {t('groupCapture.drive.retryBtn')}
            </Button>
          )}
        </div>
      )}

      {isExpired && (
        <div className="mt-3.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-600">
          {t('groupCapture.drive.expiredDesc')}
        </div>
      )}

      {!record && (
        <div className="mt-3.5 space-y-2.5">
          <p className="text-xs text-slate-600">
            {isHost
              ? t('groupCapture.drive.emptyHostHint')
              : t('groupCapture.drive.emptyMemberHint')}
          </p>
          {isHost && (
            <Button
              type="primary"
              block
              loading={actionLoading}
              onClick={handleCreateExport}
              className="h-10 bg-emerald-600 font-bold hover:bg-emerald-700 border-none"
            >
              {t('groupCapture.drive.saveBtn')}
            </Button>
          )}
        </div>
      )}

      {isHost && !isExpired && record && (
        <div className="mt-3.5 border-t border-emerald-200/70 pt-3">
          <p className="text-xs text-slate-600">
            {t('groupCapture.drive.accessPrefix')}{' '}
            <span className="font-semibold text-slate-800">
              {t('groupCapture.drive.accessHighlight')}
            </span>
            {t('groupCapture.drive.accessSuffix')}
          </p>

          {record.shareMode === 'MEMBERS' && (record.unsharedEmails?.length ?? 0) > 0 && (
            <p className="mt-1.5 text-[11px] text-amber-700">
              {t('groupCapture.drive.unsharedNotice', { count: record.unsharedEmails.length })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
