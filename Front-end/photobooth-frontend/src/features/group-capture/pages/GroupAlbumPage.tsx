import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { message, Modal, Spin } from 'antd';
import {
  ArrowLeft,
  Clock3,
  Download,
  FolderHeart,
  Image as ImageIcon,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import i18nClient from '@/shared/i18n';
import { useAuthStore } from '@/shared/stores/auth.store';
import { roomsApi, type RoomAlbumResponse } from '../api/rooms.api';
import DriveExportPanel from '../components/DriveExportPanel';

export default function GroupAlbumPage() {
  const { t, i18n } = useTranslation();
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [album, setAlbum] = useState<RoomAlbumResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [diffDays, setDiffDays] = useState(0);

  useEffect(() => {
    async function fetchAlbum() {
      if (!code) {
        setErrorMsg(i18nClient.t('groupCapture.album.invalidCode'));
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await roomsApi.getAlbum(code);
        setAlbum(data);
        const remainingTime = new Date(data.room.expiresAt).getTime() - Date.now();
        setDiffDays(Math.max(0, Math.ceil(remainingTime / (1000 * 60 * 60 * 24))));
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : i18nClient.t('groupCapture.album.accessError'));
      } finally {
        setLoading(false);
      }
    }

    void fetchAlbum();
  }, [code]);

  const downloadFile = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAll = () => {
    if (!album || !code) return;

    setDownloadingAll(true);
    message.loading({ content: t('groupCapture.album.downloadAllPreparing'), key: 'dl' });

    let delay = 0;
    album.photos.forEach((photo, index) => {
      window.setTimeout(() => {
        downloadFile(photo.url, `Photobooth_Photo_${code}_${index + 1}.png`);
      }, delay);
      delay += 400;
    });

    if (album.recording?.url) {
      window.setTimeout(() => {
        downloadFile(album.recording!.url, `Photobooth_Video_${code}.webm`);
      }, delay);
      delay += 400;
    }

    if (album.gif?.url) {
      window.setTimeout(() => {
        downloadFile(album.gif!.url, `Photobooth_Gif_${code}.gif`);
      }, delay);
      delay += 400;
    }

    window.setTimeout(() => {
      setDownloadingAll(false);
      message.success({ content: t('groupCapture.album.downloadAllSent'), key: 'dl' });
    }, delay + 200);
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[65vh] w-full max-w-6xl items-center justify-center px-4 pb-16 pt-24 md:px-8 md:pt-28">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-white/70 bg-white/75 px-10 py-12 text-center shadow-[0_16px_50px_rgba(45,55,72,0.08)] backdrop-blur-xl">
          <Spin size="large" />
          <p className="text-sm font-medium text-slate-500">{t('groupCapture.album.loading')}</p>
        </div>
      </main>
    );
  }

  if (errorMsg) {
    return (
      <main className="mx-auto flex min-h-[65vh] w-full max-w-6xl items-center justify-center px-4 pb-16 pt-24 md:px-8 md:pt-28">
        <section className="w-full max-w-lg rounded-3xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_16px_50px_rgba(45,55,72,0.1)] backdrop-blur-xl sm:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
            <LockKeyhole size={28} />
          </div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-rose-500">{t('groupCapture.album.errorEyebrow')}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t('groupCapture.album.errorTitle')}</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-7 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 via-pink-500 to-rose-400 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/20 transition hover:-translate-y-0.5 hover:shadow-pink-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500"
          >
            <ArrowLeft size={17} />
            {t('groupCapture.album.backHomeBtn')}
          </button>
        </section>
      </main>
    );
  }

  if (!album || !code) return null;

  const dateLocale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const expireDate = new Date(album.room.expiresAt);
  const expiryLabel = t('groupCapture.album.expiryLabel', {
    date: expireDate.toLocaleDateString(dateLocale),
    time: expireDate.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' }),
  });
  const editPolicyLabel = {
    host_only: t('groupCapture.album.editPolicy.host_only'),
    all_participants: t('groupCapture.album.editPolicy.all_participants'),
    collaborative: t('groupCapture.album.editPolicy.collaborative'),
  }[album.room.editPolicy];
  const hasDownloadableFiles = album.photos.length > 0 || Boolean(album.recording?.url || album.gif?.url);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-24 md:px-8 md:pt-28">
      <div className="space-y-6 md:space-y-7">
        <header className="relative isolate overflow-hidden rounded-[28px] border border-white/80 bg-white/85 p-6 shadow-[0_18px_60px_rgba(45,55,72,0.09)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-20 -top-28 -z-10 h-72 w-72 rounded-full bg-fuchsia-200/50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-36 left-1/3 -z-10 h-64 w-64 rounded-full bg-sky-200/50 blur-3xl" />

          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-sky-300 hover:text-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                <ArrowLeft size={15} />
                {t('groupCapture.album.backBtn')}
              </button>

              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 ring-1 ring-inset ring-sky-100">
                  <FolderHeart size={14} />
                  {t('groupCapture.album.roomBadge', { code: album.room.roomCode })}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-50 px-3 py-1.5 text-xs font-semibold text-fuchsia-700 ring-1 ring-inset ring-fuchsia-100">
                  <ImageIcon size={14} />
                  {t('groupCapture.album.photoCountBadge', { count: album.photos.length })}
                </span>
              </div>

              <h1 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                {album.room.name || t('groupCapture.album.defaultTitle')}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500 sm:text-base">
                {t('groupCapture.album.headerDesc')}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-emerald-500" />
                  {t('groupCapture.album.membersOnly')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={15} className="text-violet-500" />
                  {editPolicyLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={downloadingAll || !hasDownloadableFiles}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-purple-600 via-pink-500 to-rose-400 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/20 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-pink-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              <Download size={17} />
              {downloadingAll ? t('groupCapture.album.downloadingBtn') : t('groupCapture.album.downloadAllBtn')}
            </button>
          </div>
        </header>

        <DriveExportPanel
          roomId={album.room.id}
          isHost={Boolean(user?.id && album.room.hostAccountId === String(user.id))}
        />

        <aside className="flex flex-col gap-4 rounded-2xl border border-amber-200/80 bg-amber-50/90 p-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="flex gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-600 shadow-sm">
              <Clock3 size={18} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-amber-900">
                {t('groupCapture.album.retentionTitle', { days: diffDays })}
              </h2>
              <p className="mt-1 text-xs leading-5 text-amber-800/80">
                {t('groupCapture.album.retentionDesc')}
              </p>
            </div>
          </div>
          <p className="shrink-0 pl-12 text-xs font-semibold text-amber-800 sm:pl-0 sm:pt-2">
            {t('groupCapture.album.expiresAt', { label: expiryLabel })}
          </p>
        </aside>

        <section className="overflow-hidden rounded-[28px] border border-white/80 bg-white/90 shadow-[0_16px_50px_rgba(45,55,72,0.07)] backdrop-blur-xl">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-100 to-fuchsia-100 text-violet-700">
                <ImageIcon size={19} />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">{t('groupCapture.album.photosSectionTitle')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t('groupCapture.album.photosSectionCount', { count: album.photos.length })}</p>
              </div>
            </div>
            <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
              {t('groupCapture.album.photoCountBadge', { count: album.photos.length })}
            </span>
          </div>

          {album.photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-6 lg:grid-cols-4">
              {album.photos.map((photo, index) => (
                <article
                  key={photo.id}
                  className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/10"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(photo.url)}
                    aria-label={t('groupCapture.album.viewPhotoAria', { index: index + 1, owner: photo.ownerName })}
                    className="relative block aspect-[3/4] w-full cursor-zoom-in overflow-hidden bg-gradient-to-br from-slate-100 via-slate-50 to-fuchsia-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-sky-500"
                  >
                    <img
                      src={photo.url}
                      alt={t('groupCapture.album.photoAlt', { index: index + 1, owner: photo.ownerName })}
                      loading="lazy"
                      className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-full border border-white/70 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur">
                      {t('groupCapture.album.photoTag', { number: String(index + 1).padStart(2, '0') })}
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 px-3 py-3 sm:px-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800">{photo.ownerName}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{t('groupCapture.album.memberRole')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadFile(photo.url, `Photobooth_${code}_photo_${index + 1}.png`)}
                      aria-label={t('groupCapture.album.downloadPhotoAria', { index: index + 1 })}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700 transition hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
                    >
                      <Download size={16} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <ImageIcon size={27} />
              </span>
              <h3 className="text-sm font-bold text-slate-700">{t('groupCapture.album.emptyTitle')}</h3>
              <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{t('groupCapture.album.emptyDesc')}</p>
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <article className="overflow-hidden rounded-[26px] border border-white/80 bg-white/90 shadow-[0_16px_50px_rgba(45,55,72,0.07)] backdrop-blur-xl">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Video size={19} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">{t('groupCapture.album.videoTitle')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t('groupCapture.album.videoDesc')}</p>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              {album.recording?.url ? (
                <>
                  <div className="aspect-video overflow-hidden rounded-2xl bg-slate-950">
                    <video src={album.recording.url} controls className="h-full w-full object-contain" />
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadFile(album.recording!.url, `Photobooth_${code}_video.webm`)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
                  >
                    <Download size={15} />
                    {t('groupCapture.album.downloadVideoBtn')}
                  </button>
                </>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center rounded-2xl bg-slate-50 text-center">
                  <Video size={23} className="text-slate-300" />
                  <p className="mt-2 text-xs font-medium text-slate-500">{t('groupCapture.album.noVideo')}</p>
                </div>
              )}
            </div>
          </article>

          <article className="overflow-hidden rounded-[26px] border border-white/80 bg-white/90 shadow-[0_16px_50px_rgba(45,55,72,0.07)] backdrop-blur-xl">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                <Sparkles size={19} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">{t('groupCapture.album.gifTitle')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t('groupCapture.album.gifDesc')}</p>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              {album.gif?.url ? (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(album.gif!.url)}
                    aria-label={t('groupCapture.album.viewGifAria')}
                    className="block aspect-video w-full overflow-hidden rounded-2xl bg-gradient-to-br from-pink-50 to-violet-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500"
                  >
                    <img src={album.gif.url} alt={t('groupCapture.album.gifAlt')} className="h-full w-full object-contain" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(album.gif!.url, `Photobooth_${code}_animation.gif`)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500"
                  >
                    <Download size={15} />
                    {t('groupCapture.album.downloadGifBtn')}
                  </button>
                </>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center rounded-2xl bg-slate-50 text-center">
                  <Sparkles size={23} className="text-slate-300" />
                  <p className="mt-2 text-xs font-medium text-slate-500">{t('groupCapture.album.noGif')}</p>
                </div>
              )}
            </div>
          </article>
        </section>
      </div>

      <Modal
        open={Boolean(previewUrl)}
        footer={null}
        onCancel={() => setPreviewUrl(null)}
        width={900}
        centered
        closeIcon={<X size={18} />}
        styles={{ root: { borderRadius: 24, overflow: 'hidden' }, body: { padding: 8 } }}
      >
        {previewUrl && (
          <img
            src={previewUrl}
            alt={t('groupCapture.album.previewAlt')}
            className="mx-auto max-h-[82vh] w-auto max-w-full rounded-xl object-contain"
          />
        )}
      </Modal>
    </main>
  );
}
