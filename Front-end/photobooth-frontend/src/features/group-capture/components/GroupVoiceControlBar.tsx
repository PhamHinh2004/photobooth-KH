import { AudioMutedOutlined, AudioOutlined, SoundOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Tag } from 'antd';
import { ConnectionState } from 'livekit-client';
import type { Participant } from '../types';
import { useGroupVoice, type VoiceEndReason } from '../voice/GroupVoiceContext';

interface GroupVoiceControlBarProps {
  participants?: Participant[];
  showParticipantBadges?: boolean;
  compact?: boolean;
  className?: string;
}

function getVoiceEndLabel(reason: VoiceEndReason | null): string {
  switch (reason) {
    case 'shared_edit_expired':
      return 'Hết thời gian chỉnh sửa chung · Mic thoại đã dừng';
    case 'shared_edit_finalized':
      return 'Ảnh nhóm đã được chốt · Mic thoại đã dừng';
    case 'room_expired':
      return 'Phòng đã hết hạn · Mic thoại đã dừng';
    default:
      return 'Phiên thoại đã kết thúc';
  }
}

export default function GroupVoiceControlBar({
  participants = [],
  showParticipantBadges = false,
  compact = false,
  className = '',
}: GroupVoiceControlBarProps) {
  const {
    connectionState,
    micStatus,
    micError,
    isTogglingMic,
    canPlaybackAudio,
    voiceEnded,
    voiceEndReason,
    participantVoiceMap,
    toggleMic,
    startAudioPlayback,
    clearMicError,
  } = useGroupVoice();

  const isConnected = connectionState === ConnectionState.Connected;
  const isReconnecting = connectionState === ConnectionState.Reconnecting;
  const isMicOn = micStatus === 'on';

  const buttonLabel = (() => {
    if (voiceEnded || micStatus === 'ended') return 'Thoại đã kết thúc';
    if (micStatus === 'connecting') return 'Đang kết nối thoại...';
    if (isReconnecting) return 'Đang nối lại thoại...';
    if (isMicOn) return 'Tắt mic';
    if (micStatus === 'permission_denied') return 'Cấp quyền mic';
    if (micStatus === 'no_device') return 'Không có mic';
    return 'Bật mic';
  })();

  const ariaLabel = (() => {
    if (voiceEnded || micStatus === 'ended') return 'Thoại đã kết thúc';
    if (micStatus === 'permission_denied') return 'Microphone chưa được cấp quyền, nhấn để thử lại';
    if (micStatus === 'no_device') return 'Không tìm thấy thiết bị microphone';
    if (micStatus === 'error') return 'Lỗi kết nối thoại, nhấn để thử bật mic';
    if (isMicOn) return 'Tắt mic';
    return 'Bật mic';
  })();

  const statusTag = (() => {
    if (voiceEnded || micStatus === 'ended') {
      return <Tag color="default">{getVoiceEndLabel(voiceEndReason)}</Tag>;
    }
    if (isReconnecting) {
      return <Tag color="warning">Mất kết nối thoại · Đang nối lại</Tag>;
    }
    if (micStatus === 'connecting') {
      return <Tag color="processing">Đang kết nối thoại...</Tag>;
    }
    if (isMicOn) {
      return <Tag color="success">Mic đang bật</Tag>;
    }
    if (micStatus === 'permission_denied') {
      return <Tag color="error">Chưa cấp quyền mic</Tag>;
    }
    if (micStatus === 'no_device') {
      return <Tag color="warning">Không có thiết bị mic</Tag>;
    }
    if (micStatus === 'error' || !isConnected) {
      return <Tag color="error">Mất kết nối thoại</Tag>;
    }
    return <Tag color="default">Mic đang tắt</Tag>;
  })();

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        role="region"
        aria-label="Điều khiển micro thoại nhóm"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/90 shadow-sm ${
          compact ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type={isMicOn ? 'primary' : 'default'}
            danger={micStatus === 'permission_denied' || micStatus === 'error'}
            size={compact ? 'small' : 'middle'}
            icon={isMicOn ? <AudioOutlined /> : <AudioMutedOutlined />}
            loading={isTogglingMic}
            disabled={voiceEnded || micStatus === 'ended' || micStatus === 'connecting' || isReconnecting || !isConnected}
            aria-pressed={isMicOn}
            aria-label={ariaLabel}
            onClick={() => void toggleMic()}
            className={isMicOn ? 'bg-emerald-600 hover:!bg-emerald-700 border-emerald-600' : ''}
          >
            {buttonLabel}
          </Button>
          {statusTag}
          {!canPlaybackAudio && isConnected && !voiceEnded && (
            <Button
              size="small"
              type="dashed"
              icon={<SoundOutlined />}
              onClick={() => void startAudioPlayback()}
              aria-label="Bật loa để nghe thành viên khác"
            >
              Bật loa thoại
            </Button>
          )}
        </div>

        {showParticipantBadges && participants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Trạng thái mic của thành viên">
            {participants.map((participant) => {
              const voice = participantVoiceMap[participant.account_id];
              const memberMicOn = Boolean(voice?.micOn && !voiceEnded);
              const speaking = Boolean(voice?.speaking && !voiceEnded);
              return (
                <span
                  key={participant.id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                    speaking
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200'
                      : memberMicOn
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                  title={`${participant.account.username}: ${memberMicOn ? (speaking ? 'Đang nói' : 'Mic bật') : 'Mic tắt'}`}
                >
                  {memberMicOn ? (
                    <AudioOutlined className="text-[11px]" />
                  ) : (
                    <AudioMutedOutlined className="text-[11px]" />
                  )}
                  <span className="max-w-[96px] truncate">{participant.account.username}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {micError && !voiceEnded && (
        <Alert
          type={micStatus === 'no_device' ? 'warning' : 'error'}
          showIcon
          icon={<WarningOutlined />}
          closable
          onClose={clearMicError}
          message={
            micStatus === 'permission_denied'
              ? 'Microphone chưa được cấp quyền'
              : micStatus === 'no_device'
                ? 'Không tìm thấy microphone'
                : 'Lỗi kết nối thoại'
          }
          description={micError}
        />
      )}
    </div>
  );
}
