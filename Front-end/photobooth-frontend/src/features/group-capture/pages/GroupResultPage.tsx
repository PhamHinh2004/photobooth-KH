import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import i18n from '@/shared/i18n';
import { useGroupCaptureStore } from '../store/roomStore';
import { roomsApi, type RoomResultVariant } from '../api/rooms.api';
import { Button, Typography, message, Card, Spin, Modal, Input, Rate } from 'antd';
import { useAuthStore } from '@/shared/stores/auth.store';
import { QRCodeSVG } from 'qrcode.react';
import { socialApi } from '@/features/social/api/social.api';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import DriveExportPanel from '../components/DriveExportPanel';

const { Title, Text } = Typography;

export default function GroupResultPage() {
  const { t } = useTranslation();
  const { code } = useParams();
  const navigate = useNavigate();
  const currentRoom = useGroupCaptureStore((state) => state.currentRoom);
  const setCurrentRoom = useGroupCaptureStore((state) => state.setCurrentRoom);
  const { user } = useAuthStore();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'photo' | 'video' | 'gif'>('photo');
  const [sessionResultId, setSessionResultId] = useState<string | null>(null);
  const [variants, setVariants] = useState<RoomResultVariant[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [hasShared, setHasShared] = useState(false);
  const [rating, setRating] = useState(5);
  const [caption, setCaption] = useState(() => t('groupCapture.result.defaultCaption'));
  const [driveFolderUrl, setDriveFolderUrl] = useState<string | null>(null);

  const isHost = currentRoom?.host_account_id === String(user?.id);

  useEffect(() => {
    let cancelled = false;
    if (!code) return;

    void roomsApi.getByCode(code).then((room) => {
      if (!cancelled) setCurrentRoom(room);
    }).catch((error: unknown) => {
      if (!cancelled) {
        message.error(error instanceof Error ? error.message : i18n.t('groupCapture.result.roomSyncError'));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [code, setCurrentRoom]);

  async function loadVariants(roomId: string) {
    setVariantsLoading(true);
    try {
      const allResults = await roomsApi.results(roomId);
      setVariants(allResults.results);
    } catch {
      message.error(i18n.t('groupCapture.result.variantsLoadError'));
    } finally {
      setVariantsLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | undefined;
    let attempt = 0;

    async function fetchResult() {
      if (!currentRoom) return;
      try {
        const res = await roomsApi.result(currentRoom.id);
        if (cancelled) return;
        setPhotoUrl(res.photo?.processed_file_url || null);
        setRecordingUrl(res.recording?.file_url || null);
        setGifUrl(res.gif?.image_url || null);
        setSessionResultId(res.sessionResult?.id || null);
        if (attempt === 0) await loadVariants(currentRoom.id);
        setLoading(false);

        const mediaStillPending = !res.recording?.file_url && !res.gif?.image_url;
        if (mediaStillPending && attempt < 10) {
          attempt += 1;
          pollTimer = window.setTimeout(fetchResult, 1000);
        }
      } catch (error) {
        if (!cancelled) {
          attempt += 1;
          if (attempt <= 10) {
            pollTimer = window.setTimeout(fetchResult, 1000);
          } else {
            message.error(error instanceof Error ? error.message : i18n.t('groupCapture.result.resultLoadError'));
          }
        }
      }
    }

    void fetchResult();
    return () => {
      cancelled = true;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
    };
  }, [currentRoom]);

  const getActiveUrl = () => {
    if (activeTab === 'photo') return photoUrl;
    if (activeTab === 'video') return recordingUrl;
    if (activeTab === 'gif') return gifUrl;
    return null;
  };

  const getQrValue = () => {
    if (driveFolderUrl) return driveFolderUrl;
    if (getActiveUrl()) return getActiveUrl()!;
    return `${window.location.origin}/group/${code}/album`;
  };

  const handleDownload = () => {
    const url = getActiveUrl();
    if (!url) return;
    const ext = activeTab === 'photo' ? 'png' : activeTab === 'video' ? 'webm' : 'gif';
    const a = document.createElement('a');
    a.href = url;
    a.download = `Group_Photo_${code}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const canShareReview = currentRoom?.edit_policy === 'all_participants' || isHost;

  const handleShareReview = async () => {
    if (!sessionResultId || !photoUrl) return;
    setIsSharing(true);
    try {
      await socialApi.createPost({
        session_id: sessionResultId,
        cover_image_url: photoUrl,
        caption,
        style_tags: ['#khbooth', '#photobooth', '#group'],
        rating,
      });
      setHasShared(true);
      setIsReviewOpen(false);
      navigate('/reviews');
    } catch (error) {
      message.error(error instanceof Error ? error.message : t('groupCapture.result.shareError'));
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div
      className="mx-auto max-w-5xl px-4 pb-16 pt-24 md:px-8 md:pt-28"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <GroupCaptureProgress activeStep={5} />
      <div className="text-center mb-8">
        <Title level={2}>{t('groupCapture.result.title')}</Title>
        <Text type="secondary">{t('groupCapture.result.subtitle')}</Text>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="shadow-md rounded-2xl flex flex-col items-center">
           <div className="flex justify-center gap-2 mb-4">
             <Button type={activeTab === 'photo' ? 'primary' : 'default'} onClick={() => setActiveTab('photo')}>{t('groupCapture.result.tabs.photo')}</Button>
             <Button type={activeTab === 'video' ? 'primary' : 'default'} onClick={() => setActiveTab('video')}>{t('groupCapture.result.tabs.video')}</Button>
             <Button type={activeTab === 'gif' ? 'primary' : 'default'} onClick={() => setActiveTab('gif')}>{t('groupCapture.result.tabs.gif')}</Button>
           </div>
           
           {loading ? (
             <div className="h-[400px] flex items-center justify-center w-full bg-gray-100 rounded-lg"><Spin /></div>
           ) : (
             <div className="w-full flex items-center justify-center bg-gray-100 rounded-lg min-h-[400px]">
               {activeTab === 'photo' && photoUrl && <img src={photoUrl} alt={t('groupCapture.result.photoAlt')} className="max-h-[55vh] max-w-full rounded-lg object-contain shadow-sm" />}
               {activeTab === 'video' && recordingUrl && <video src={recordingUrl} autoPlay loop controls className="max-h-[55vh] max-w-full rounded-lg object-contain shadow-sm" />}
               {activeTab === 'gif' && gifUrl && <img src={gifUrl} alt="GIF" className="max-h-[55vh] max-w-full rounded-lg object-contain shadow-sm" />}
               
               {activeTab === 'photo' && !photoUrl && <div className="text-gray-400">{t('groupCapture.result.empty.photo')}</div>}
               {activeTab === 'video' && !recordingUrl && <div className="text-gray-400">{t('groupCapture.result.empty.video')}</div>}
               {activeTab === 'gif' && !gifUrl && <div className="text-gray-400">{t('groupCapture.result.empty.gif')}</div>}
             </div>
           )}
        </Card>

        <div className="space-y-6">
          <Card title={t('groupCapture.result.downloadCardTitle')} className="shadow-sm rounded-2xl">
            {currentRoom?.id && (
              <div className="mb-4">
                <DriveExportPanel
                  roomId={currentRoom.id}
                  isHost={isHost}
                  onDriveUrlReady={setDriveFolderUrl}
                />
              </div>
            )}

            <Button 
              type="primary" 
              size="large" 
              block 
              className="bg-blue-600 hover:bg-blue-700 h-12 mb-3 font-bold"
              onClick={handleDownload}
              disabled={!getActiveUrl()}
            >
              {t('groupCapture.result.downloadCurrentBtn')}
            </Button>

            <Button 
              size="large" 
              block 
              className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-90 h-12 mb-4 font-bold border-none"
              onClick={() => navigate(`/group/${code}/album`)}
            >
              {t('groupCapture.result.openAlbumBtn')}
            </Button>
            
            <div className="flex justify-center p-4 bg-gray-50 rounded-xl mt-4">
               <div className="text-center">
                 <div className="w-32 h-32 mx-auto mb-2 flex items-center justify-center p-2 rounded-lg bg-white shadow-sm">
                   <QRCodeSVG value={getQrValue()} size={112} />
                 </div>
                 <Text type="secondary" className="text-xs">
                   {driveFolderUrl ? t('groupCapture.result.qrScanDrive') : t('groupCapture.result.qrScanDownload')}
                 </Text>
               </div>
            </div>
          </Card>

          {canShareReview && (
            <Button size="large" block type="primary" className="h-12 bg-indigo-600 font-bold" onClick={() => setIsReviewOpen(true)} disabled={hasShared || !sessionResultId}>
              {hasShared ? t('groupCapture.result.reviewedBtn') : t('groupCapture.result.reviewShareBtn')}
            </Button>
          )}

          <Button 
            size="large" 
            block 
            onClick={() => navigate('/group/new')}
            className="h-12 text-gray-600 font-bold"
          >
            {t('groupCapture.result.newRoomBtn')}
          </Button>
        </div>
      </div>

      {currentRoom?.edit_policy === 'all_participants' && variants.length > 0 && (
        <Card
          title={t('groupCapture.result.variantsTitle', { count: variants.length })}
          extra={<Button loading={variantsLoading} onClick={() => currentRoom && void loadVariants(currentRoom.id)}>{t('groupCapture.result.refreshBtn')}</Button>}
          className="mt-8 rounded-2xl shadow-sm"
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {variants.map((variant) => (
              <a key={variant.id} href={variant.photoUrl} target="_blank" rel="noreferrer" className="text-center">
                <img src={variant.photoUrl} alt={t('groupCapture.result.variantAlt', { username: variant.username })} className="mb-2 max-h-[55vh] w-full rounded-lg object-contain" />
                <Text strong>{variant.username}</Text>
              </a>
            ))}
          </div>
        </Card>
      )}

      <Modal
        title={t('groupCapture.result.reviewModalTitle')}
        open={isReviewOpen}
        onCancel={() => setIsReviewOpen(false)}
        onOk={handleShareReview}
        confirmLoading={isSharing}
        okText={t('groupCapture.result.reviewOk')}
        cancelText={t('groupCapture.result.reviewCancel')}
        okButtonProps={{ className: 'bg-fuchsia-600 border-none' }}
      >
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-700">{t('groupCapture.result.rateFrameLabel')}</span>
            <Rate value={rating} onChange={setRating} />
          </div>
          <Input.TextArea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder={t('groupCapture.result.captionPlaceholder')}
            autoSize={{ minRows: 3, maxRows: 6 }}
          />
        </div>
      </Modal>
    </div>
  );
}
