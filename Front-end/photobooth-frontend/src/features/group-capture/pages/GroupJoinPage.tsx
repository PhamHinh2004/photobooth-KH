import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Spin, message } from 'antd';
import i18n from '@/shared/i18n';
import { ApiError, roomsApi } from '../api/rooms.api';
import { useGroupCaptureStore } from '../store/roomStore';
import { RoomStatus } from '../types';

export default function GroupJoinPage() {
  const { t } = useTranslation();
  const { code } = useParams();
  const navigate = useNavigate();
  const { setCurrentRoom } = useGroupCaptureStore();

  useEffect(() => {
    let cancelled = false;

    async function joinRoom() {
      if (!code) return;
      try {
        const room = await roomsApi.getByCode(code);
        if (cancelled) return;
        setCurrentRoom(room);

        // Try to join if not expired
        if (room.status === 'expired') {
          message.error(i18n.t('groupCapture.join.roomExpired'));
          navigate('/group/new', { replace: true });
          return;
        }

        try {
          await roomsApi.join(room.id);
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 410) {
            message.error(i18n.t('groupCapture.join.lobbyTimedOut'));
            navigate('/group/new', { replace: true });
            return;
          }
          if (error instanceof ApiError && error.status === 400) {
            const isFull = /ph\u00f2ng \u0111\u00e3 (\u0111\u1ea7y|\u0111\u1ee7 ng\u01b0\u1eddi)/i.test(error.message);
            message.error(isFull ? i18n.t('groupCapture.join.roomFull') : error.message);
            navigate('/group/new', { replace: true });
            return;
          }
          throw error;
        }

        if (cancelled) return;
        const normalizedCode = room.room_code || code;
        // Redirect based on room status
        const statusMap: Record<RoomStatus, string> = {
          setup: `/group/${normalizedCode}/lobby`,
          waiting: `/group/${normalizedCode}/lobby`,
          countdown: `/group/${normalizedCode}/studio`,
          capturing: `/group/${normalizedCode}/studio`,
          post_production: `/group/${normalizedCode}/result`,
          completed: `/group/${normalizedCode}/result`,
          expired: '/group/new'
        };

        navigate(statusMap[room.status] || `/group/${normalizedCode}/lobby`, { replace: true });

      } catch (error) {
        if (cancelled) return;
        message.error(error instanceof ApiError ? error.message : i18n.t('groupCapture.join.notFoundOrError'));
        navigate('/', { replace: true });
      }
    }

    void joinRoom();
    return () => {
      cancelled = true;
    };
  }, [code, navigate, setCurrentRoom]);

  return (
    <div className="flex h-[60vh] items-center justify-center flex-col gap-4">
      <Spin size="large" />
      <div className="text-gray-500">{t('groupCapture.join.joining')}</div>
    </div>
  );
}
