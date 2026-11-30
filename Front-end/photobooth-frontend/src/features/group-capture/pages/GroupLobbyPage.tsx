import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useBlocker } from 'react-router-dom';
import { useGroupCaptureStore } from '../store/roomStore';
import type { Participant } from '../types';
import { connectRoomSocket } from '../realtime/roomSocket';
import { roomsApi } from '../api/rooms.api';
import { Alert, Button, Typography, message, Card, Radio, Modal, Spin } from 'antd';
import { UserOutlined, ArrowLeftOutlined, AudioOutlined, AudioMutedOutlined } from '@ant-design/icons';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import GroupVoiceControlBar from '../components/GroupVoiceControlBar';
import { normalizeVoiceEndReason, useGroupVoice, type ParticipantVoiceState } from '../voice/GroupVoiceContext';
import { Room, type RoomEditPolicy } from '../types';
import { Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/auth.store';
import { ParticipantTile, useTracks } from '@livekit/components-react';
import '@livekit/components-styles';
import { Track } from 'livekit-client';
import { QRCodeSVG } from 'qrcode.react';

const { Title, Text } = Typography;

function LobbyStage({
  participants,
  maxParticipants,
  participantVoiceMap,
  voiceEnded,
}: {
  participants: Participant[];
  maxParticipants: number;
  participantVoiceMap: Record<string, ParticipantVoiceState>;
  voiceEnded: boolean;
}) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false }
  );
  const columns = Math.min(4, Math.ceil(Math.sqrt(maxParticipants)));

  return (
    <div className="grid h-full w-full gap-2 p-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {Array.from({ length: maxParticipants }, (_, slotIndex) => {
        const participant = participants.find((item) => item.slot_index === slotIndex);
        const track = tracks.find((item) =>
          participant && (
            item.participant.identity === participant.account_id ||
            item.participant.identity.startsWith(`${participant.account_id}:`)
          ),
        );
        const voice = participant ? participantVoiceMap[participant.account_id] : undefined;
        const micOn = Boolean(voice?.micOn && !voiceEnded);
        const speaking = Boolean(voice?.speaking && !voiceEnded);

        return (
          <div
            key={slotIndex}
            className={`relative min-h-0 min-w-0 overflow-hidden rounded-xl border bg-slate-800 ${
              speaking ? 'border-emerald-400 ring-2 ring-emerald-400/50' : 'border-white/15'
            }`}
          >
            {track ? (
              <ParticipantTile trackRef={track} className="h-full w-full" />
            ) : (
              <div className="flex h-full min-h-24 flex-col items-center justify-center gap-2 text-center text-slate-400">
                <UserOutlined className="text-2xl" />
                <span className="px-2 text-xs">{participant ? 'Đang kết nối camera...' : `Đang chờ người ${slotIndex + 1}`}</span>
              </div>
            )}
            {participant && (
              <div
                className={`absolute top-2 right-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  micOn ? 'bg-emerald-600/90 text-white' : 'bg-black/65 text-slate-200'
                }`}
                title={micOn ? 'Mic đang bật' : 'Mic đang tắt'}
              >
                {micOn ? <AudioOutlined /> : <AudioMutedOutlined />}
                <span>{speaking ? 'Đang nói' : micOn ? 'Mic bật' : 'Mic tắt'}</span>
              </div>
            )}
            <div className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded bg-black/60 px-2 py-1 text-xs text-white">
              {participant ? `${participant.account.username}${participant.is_host ? ' · Chủ phòng' : ''}` : `Vị trí ${slotIndex + 1}`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function GroupLobbyPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { currentRoom, setCurrentRoom } = useGroupCaptureStore();
  const { user } = useAuthStore();

  const {
    livekitRoom,
    participantVoiceMap,
    voiceEnded,
    ensureConnected,
    endVoiceSession,
    disconnectRoom,
  } = useGroupVoice();
  const [savingEditPolicy, setSavingEditPolicy] = useState(false);
  const [openingStudio, setOpeningStudio] = useState(false);
  const [leavingLobby, setLeavingLobby] = useState(false);
  const [lobbyRemainingSeconds, setLobbyRemainingSeconds] = useState<number | null>(null);
  const [isLobbyExpired, setIsLobbyExpired] = useState(false);
  const expirationRedirectRef = useRef<number | null>(null);

  const isHost = currentRoom?.host_account_id === String(user?.id);
  const isAllReady = currentRoom?.participants?.length === currentRoom?.max_participants &&
    currentRoom?.participants?.every(p => p.status === 'ready');
  const waitingForMembers = (currentRoom?.participants?.length ?? 0) < (currentRoom?.max_participants ?? 0);
  const shouldWarnBeforeLeaving = Boolean(
    currentRoom &&
    currentRoom.room_code === code &&
    (currentRoom.status === 'setup' || currentRoom.status === 'waiting') &&
    !isLobbyExpired,
  );
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (nextLocation.pathname === currentLocation.pathname) return false;
    const isProgressingToCapture = [
      `/group/${code}/studio`,
      `/group/${code}/shared-edit`,
      `/group/${code}/result`,
    ].includes(nextLocation.pathname);
    return shouldWarnBeforeLeaving && !isProgressingToCapture;
  });

  const handleLobbyExpired = useCallback(() => {
    setIsLobbyExpired(true);
    void endVoiceSession('room_expired');
    disconnectRoom();
    if (expirationRedirectRef.current === null) {
      message.error('Đã hết thời gian chờ. Phòng chưa đủ thành viên nên buổi chụp đã kết thúc.');
      expirationRedirectRef.current = window.setTimeout(() => {
        navigate('/group/new', { replace: true });
      }, 3000);
    }
  }, [disconnectRoom, endVoiceSession, navigate]);

  useEffect(() => {
    const deadline = currentRoom?.lobby_expires_at;
    if (!deadline || !waitingForMembers || isLobbyExpired) {
      setLobbyRemainingSeconds(null);
      return;
    }

    const updateRemaining = () => {
      setLobbyRemainingSeconds(Math.max(0, Math.ceil((Date.parse(deadline) - Date.now()) / 1000)));
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [currentRoom?.lobby_expires_at, isLobbyExpired, waitingForMembers]);

  const handleRequestBack = useCallback((targetPath?: string) => {
    navigate(targetPath || (isHost ? '/group/new/frame' : '/'));
  }, [isHost, navigate]);

  useEffect(() => {
    if (!shouldWarnBeforeLeaving) return;

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    const leaveLobbyOnPageExit = () => {
      if (currentRoom && currentRoom.room_code === code) {
        void roomsApi.leaveLobby(currentRoom.id, true).catch((error: unknown) => {
          console.error('Không thể cập nhật trạng thái thành viên khi rời phòng chờ:', error);
        });
      }
    };
    window.addEventListener('pagehide', leaveLobbyOnPageExit);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      window.removeEventListener('pagehide', leaveLobbyOnPageExit);
    };
  }, [code, currentRoom, shouldWarnBeforeLeaving]);

  useEffect(() => {
    let sk: Socket | null = null;
    let pollInterval: any;
    let isCancelled = false;

    async function init() {
      if (!code || isCancelled) return;
      setIsLobbyExpired(false);

      let room: Room;
      try {
        room = await roomsApi.getByCode(code);
        if (isCancelled) return;
        setCurrentRoom(room);

        if (room.status === 'expired') {
          handleLobbyExpired();
          return;
        }
        if (room.status === 'completed') {
          navigate(`/group/${code}/result`, { replace: true });
          return;
        }
        if (room.status === 'post_production') {
          navigate(
            room.edit_policy === 'collaborative' ? `/group/${code}/shared-edit` : `/group/${code}/studio`,
            { replace: true },
          );
          return;
        }

        const token = useAuthStore.getState().token || localStorage.getItem('accessToken') || '';
        sk = connectRoomSocket(token, room.id);
        if (isCancelled) {
          sk.disconnect();
          return;
        }

        // socket events
        sk.on('room:participant_joined', () => {
          if (!isCancelled) {
            roomsApi.getByCode(code).then((r) => {
              if (!isCancelled) setCurrentRoom(r);
            });
          }
        });

        sk.on('room:participant_left', () => {
          if (!isCancelled) {
            roomsApi.getByCode(code).then((r) => {
              if (!isCancelled) setCurrentRoom(r);
            });
          }
        });

        sk.on('room:edit_policy_updated', () => {
          roomsApi.getByCode(code).then((updatedRoom) => {
            if (!isCancelled) setCurrentRoom(updatedRoom);
          });
        });

        sk.on('room:studio_opened', () => {
          if (!isCancelled) navigate(`/group/${code}/studio`, { replace: true });
        });

        sk.on('room:expired', () => {
          if (!isCancelled) handleLobbyExpired();
        });

        sk.on('room:voice_ended', (payload?: { reason?: string }) => {
          if (!isCancelled) {
            void endVoiceSession(normalizeVoiceEndReason(payload?.reason));
          }
        });

        try {
          const joinedRoom = await ensureConnected(room, { enableCamera: true });
          if (isCancelled || !joinedRoom) return;
          // Auto set ready when camera is on (mic permission is optional)
          await roomsApi.ready(room.id);
          if (!isCancelled) {
            roomsApi.getByCode(code).then((r) => {
              if (!isCancelled) setCurrentRoom(r);
            });
          }
        } catch {
          if (!isCancelled) message.error('Vui lòng cấp quyền camera để sẵn sàng chụp nhóm');
        }

        // Poll room status since ready/left events might be missing
        pollInterval = setInterval(async () => {
          if (isCancelled) {
            clearInterval(pollInterval);
            return;
          }
          try {
            const r = await roomsApi.getByCode(code);
            if (isCancelled) return;
            setCurrentRoom(r);
            if (r.status === 'expired') {
              handleLobbyExpired();
              return;
            }
            if (r.status === 'completed') {
              navigate(`/group/${code}/result`, { replace: true });
            } else if (r.status === 'post_production') {
              navigate(
                r.edit_policy === 'collaborative' ? `/group/${code}/shared-edit` : `/group/${code}/studio`,
                { replace: true },
              );
            } else if (r.status === 'waiting' || r.status === 'countdown' || r.status === 'capturing') {
              navigate(`/group/${code}/studio`, { replace: true });
            }
          } catch (e) { }
        }, 3000);

      } catch (error) {
        if (!isCancelled) navigate('/');
      }
    }

    init();

    return () => {
      isCancelled = true;
      if (sk) sk.disconnect();
      if (pollInterval) clearInterval(pollInterval);
      if (expirationRedirectRef.current !== null) {
        window.clearTimeout(expirationRedirectRef.current);
        expirationRedirectRef.current = null;
      }
    };
  }, [code, endVoiceSession, ensureConnected, handleLobbyExpired, navigate, setCurrentRoom]);

  useEffect(() => () => {
    if (expirationRedirectRef.current !== null) {
      window.clearTimeout(expirationRedirectRef.current);
    }
  }, []);

  const handleStart = async () => {
    if (!currentRoom) return;
    setOpeningStudio(true);
    try {
      await roomsApi.openStudio(currentRoom.id);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể mở buồng chụp');
      setOpeningStudio(false);
    }
  };

  const handleLeaveLobby = async () => {
    if (!currentRoom || leavingLobby) return;
    setLeavingLobby(true);
    try {
      await roomsApi.leaveLobby(currentRoom.id);
      disconnectRoom();
      blocker.proceed?.();
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái phòng chờ');
      setLeavingLobby(false);
    }
  };

  const handleEditPolicyChange = async (policy: RoomEditPolicy) => {
    if (!currentRoom) return;
    setSavingEditPolicy(true);
    try {
      await roomsApi.setEditPolicy(currentRoom.id, policy);
      setCurrentRoom(await roomsApi.getByCode(code!));
      const successMessage = {
        host_only: 'Chỉ trưởng phòng được chỉnh ảnh và đăng review',
        all_participants: 'Mỗi thành viên sẽ chỉnh một phiên bản ảnh riêng',
        collaborative: 'Cả nhóm sẽ cùng chỉnh trên một ảnh chung',
      }[policy];
      message.success(successMessage);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể cập nhật quyền hậu kỳ');
    } finally {
      setSavingEditPolicy(false);
    }
  };

  if (!currentRoom) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center pt-28">
        <Spin size="large" tip="Đang tải thông tin phòng..." />
      </div>
    );
  }

  if (isLobbyExpired) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl items-center px-4 pt-24 md:pt-28">
        <Card className="w-full text-center shadow-sm">
          <Title level={3}>Phòng chờ đã kết thúc</Title>
          <Text>Đã hết thời gian chờ nhưng phòng chưa đủ thành viên. Tất cả mọi người đã rời phiên chụp.</Text>
          <Text className="mt-3 block" type="secondary">Đang chuyển về trang tạo phòng...</Text>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-56 pt-24 md:px-8 md:pb-32 md:pt-28">
      <GroupCaptureProgress
        activeStep={3}
        onStepClick={(idx) => {
          const paths = ['/group/new', '/group/new/size', '/group/new/frame'];
          handleRequestBack(paths[idx]);
        }}
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Title level={2} className="!mb-1">Bước 4: Phòng Chờ</Title>
          <Text type="secondary">Chờ tất cả thành viên vào buồng chụp và bật camera trước khi bắt đầu</Text>
        </div>
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => handleRequestBack()}
          className="rounded-full font-medium"
        >
          Quay lại chọn frame
        </Button>
      </div>

      {waitingForMembers && (
        <Alert
          className="mb-6"
          type={lobbyRemainingSeconds === null ? 'info' : 'warning'}
          showIcon
          message={
            lobbyRemainingSeconds === null
              ? `Đang chờ thành viên thứ hai · Thời gian chờ đã chọn: ${currentRoom.lobby_timeout_seconds / 60} phút`
              : `Thời gian chờ thành viên còn lại: ${String(Math.floor(lobbyRemainingSeconds / 60)).padStart(2, '0')}:${String(lobbyRemainingSeconds % 60).padStart(2, '0')}`
          }
          description={
            lobbyRemainingSeconds === null
              ? 'Đồng hồ sẽ tự bắt đầu khi thành viên thứ hai vào phòng.'
              : 'Nếu hết giờ mà phòng chưa đủ thành viên, buổi chụp sẽ kết thúc và mọi người sẽ được đưa ra khỏi phòng.'
          }
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-4">
          <Card className="text-center shadow-sm">
            <Text type="secondary">Mã tham gia buồng chụp</Text>
            <Title level={3} className="my-2 tracking-widest">{currentRoom.room_code}</Title>
            <div className="mt-4 p-2 bg-gray-100 rounded flex justify-center">
              <QRCodeSVG value={`${window.location.origin}/group/join/${currentRoom.room_code}`} size={160} />
            </div>
          </Card>

          <Card title="Danh sách thành viên" size="small">
            <div className="text-sm text-gray-500 mb-2">
              Sức chứa: {currentRoom.participants?.length || 0}/{currentRoom.max_participants}
            </div>
            <ul className="space-y-2">
              {currentRoom.participants?.map((p) => {
                const voice = participantVoiceMap[p.account_id];
                const memberMicOn = Boolean(voice?.micOn && !voiceEnded);
                return (
                  <li key={p.id} className="flex justify-between items-center bg-gray-50 p-2 rounded gap-2">
                    <span className="truncate">{p.account.username} {p.is_host ? '(Host)' : ''}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs ${memberMicOn ? 'text-emerald-600' : 'text-slate-400'}`}
                        title={memberMicOn ? 'Mic đang bật' : 'Mic đang tắt'}
                        aria-label={memberMicOn ? 'Mic đang bật' : 'Mic đang tắt'}
                      >
                        {memberMicOn ? <AudioOutlined /> : <AudioMutedOutlined />}
                      </span>
                      <span className={`text-xs ${p.status === 'ready' ? 'text-green-600' : 'text-orange-500'}`}>
                        {p.status === 'ready' ? 'Sẵn sàng' : 'Chờ...'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {isHost ? (
            <Card title="Cách chỉnh sửa ảnh nhóm" size="small">
              <Radio.Group
                className="flex flex-col gap-3"
                value={currentRoom.edit_policy || 'all_participants'}
                onChange={(event) => {
                  const policy = event.target.value;
                  if (policy === 'host_only' || policy === 'all_participants' || policy === 'collaborative') {
                    void handleEditPolicyChange(policy);
                  }
                }}
                disabled={savingEditPolicy}
              >
                <Radio value="host_only">Chỉ trưởng phòng chỉnh sửa</Radio>
                <Radio value="all_participants">Mỗi thành viên chỉnh ảnh riêng</Radio>
                <Radio value="collaborative">Cả nhóm cùng chỉnh một ảnh</Radio>
              </Radio.Group>
              <p className="mt-3 mb-0 text-xs leading-5 text-slate-500">
                {currentRoom.edit_policy === 'host_only'
                  ? 'Trưởng phòng hậu kỳ và đăng review.'
                  : currentRoom.edit_policy === 'collaborative'
                    ? 'Mọi người cùng thêm sticker, chữ và sắp xếp trên một canvas. Trưởng phòng đăng review.'
                    : 'Mỗi thành viên có một phiên bản riêng và có thể đăng review.'}
              </p>
            </Card>
          ) : (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {currentRoom.edit_policy === 'host_only'
                ? 'Trưởng phòng sẽ chỉnh sửa và đăng review.'
                : currentRoom.edit_policy === 'collaborative'
                  ? 'Cả nhóm sẽ cùng chỉnh sửa một ảnh; trưởng phòng đăng review.'
                  : 'Sau khi chụp, bạn có thể tự chỉnh sửa và đăng review.'}
            </div>
          )}
        </div>

        <div className="md:col-span-2 space-y-4">
          <GroupVoiceControlBar participants={currentRoom.participants ?? []} />
          <Card title="Khung Trực Tiếp" size="small" className="min-h-[400px]">
            {livekitRoom ? (
              <div data-lk-theme="default" className="h-[400px] w-full rounded-lg overflow-hidden bg-black">
                <LobbyStage
                  participants={currentRoom.participants ?? []}
                  maxParticipants={currentRoom.max_participants}
                  participantVoiceMap={participantVoiceMap}
                  voiceEnded={voiceEnded}
                />
              </div>
            ) : (
              <div className="h-[400px] w-full bg-black rounded-lg flex items-center justify-center text-white">
                Đang kết nối Camera...
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-24 z-50 bg-white p-3 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] md:bottom-6 md:p-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => handleRequestBack()}
            >
              Quay lại
            </Button>
            <Text type="secondary" className="hidden sm:inline">Chờ tất cả sẵn sàng để vào buồng chụp</Text>
          </div>
          {isHost ? (
            <Button
              type="primary"
              size="large"
              className="bg-teal-600 hover:bg-teal-700"
              onClick={handleStart}
              disabled={!isAllReady || openingStudio}
            >
              {openingStudio ? (
                <>
                  <span className="md:hidden">Đang mở...</span>
                  <span className="hidden md:inline">ĐANG MỞ BUỒNG CHỤP...</span>
                </>
              ) : (
                <>
                  <span className="md:hidden">Vào chụp</span>
                  <span className="hidden md:inline">VÀO BUỒNG CHỤP</span>
                </>
              )}
            </Button>
          ) : (
            <Button size="large" disabled>
              <span className="md:hidden">Chờ Host</span>
              <span className="hidden md:inline">Chờ Host Bắt Đầu</span>
            </Button>
          )}
        </div>
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        title={null}
        open={blocker.state === 'blocked'}
        onCancel={() => blocker.reset?.()}
        footer={null}
        centered
        width={420}
      >
        <div className="flex flex-col items-center text-center py-4">
          <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mb-4">
            <span className="text-3xl">⚠️</span>
          </div>
          <h3 className="text-xl font-black text-gray-900 mb-2">Rời khỏi phòng chờ?</h3>
          <p className="text-gray-500 text-sm mb-6 max-w-xs">
            {waitingForMembers
              ? 'Các thành viên còn lại sẽ tiếp tục chờ trong phòng. Bạn có thể quay lại bằng mã phòng bên dưới trước khi phòng hết thời gian chờ.'
              : 'Các thành viên khác vẫn ở trong phòng chờ. Bạn có thể quay lại phòng bằng mã bên dưới.'}
          </p>
          <p className="-mt-3 mb-6 rounded-lg bg-slate-50 px-4 py-2 text-sm font-bold tracking-widest text-slate-700">
            Mã phòng: {currentRoom.room_code}
          </p>
          {waitingForMembers && lobbyRemainingSeconds !== null && (
            <p className="-mt-4 mb-5 text-xs text-amber-700">
              Phòng sẽ tự kết thúc nếu chưa đủ người sau {String(Math.floor(lobbyRemainingSeconds / 60)).padStart(2, '0')}:{String(lobbyRemainingSeconds % 60).padStart(2, '0')}.
            </p>
          )}
          <div className="flex w-full gap-3">
            <button
              onClick={() => blocker.reset?.()}
              disabled={leavingLobby}
              className="flex-1 py-2.5 rounded-full border-2 border-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-50 transition-all cursor-pointer bg-transparent disabled:cursor-wait disabled:opacity-60"
            >
              Ở lại phòng
            </button>
            <button
              onClick={() => void handleLeaveLobby()}
              disabled={leavingLobby}
              className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-red-500 to-rose-500 text-white font-bold text-sm shadow-lg hover:opacity-90 transition-all cursor-pointer border-0 disabled:cursor-wait disabled:opacity-60"
            >
              {leavingLobby ? 'Đang rời...' : 'Rời phòng'}
            </button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
