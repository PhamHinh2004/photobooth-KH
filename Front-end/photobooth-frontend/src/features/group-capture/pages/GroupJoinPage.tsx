import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Spin, message } from 'antd';
import { ApiError, roomsApi } from '../api/rooms.api';
import { useGroupCaptureStore } from '../store/roomStore';
import { RoomStatus } from '../types';

export default function GroupJoinPage() {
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
          message.error('Phòng đã hết hạn');
          navigate('/group/new', { replace: true });
          return;
        }

        try {
          await roomsApi.join(room.id);
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 410) {
            message.error('Đã hết thời gian chờ. Phòng chưa đủ thành viên nên buổi chụp đã kết thúc.');
            navigate('/group/new', { replace: true });
            return;
          }
          if (error instanceof ApiError && error.status === 400) {
            const isFull = /phòng đã (đầy|đủ người)/i.test(error.message);
            message.error(isFull ? 'Phòng đã đủ người.' : error.message);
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
        message.error(error instanceof ApiError ? error.message : 'Không tìm thấy phòng hoặc lỗi kết nối');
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
      <div className="text-gray-500">Đang vào phòng...</div>
    </div>
  );
}
