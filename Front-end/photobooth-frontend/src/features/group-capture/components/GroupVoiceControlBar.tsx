import { AudioMutedOutlined, AudioOutlined, SoundOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { ConnectionState } from 'livekit-client';
import type { Participant } from '../types';
import { useGroupVoice, type VoiceEndReason } from '../voice/GroupVoiceContext';

interface GroupVoiceControlBarProps {
  participants?: Participant[];
  showParticipantBadges?: boolean;
  compact?: boolean;
  className?: string;
}

export default function GroupVoiceControlBar({
  participants = [],
  showParticipantBadges = false,
  compact = false,
  className = '',
}: GroupVoiceControlBarProps) {
  const { t } = useTranslation();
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

  const getVoiceEndLabel = (reason: VoiceEndReason | null): string => {
    switch (reason) {
      case 'shared_edit_expired':
        return t('groupCapture.voice.endReasons.sharedEditExpired');
      case 'shared_edit_finalized':
        return t('groupCapture.voice.endReasons.sharedEditFinalized');
      case 'room_expired':
        return t('groupCapture.voice.endReasons.roomExpired');
      default:
        return t('groupCapture.voice.endReasons.default');
    }
  };

  const isConnected = connectionState === ConnectionState.Connected;
  const isReconnecting = connectionState === ConnectionState.Reconnecting;
  const isMicOn = micStatus === 'on';

  const buttonLabel = (() => {
    if (voiceEnded || micStatus === 'ended') return t('groupCapture.voice.buttons.ended');
    if (micStatus === 'connecting') return t('groupCapture.voice.buttons.connecting');
    if (isReconnecting) return t('groupCapture.voice.buttons.reconnecting');
    if (isMicOn) return t('groupCapture.voice.buttons.turnOffMic');
    if (micStatus === 'permission_denied') return t('groupCapture.voice.buttons.grantMic');
    if (micStatus === 'no_device') return t('groupCapture.voice.buttons.noMic');
    return t('groupCapture.voice.buttons.turnOnMic');
  })();

  const ariaLabel = (() => {
    if (voiceEnded || micStatus === 'ended') return t('groupCapture.voice.aria.ended');
    if (micStatus === 'permission_denied') return t('groupCapture.voice.aria.permissionDenied');
    if (micStatus === 'no_device') return t('groupCapture.voice.aria.noDevice');
    if (micStatus === 'error') return t('groupCapture.voice.aria.error');
    if (isMicOn) return t('groupCapture.voice.aria.turnOffMic');
    return t('groupCapture.voice.aria.turnOnMic');
  })();

  const statusTag = (() => {
    if (voiceEnded || micStatus === 'ended') {
      return <Tag color="default">{getVoiceEndLabel(voiceEndReason)}</Tag>;
    }
    if (isReconnecting) {
      return <Tag color="warning">{t('groupCapture.voice.tags.reconnecting')}</Tag>;
    }
    if (micStatus === 'connecting') {
      return <Tag color="processing">{t('groupCapture.voice.tags.connecting')}</Tag>;
    }
    if (isMicOn) {
      return <Tag color="success">{t('groupCapture.voice.tags.micOn')}</Tag>;
    }
    if (micStatus === 'permission_denied') {
      return <Tag color="error">{t('groupCapture.voice.tags.permissionDenied')}</Tag>;
    }
    if (micStatus === 'no_device') {
      return <Tag color="warning">{t('groupCapture.voice.tags.noDevice')}</Tag>;
    }
    if (micStatus === 'error' || !isConnected) {
      return <Tag color="error">{t('groupCapture.voice.tags.disconnected')}</Tag>;
    }
    return <Tag color="default">{t('groupCapture.voice.tags.micOff')}</Tag>;
  })();

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        role="region"
        aria-label={t('groupCapture.voice.aria.region')}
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
              aria-label={t('groupCapture.voice.aria.enableSpeaker')}
            >
              {t('groupCapture.voice.enableSpeakerBtn')}
            </Button>
          )}
        </div>

        {showParticipantBadges && participants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label={t('groupCapture.voice.aria.memberMicStatus')}>
            {participants.map((participant) => {
              const voice = participantVoiceMap[participant.account_id];
              const memberMicOn = Boolean(voice?.micOn && !voiceEnded);
              const speaking = Boolean(voice?.speaking && !voiceEnded);
              const statusText = memberMicOn
                ? (speaking ? t('groupCapture.voice.participantStatus.speaking') : t('groupCapture.voice.participantStatus.micOn'))
                : t('groupCapture.voice.participantStatus.micOff');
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
                  title={t('groupCapture.voice.participantTooltip', {
                    username: participant.account.username,
                    status: statusText,
                  })}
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
              ? t('groupCapture.voice.alertTitle.permissionDenied')
              : micStatus === 'no_device'
                ? t('groupCapture.voice.alertTitle.noDevice')
                : t('groupCapture.voice.alertTitle.error')
          }
          description={micError}
        />
      )}
    </div>
  );
}
