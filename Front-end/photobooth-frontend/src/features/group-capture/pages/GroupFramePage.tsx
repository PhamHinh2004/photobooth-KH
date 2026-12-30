import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import i18n from '@/shared/i18n';
import { useGroupCaptureStore } from '../store/roomStore';
import { roomsApi } from '../api/rooms.api';
import { Button, Typography, message, Spin, Empty } from 'antd';
import { ArrowLeftOutlined, CheckOutlined, CrownOutlined, LockOutlined, StarFilled } from '@ant-design/icons';
import { getFramesByAspectRatio } from '@/features/capture-studio/api/capture.api';
import type { Frame } from '@/shared/types/capture.types';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import { getGroupFrameLayouts } from '../groupFrameLayouts';

const { Title, Text } = Typography;

function getFrameBadge(frame: Frame) {
  const name = frame.name.toLowerCase();
  if (name.includes('marvel') || name.includes('comic')) return { label: 'MARVEL', className: 'bg-red-100 text-red-700' };
  if (name.includes('minimal')) return { label: 'MINIMALIST CLEAN', className: 'bg-gray-100 text-gray-700' };
  if (name.includes('retro') || name.includes('vintage') || name.includes('orange')) return { label: 'RETRO', className: 'bg-amber-100 text-amber-700' };
  if (name.includes('anime') || name.includes('sakura') || name.includes('kawaii')) return { label: 'KAWAII ANIME', className: 'bg-pink-100 text-pink-700' };
  if (name.includes('y2k') || name.includes('ballon') || name.includes('cyber')) return { label: 'Y2K', className: 'bg-rose-100 text-rose-700' };
  if (name.includes('pastel')) return { label: 'PASTEL CUTE', className: 'bg-purple-100 text-purple-700' };
  return { label: frame.category?.toUpperCase() || 'POPULAR', className: 'bg-sky-100 text-sky-700' };
}

function getFrameBackground(frame: Frame, isSelected: boolean) {
  const name = frame.name.toLowerCase();
  if (isSelected) return 'bg-[#2d3139]';
  if (name.includes('retro')) return 'bg-[#18393e]';
  if (name.includes('anime') || name.includes('pastel') || name.includes('y2k') || name.includes('ballon')) {
    return 'bg-gradient-to-b from-pink-50/70 to-sky-100/70';
  }
  if (name.includes('minimal')) return 'bg-[#e5ded6]';
  return 'bg-[#2d3139]';
}

export default function GroupFramePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { draft, selectedLayoutId, selectedFrameId, setSelectedFrameId, setCurrentRoom } = useGroupCaptureStore();
  const [isCreating, setIsCreating] = useState(false);
  const [availableFrames, setAvailableFrames] = useState<Frame[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const selectedLayout = getGroupFrameLayouts(draft.maxParticipants).find((layout) => layout.id === selectedLayoutId);

  useEffect(() => {
    const layoutId = selectedLayoutId;
    if (!layoutId) {
      navigate('/group/new/size', { replace: true });
      return;
    }

    let isCurrent = true;
    async function loadFrames() {
      setIsLoading(true);
      setAvailableFrames([]);
      try {
        const frames = await getFramesByAspectRatio(layoutId!);
        if (!isCurrent) return;
        const groupFrames = frames.filter((frame) => frame.session_type_supported === 'both' || frame.session_type_supported === 'group');
        setAvailableFrames(groupFrames);
        if (!groupFrames.some((frame) => frame.id === selectedFrameId)) {
          const firstUsable = groupFrames.find((frame) => !frame.is_locked);
          setSelectedFrameId((firstUsable || groupFrames[0])?.id ?? null);
        }
      } catch (error) {
        if (isCurrent) message.error(i18n.t('groupCapture.frame.loadError'));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    }
    loadFrames();
    return () => {
      isCurrent = false;
    };
  }, [draft.maxParticipants, navigate, selectedFrameId, selectedLayoutId, setSelectedFrameId]);

  const handleCreateRoom = async () => {
    if (!selectedLayoutId || !selectedFrameId) {
      message.error(t('groupCapture.frame.selectRequired'));
      return;
    }

    try {
      setIsCreating(true);
      // 1. Create Room
      const room = await roomsApi.create({
        name: draft.name.trim() || t('groupCapture.frame.defaultRoomName'),
        max_participants: draft.maxParticipants,
        countdown_seconds: 5, // Default for MVP
        lobby_timeout_seconds: Math.round(draft.lobbyMinutes * 60),
      });
      
      // 2. Select Frame
      await roomsApi.selectFrame(room.id, selectedFrameId);
      
      setCurrentRoom(room);
      message.success(t('groupCapture.frame.createSuccess'));
      navigate(`/group/${room.room_code}/lobby`);
    } catch (error: any) {
      message.error(error.message || t('groupCapture.frame.createError'));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1220px] px-4 pb-64 pt-24 md:px-8 md:pb-32 md:pt-28">
      <GroupCaptureProgress
        activeStep={2}
        onStepClick={(idx) => {
          if (idx === 0) navigate('/group/new');
          if (idx === 1) navigate('/group/new/size');
        }}
      />
      <header className="mb-7 text-center">
        <Title level={2} className="!mb-2">{t('groupCapture.frame.title')}</Title>
        <Text type="secondary">
          {t('groupCapture.frame.subtitle', {
            layout: selectedLayout?.title ?? selectedLayoutId,
            count: draft.maxParticipants,
          })}
        </Text>
      </header>

      {isLoading ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl bg-white/80">
          <Spin size="large" />
          <Text type="secondary">{t('groupCapture.frame.loading')}</Text>
        </div>
      ) : availableFrames.length === 0 ? (
        <div className="rounded-2xl border border-white bg-white/85 py-12 shadow-sm">
          <Empty description={t('groupCapture.frame.emptyDesc', { layoutId: selectedLayoutId })}>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/group/new/size')}>{t('groupCapture.frame.backToSizeBtn')}</Button>
          </Empty>
        </div>
      ) : (
        <section className="rounded-2xl border border-white bg-white/85 p-4 shadow-sm md:p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t('groupCapture.frame.sectionTitle')}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('groupCapture.frame.sectionSubtitle', { count: availableFrames.length })}</p>
            </div>
            <span className="rounded-full bg-fuchsia-50 px-3 py-1 text-xs font-semibold text-fuchsia-700">
              {t('groupCapture.frame.slotsPerFrame', { count: selectedLayout?.slotsCount })}
            </span>
          </div>
          <div className="mb-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-6">
            {availableFrames.map((frame, index) => {
              const isSelected = selectedFrameId === frame.id;
              const requiredTier = frame.required_tier || 'free';
              const isLocked = Boolean(frame.is_locked);
              const badge = getFrameBadge(frame);
              const backgroundClass = getFrameBackground(frame, isSelected);
              return (
                <article
                  key={frame.id}
                  className={`flex h-full min-w-0 flex-col rounded-[28px] border-2 p-3 transition sm:p-4 ${isSelected ? 'border-fuchsia-500 bg-white shadow-[0_10px_30px_rgba(217,70,239,0.15)] ring-4 ring-fuchsia-100' : 'border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow-md'}`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (isLocked) {
                        message.warning(
                          t('groupCapture.frame.lockedWarning', {
                            name: frame.name,
                            tier: requiredTier.toUpperCase(),
                          }),
                        );
                        return;
                      }
                      setSelectedFrameId(frame.id);
                    }}
                    className="w-full min-w-0 text-left"
                  >
                    <div className="mb-3 flex min-w-0 items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-600 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            {t('groupCapture.frame.selectedBadge')}
                          </span>
                        ) : (
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.className}`}>
                            {badge.label}
                          </span>
                        )}
                        {requiredTier !== 'free' && (
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${requiredTier === 'pro' ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950' : 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'}`}>
                            <CrownOutlined /> {requiredTier}
                          </span>
                        )}
                        {frame.rating_count && frame.rating_count > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                            <StarFilled />
                            {frame.rating?.toFixed(1) ?? '—'}
                            <span className="font-normal text-gray-400">({frame.rating_count})</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-gray-400">{t('groupCapture.frame.noRating')}</span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-medium text-gray-400">#KH-{String(index + 1).padStart(3, '0')}</span>
                    </div>

                    <div className={`relative mb-4 flex h-[150px] w-full min-w-0 items-center justify-center overflow-hidden rounded-2xl p-2 sm:h-[180px] sm:p-4 lg:h-[220px] ${backgroundClass}`}>
                      <img
                        src={frame.image_url || frame.thumbnail_url}
                        alt={frame.name}
                        className={`max-h-full max-w-full rounded-sm object-contain drop-shadow-md ${isLocked ? 'opacity-80' : ''}`}
                      />
                      {isLocked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/35 p-3 text-center text-white backdrop-blur-[1px]">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-400/70 bg-slate-900/90 text-amber-400">
                            <LockOutlined />
                          </span>
                          <span className="rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
                            {t('groupCapture.frame.requiresTier', { tier: requiredTier.toUpperCase() })}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mb-4">
                      <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
                        <h3 className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight text-gray-900 md:text-lg">
                          {frame.name || `Style ${frame.id.slice(0, 8)}`}
                        </h3>
                        {isSelected && (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-fuchsia-500 text-xs font-bold text-fuchsia-600">
                            <CheckOutlined />
                          </span>
                        )}
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-gray-500">
                        {t('groupCapture.frame.cardDesc', {
                          layout: selectedLayout?.title ?? selectedLayoutId,
                          slots: frame.layout_config.slots.length,
                          count: draft.maxParticipants,
                        })}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isLocked) {
                        navigate('/pricing');
                      } else if (!isSelected) {
                        setSelectedFrameId(frame.id);
                      }
                    }}
                    disabled={isSelected}
                    className={`mt-auto flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                      isLocked
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-sm hover:opacity-95'
                        : isSelected
                          ? 'cursor-default bg-fuchsia-600 text-white shadow-sm'
                          : 'bg-[#ececec] text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {isLocked ? (
                      <>
                        <CrownOutlined />
                        {t('groupCapture.frame.unlockWithTier', { tier: requiredTier.toUpperCase() })}
                      </>
                    ) : isSelected ? (
                      <>
                        <CheckOutlined />
                        {t('groupCapture.frame.appliedBtn')}
                      </>
                    ) : (
                      <>
                        {t('groupCapture.frame.applyBtn')} <span aria-hidden="true">→</span>
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-24 z-40 mx-auto w-full max-w-5xl px-3 md:bottom-6 md:px-4">
        <div className="grid grid-cols-2 items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_12px_35px_rgba(0,0,0,0.12)] backdrop-blur-md md:flex md:justify-between md:gap-3 md:rounded-full md:px-5 md:py-3">
          <div className="col-span-2 flex min-w-0 items-center gap-2.5 md:col-span-1">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-fuchsia-600" />
            <div className="min-w-0">
              <Text type="secondary" className="block text-[10px] uppercase tracking-wide">{t('groupCapture.frame.settingUpLabel')}</Text>
              <Text strong className="block truncate">
                {t('groupCapture.frame.settingUpMeta', {
                  count: draft.maxParticipants,
                  layout: selectedLayout?.title ?? selectedLayoutId,
                })}
              </Text>
            </div>
          </div>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/group/new/size')}
            className="w-full !px-2 !text-xs md:w-auto md:!px-4 md:!text-sm"
          >
            <span className="md:hidden">{t('groupCapture.frame.changeSizeShort')}</span>
            <span className="hidden md:inline">{t('groupCapture.frame.changeSizeLong')}</span>
          </Button>
          <Button
            type="primary"
            size="large"
            className="w-full !bg-teal-700 !px-2 !text-xs hover:!bg-teal-800 md:w-auto md:!px-4 md:!text-sm"
            onClick={handleCreateRoom}
            disabled={!selectedFrameId || isLoading || availableFrames.length === 0 || isCreating}
          >
            {isCreating ? <Spin size="small" className="mr-2" /> : null}
            <span className="md:hidden">{t('groupCapture.frame.createRoomShort')}</span>
            <span className="hidden md:inline">{t('groupCapture.frame.createRoomLong')}</span>
          </Button>
        </div>
      </div>
    </main>
  );
}
