import { ArrowRightOutlined, TeamOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGroupCaptureStore } from '../store/roomStore';

export default function WaitingRoomReturnWidget() {
  const { t } = useTranslation();
  const room = useGroupCaptureStore((state) => state.currentRoom);
  const location = useLocation();
  const navigate = useNavigate();

  if (!room || (room.status !== 'setup' && room.status !== 'waiting')) return null;

  const isInRoomFlow = location.pathname.startsWith(`/group/${room.room_code}/`) ||
    location.pathname === `/group/join/${room.room_code}`;
  if (isInRoomFlow) return null;

  const isRoomSetupPage = location.pathname === '/group/new' || location.pathname.startsWith('/group/new/');
  const positionClass = isRoomSetupPage
    ? 'bottom-[calc(14rem+env(safe-area-inset-bottom))] sm:bottom-40 md:bottom-32'
    : 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-24';

  return (
    <aside className={`fixed right-3 z-[1100] w-64 max-w-[calc(100vw-1.5rem)] sm:right-6 ${positionClass}`}>
      <button
        type="button"
        onClick={() => navigate(`/group/join/${room.room_code}`)}
        aria-label={t('groupCapture.widgets.waitingRoom.ariaLabel', { code: room.room_code })}
        className="flex min-h-20 w-full items-center gap-3 rounded-2xl border border-sky-100 bg-white/95 p-3 text-left shadow-[0_12px_35px_rgba(15,23,42,0.2)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-xl"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-lg text-sky-700">
          <TeamOutlined />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900">{t('groupCapture.widgets.waitingRoom.title')}</span>
          <span className="block truncate text-xs text-slate-500">
            {t('groupCapture.widgets.waitingRoom.meta', {
              code: room.room_code,
              current: room.participants?.length ?? 0,
              max: room.max_participants,
            })}
          </span>
          <span className="mt-1 block text-xs font-semibold text-sky-700">{t('groupCapture.widgets.waitingRoom.subtitle')}</span>
        </span>
        <ArrowRightOutlined className="shrink-0 text-sky-700" />
      </button>
    </aside>
  );
}
