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
    async function joinRoom() {
      if (!code) return;
      try {
        const room = await roomsApi.getByCode(code);
        setCurrentRoom(room);

        // Try to join if not expired
        if (room.status === 'expired') {
          message.error('Phòng đã hết hạn');
          navigate('/group/new');
          return;
        }

        try {
          await roomsApi.join(room.id);
        } catch (error) {
          if (error instanceof ApiError && error.status === 410) {
            message.error('Đã hết thời gian chờ. Phòng chưa đủ thành viên nên buổi chụp đã kết thúc.');
            navigate('/group/new');
            return;
          }
          if (error instanceof ApiError && error.status === 400) {
            const isFull = /phòng đã (đầy|đủ người)/i.test(error.message);
            message.error(isFull ? 'Phòng đã đủ người.' : error.message);
            navigate('/group/new');
            return;
          }
          throw error;
        }

        // Redirect based on room status
        const statusMap: Record<RoomStatus, string> = {
          setup: `/group/${code}/lobby`,
          waiting: `/group/${code}/lobby`,
          countdown: `/group/${code}/studio`,
          capturing: `/group/${code}/studio`,
          post_production: `/group/${code}/result`,
          completed: `/group/${code}/result`,
          expired: '/group/new'
        };

        navigate(statusMap[room.status] || `/group/${code}/lobby`);

      } catch (error) {
        message.error(error instanceof ApiError ? error.message : 'Không tìm thấy phòng hoặc lỗi kết nối');
        navigate('/');
      }
    }

    joinRoom();
  }, [code, navigate, setCurrentRoom]);

  return (
    <div className="flex h-[60vh] items-center justify-center flex-col gap-4">
      <Spin size="large" />
      <div className="text-gray-500">Đang vào phòng...</div>
    </div>
  );
}
