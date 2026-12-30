import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { RoomAudioRenderer, RoomContext } from '@livekit/components-react';
import {
  ConnectionState,
  type Participant as LkParticipant,
  Room as LiveKitRoomClient,
  RoomEvent,
  Track,
} from 'livekit-client';
import i18n from '@/shared/i18n';
import { useAuthStore } from '@/shared/stores/auth.store';
import { roomsApi } from '../api/rooms.api';
import { connectLivekitRoom } from '../media/useLiveKitRoom';
import { useGroupCaptureStore } from '../store/roomStore';
import type { Room } from '../types';

export type MicStatus =
  | 'connecting'
  | 'on'
  | 'off'
  | 'permission_denied'
  | 'no_device'
  | 'error'
  | 'ended';

export type VoiceEndReason =
  | 'room_expired'
  | 'room_completed'
  | 'shared_edit_finalized'
  | 'shared_edit_expired'
  | 'permission_revoked';

export interface ParticipantVoiceState {
  accountId: string;
  micOn: boolean;
  speaking: boolean;
  connected: boolean;
}

interface EnsureConnectedOptions {
  enableCamera?: boolean;
}

interface GroupVoiceContextValue {
  livekitRoom: LiveKitRoomClient | null;
  connectionState: ConnectionState;
  micStatus: MicStatus;
  micError: string | null;
  isTogglingMic: boolean;
  canPlaybackAudio: boolean;
  voiceEnded: boolean;
  voiceEndReason: VoiceEndReason | null;
  participantVoiceMap: Record<string, ParticipantVoiceState>;
  ensureConnected: (
    room: Pick<Room, 'id' | 'room_code' | 'status' | 'edit_policy'>,
    options?: EnsureConnectedOptions,
  ) => Promise<LiveKitRoomClient | null>;
  toggleMic: () => Promise<void>;
  turnOffMic: () => Promise<void>;
  endVoiceSession: (reason: VoiceEndReason) => Promise<void>;
  disconnectRoom: () => void;
  startAudioPlayback: () => Promise<void>;
  clearMicError: () => void;
}

const GroupVoiceContext = createContext<GroupVoiceContextValue | null>(null);

const LIVEKIT_MIC_PROTO_SOURCE = 2; // livekit.TrackSource.MICROPHONE

function getMicPrefStorageKey(roomId: string, accountId?: string | number) {
  return `group_voice_mic_pref:${roomId}:${accountId ?? 'guest'}`;
}

function readMicPreference(roomId: string, accountId?: string | number): 'on' | 'off' {
  try {
    return sessionStorage.getItem(getMicPrefStorageKey(roomId, accountId)) === 'on' ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

function writeMicPreference(roomId: string, value: 'on' | 'off', accountId?: string | number) {
  try {
    sessionStorage.setItem(getMicPrefStorageKey(roomId, accountId), value);
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

function hasMicrophonePublishPermission(lk: LiveKitRoomClient): boolean {
  const perms = lk.localParticipant.permissions;
  if (!perms) return true;
  if (perms.canPublish === false) return false;
  const sources = perms.canPublishSources;
  if (!Array.isArray(sources) || sources.length === 0) return true;
  return sources.some(
    (source) => Number(source) === LIVEKIT_MIC_PROTO_SOURCE || String(source).toLowerCase() === 'microphone',
  );
}

async function stopLocalMicTrackOnly(lk: LiveKitRoomClient | null): Promise<void> {
  if (!lk) return;
  const micPublications = Array.from(lk.localParticipant.audioTrackPublications.values()).filter(
    (pub) => pub.source === Track.Source.Microphone || pub.kind === Track.Kind.Audio,
  );
  const directMicPub = lk.localParticipant.getTrackPublication(Track.Source.Microphone);
  if (directMicPub && !micPublications.includes(directMicPub)) {
    micPublications.push(directMicPub);
  }

  for (const pub of micPublications) {
    if (pub.track) {
      try {
        await lk.localParticipant.unpublishTrack(pub.track, true);
      } catch {
        try {
          pub.track.stop();
        } catch {
          // Ignore already-stopped track errors
        }
      }
    }
  }
}

async function stopLocalCameraTrackOnly(lk: LiveKitRoomClient | null): Promise<void> {
  if (!lk) return;
  const camPub = lk.localParticipant.getTrackPublication(Track.Source.Camera);
  if (camPub?.track) {
    try {
      await lk.localParticipant.unpublishTrack(camPub.track, true);
    } catch {
      try {
        camPub.track.stop();
      } catch {
        // Ignore already-stopped camera track errors
      }
    }
  }
}

function isLocalMicPublishedAndUnmuted(lk: LiveKitRoomClient | null): boolean {
  if (!lk) return false;
  const pub = lk.localParticipant.getTrackPublication(Track.Source.Microphone);
  return Boolean(pub?.track && !pub.isMuted);
}

export function normalizeVoiceEndReason(reason?: string | null): VoiceEndReason {
  if (
    reason === 'room_expired' ||
    reason === 'room_completed' ||
    reason === 'shared_edit_finalized' ||
    reason === 'shared_edit_expired' ||
    reason === 'permission_revoked'
  ) {
    return reason;
  }
  return 'room_completed';
}

function classifyMicError(error: unknown): { status: MicStatus; message: string } {
  const errName =
    error instanceof DOMException || error instanceof Error
      ? error.name
      : typeof error === 'object' && error !== null && 'name' in error
        ? String((error as { name?: unknown }).name)
        : '';

  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
    return {
      status: 'permission_denied',
      message: i18n.t('groupCapture.voice.errors.permissionDenied'),
    };
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError' || errName === 'OverconstrainedError') {
    return {
      status: 'no_device',
      message: i18n.t('groupCapture.voice.errors.noDevice'),
    };
  }
  return {
    status: 'error',
    message: i18n.t('groupCapture.voice.errors.genericMic'),
  };
}

export function GroupVoiceSessionProvider({
  roomCode,
  children,
}: {
  roomCode?: string;
  children: ReactNode;
}) {
  const { user } = useAuthStore();
  const setCurrentRoom = useGroupCaptureStore((state) => state.setCurrentRoom);
  const accountId = user?.id;

  const [livekitRoom, setLivekitRoom] = useState<LiveKitRoomClient | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.Disconnected);
  const [micStatus, setMicStatus] = useState<MicStatus>('connecting');
  const [micError, setMicError] = useState<string | null>(null);
  const [isTogglingMic, setIsTogglingMic] = useState(false);
  const [canPlaybackAudio, setCanPlaybackAudio] = useState(true);
  const [voiceEnded, setVoiceEnded] = useState(false);
  const [voiceEndReason, setVoiceEndReason] = useState<VoiceEndReason | null>(null);
  const [participantVoiceMap, setParticipantVoiceMap] = useState<Record<string, ParticipantVoiceState>>({});

  const livekitRoomRef = useRef<LiveKitRoomClient | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const activeRoomCodeRef = useRef<string | undefined>(roomCode);
  const connectPromiseRef = useRef<{ roomId: string; promise: Promise<LiveKitRoomClient | null> } | null>(null);
  const micWantedRef = useRef(false);
  const voiceEndedRef = useRef(false);
  const activeSpeakersRef = useRef<Set<string>>(new Set());
  const intentionalDisconnectRef = useRef(false);
  const mountedRef = useRef(true);
  const clearableConnectionErrorRef = useRef(false);

  const setMicErrorMessage = useCallback((message: string | null, clearableOnConnect = false) => {
    clearableConnectionErrorRef.current = clearableOnConnect && Boolean(message);
    setMicError(message);
  }, []);

  useEffect(() => {
    activeRoomCodeRef.current = roomCode;
  }, [roomCode]);

  const syncVoiceParticipants = useCallback((lk: LiveKitRoomClient | null) => {
    if (!mountedRef.current) return;
    if (!lk) {
      setParticipantVoiceMap({});
      return;
    }

    const nextMap: Record<string, ParticipantVoiceState> = {};
    const allParticipants: LkParticipant[] = [lk.localParticipant, ...lk.remoteParticipants.values()];

    for (const participant of allParticipants) {
      const pid = participant.identity.split(':')[0];
      const micPub = participant.getTrackPublication(Track.Source.Microphone);
      const micOn = Boolean(micPub && !micPub.isMuted && (micPub.track || micPub.isSubscribed || participant.isLocal));
      const speaking = activeSpeakersRef.current.has(participant.identity) && micOn;
      const existing = nextMap[pid];
      nextMap[pid] = {
        accountId: pid,
        micOn: existing ? existing.micOn || micOn : micOn,
        speaking: existing ? existing.speaking || speaking : speaking,
        connected: true,
      };
    }

    setParticipantVoiceMap(nextMap);

    if (voiceEndedRef.current) {
      setMicStatus('ended');
      return;
    }

    if (lk.state === ConnectionState.Connected) {
      const localMicActive = isLocalMicPublishedAndUnmuted(lk);
      setMicStatus((current) => {
        if (localMicActive) return 'on';
        if (current === 'permission_denied' || current === 'no_device') return current;
        return 'off';
      });
    }
  }, []);

  const endVoiceSession = useCallback(
    async (reason: VoiceEndReason) => {
      voiceEndedRef.current = true;
      micWantedRef.current = false;
      if (activeRoomIdRef.current) {
        writeMicPreference(activeRoomIdRef.current, 'off', accountId);
      }

      if (mountedRef.current) {
        setVoiceEnded(true);
        setVoiceEndReason((prev) => prev ?? reason);
        setMicStatus('ended');
        setMicErrorMessage(null);
      }

      await stopLocalMicTrackOnly(livekitRoomRef.current);
      syncVoiceParticipants(livekitRoomRef.current);
    },
    [accountId, setMicErrorMessage, syncVoiceParticipants],
  );

  const disconnectRoom = useCallback(() => {
    intentionalDisconnectRef.current = true;
    const lk = livekitRoomRef.current;
    livekitRoomRef.current = null;
    activeRoomIdRef.current = null;
    connectPromiseRef.current = null;
    activeSpeakersRef.current.clear();

    if (lk) {
      void stopLocalMicTrackOnly(lk).finally(() => {
        lk.disconnect();
      });
    }

    if (mountedRef.current) {
      setLivekitRoom(null);
      setConnectionState(ConnectionState.Disconnected);
      setParticipantVoiceMap({});
      if (!voiceEndedRef.current) {
        setMicStatus('connecting');
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      disconnectRoom();
    };
  }, [disconnectRoom]);

  const attachRoomListeners = useCallback(
    (lk: LiveKitRoomClient, roomId: string) => {
      const handleSync = () => {
        if (livekitRoomRef.current !== lk) return;
        syncVoiceParticipants(lk);
      };

      const handleActiveSpeakers = (speakers: LkParticipant[]) => {
        if (livekitRoomRef.current !== lk) return;
        activeSpeakersRef.current = new Set(speakers.map((speaker) => speaker.identity));
        syncVoiceParticipants(lk);
      };

      const handleAudioPlaybackChange = () => {
        if (livekitRoomRef.current !== lk || !mountedRef.current) return;
        setCanPlaybackAudio(lk.canPlaybackAudio);
      };

      const handlePermissionsChanged = () => {
        if (livekitRoomRef.current !== lk) return;
        if (!hasMicrophonePublishPermission(lk)) {
          void endVoiceSession('permission_revoked');
        }
      };

      const handleConnectionStateChanged = (state: ConnectionState) => {
        if (livekitRoomRef.current !== lk || !mountedRef.current) return;
        setConnectionState(state);

        if (state === ConnectionState.Reconnecting) {
          if (!voiceEndedRef.current) {
            setMicStatus('error');
            setMicErrorMessage(i18n.t('groupCapture.voice.errors.reconnecting'), true);
          }
          return;
        }

        if (state === ConnectionState.Disconnected && !intentionalDisconnectRef.current) {
          activeSpeakersRef.current.clear();
          setParticipantVoiceMap({});
          if (!voiceEndedRef.current) {
            setMicStatus('error');
            setMicErrorMessage(i18n.t('groupCapture.voice.errors.disconnected'), true);
          }
          return;
        }

        if (state === ConnectionState.Connected) {
          if (clearableConnectionErrorRef.current) {
            setMicErrorMessage(null);
          }
          syncVoiceParticipants(lk);
        }
      };

      const handleReconnected = () => {
        if (livekitRoomRef.current !== lk) return;
        const currentCode = activeRoomCodeRef.current;

        void (async () => {
          try {
            if (currentCode) {
              const refreshedRoom = await roomsApi.getByCode(currentCode);
              if (livekitRoomRef.current !== lk || !mountedRef.current) return;
              setCurrentRoom(refreshedRoom);

              if (refreshedRoom.status === 'expired') {
                await endVoiceSession('room_expired');
                return;
              }
              if (refreshedRoom.status === 'completed') {
                await endVoiceSession('room_completed');
                return;
              }
              if (refreshedRoom.edit_policy === 'collaborative') {
                try {
                  const sharedDoc = await roomsApi.sharedDocument(refreshedRoom.id);
                  if (sharedDoc.status === 'finalized') {
                    await endVoiceSession('shared_edit_finalized');
                    return;
                  }
                  if (sharedDoc.isExpired || Date.now() >= Date.parse(sharedDoc.editEndsAt)) {
                    await endVoiceSession('shared_edit_expired');
                    return;
                  }
                } catch {
                  // Shared document has not been initialized yet while in lobby/studio
                }
              }
            }
          } catch {
            // Keep existing room state if backend refresh temporarily fails
          }

          if (livekitRoomRef.current !== lk) return;
          if (!hasMicrophonePublishPermission(lk) || voiceEndedRef.current) {
            await endVoiceSession('permission_revoked');
            return;
          }

          if (!micWantedRef.current || readMicPreference(roomId, accountId) !== 'on') {
            await stopLocalMicTrackOnly(lk);
          }
          syncVoiceParticipants(lk);
        })();
      };

      lk.on(RoomEvent.TrackPublished, handleSync);
      lk.on(RoomEvent.TrackUnpublished, handleSync);
      lk.on(RoomEvent.TrackMuted, handleSync);
      lk.on(RoomEvent.TrackUnmuted, handleSync);
      lk.on(RoomEvent.LocalTrackPublished, handleSync);
      lk.on(RoomEvent.LocalTrackUnpublished, handleSync);
      lk.on(RoomEvent.ParticipantConnected, handleSync);
      lk.on(RoomEvent.ParticipantDisconnected, handleSync);
      lk.on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);
      lk.on(RoomEvent.AudioPlaybackStatusChanged, handleAudioPlaybackChange);
      lk.on(RoomEvent.ParticipantPermissionsChanged, handlePermissionsChanged);
      lk.on(RoomEvent.ConnectionStateChanged, handleConnectionStateChanged);
      lk.on(RoomEvent.Reconnected, handleReconnected);
    },
    [accountId, endVoiceSession, setCurrentRoom, setMicErrorMessage, syncVoiceParticipants],
  );

  const ensureConnected = useCallback(
    async (
      room: Pick<Room, 'id' | 'room_code' | 'status' | 'edit_policy'>,
      options: EnsureConnectedOptions = {},
    ): Promise<LiveKitRoomClient | null> => {
      const enableCamera = options.enableCamera !== false;
      activeRoomCodeRef.current = room.room_code;

      if (room.status === 'expired') {
        await endVoiceSession('room_expired');
        return null;
      }
      if (room.status === 'completed') {
        await endVoiceSession('room_completed');
        return null;
      }

      if (
        livekitRoomRef.current &&
        activeRoomIdRef.current === room.id &&
        livekitRoomRef.current.state !== ConnectionState.Disconnected
      ) {
        const existingLk = livekitRoomRef.current;
        if (enableCamera) {
          await existingLk.localParticipant.setCameraEnabled(true);
        } else {
          await stopLocalCameraTrackOnly(existingLk);
        }
        syncVoiceParticipants(existingLk);
        return existingLk;
      }

      if (connectPromiseRef.current && connectPromiseRef.current.roomId === room.id) {
        const joinedLk = await connectPromiseRef.current.promise;
        if (joinedLk && livekitRoomRef.current === joinedLk) {
          if (enableCamera) {
            await joinedLk.localParticipant.setCameraEnabled(true);
          } else {
            await stopLocalCameraTrackOnly(joinedLk);
          }
          syncVoiceParticipants(joinedLk);
        }
        return joinedLk;
      }

      if (livekitRoomRef.current && activeRoomIdRef.current !== room.id) {
        disconnectRoom();
      }

      intentionalDisconnectRef.current = false;
      voiceEndedRef.current = false;
      if (mountedRef.current) {
        setVoiceEnded(false);
        setVoiceEndReason(null);
        setMicErrorMessage(null);
        setMicStatus('connecting');
      }

      const promise = (async (): Promise<LiveKitRoomClient | null> => {
        try {
          const { room: lk, voiceAllowed, voiceEndReason: serverEndReason } = await connectLivekitRoom(
            room.id,
            { enableCamera },
          );

          if (!mountedRef.current || intentionalDisconnectRef.current) {
            lk.disconnect();
            return null;
          }

          livekitRoomRef.current = lk;
          activeRoomIdRef.current = room.id;
          attachRoomListeners(lk, room.id);

          setLivekitRoom(lk);
          setConnectionState(lk.state);
          setCanPlaybackAudio(lk.canPlaybackAudio);

          if (!voiceAllowed || !hasMicrophonePublishPermission(lk)) {
            await endVoiceSession(normalizeVoiceEndReason(serverEndReason));
            return lk;
          }

          const storedPref = readMicPreference(room.id, accountId);
          micWantedRef.current = false;

          if (storedPref === 'on' && typeof navigator !== 'undefined' && navigator.permissions?.query) {
            try {
              const permissionStatus = await navigator.permissions.query({
                name: 'microphone' as PermissionName,
              });
              if (permissionStatus.state === 'granted' && !voiceEndedRef.current && livekitRoomRef.current === lk) {
                await lk.localParticipant.setMicrophoneEnabled(true, {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                });
                micWantedRef.current = true;
              }
            } catch {
              // Do not auto-prompt microphone if permission status cannot be verified
            }
          }

          if (!micWantedRef.current) {
            await stopLocalMicTrackOnly(lk);
          }

          syncVoiceParticipants(lk);
          return lk;
        } catch (error) {
          if (mountedRef.current && !voiceEndedRef.current) {
            setMicStatus('error');
            setMicErrorMessage(i18n.t('groupCapture.voice.errors.connectFailed'));
          }
          throw error;
        } finally {
          if (connectPromiseRef.current?.roomId === room.id) {
            connectPromiseRef.current = null;
          }
        }
      })();

      connectPromiseRef.current = { roomId: room.id, promise };
      return promise;
    },
    [accountId, attachRoomListeners, disconnectRoom, endVoiceSession, setMicErrorMessage, syncVoiceParticipants],
  );

  const turnOffMic = useCallback(async () => {
    const lk = livekitRoomRef.current;
    micWantedRef.current = false;
    if (activeRoomIdRef.current) {
      writeMicPreference(activeRoomIdRef.current, 'off', accountId);
    }

    await stopLocalMicTrackOnly(lk);
    if (mountedRef.current) {
      setMicErrorMessage(null);
      setMicStatus(voiceEndedRef.current ? 'ended' : 'off');
    }
    syncVoiceParticipants(lk);
  }, [accountId, setMicErrorMessage, syncVoiceParticipants]);

  const toggleMic = useCallback(async () => {
    if (voiceEndedRef.current || isTogglingMic) return;
    const lk = livekitRoomRef.current;
    if (!lk || lk.state !== ConnectionState.Connected) {
      setMicStatus('error');
      setMicErrorMessage(i18n.t('groupCapture.voice.errors.notConnected'));
      return;
    }

    if (!hasMicrophonePublishPermission(lk)) {
      await endVoiceSession('permission_revoked');
      return;
    }

    setIsTogglingMic(true);
    try {
      if (isLocalMicPublishedAndUnmuted(lk)) {
        await turnOffMic();
        return;
      }

      setMicErrorMessage(null);
      await lk.localParticipant.setMicrophoneEnabled(true, {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });

      if (voiceEndedRef.current || livekitRoomRef.current !== lk || !hasMicrophonePublishPermission(lk)) {
        await stopLocalMicTrackOnly(lk);
        return;
      }

      micWantedRef.current = true;
      if (activeRoomIdRef.current) {
        writeMicPreference(activeRoomIdRef.current, 'on', accountId);
      }
      if (mountedRef.current) {
        setMicStatus('on');
        setMicErrorMessage(null);
      }
      syncVoiceParticipants(lk);
    } catch (error) {
      micWantedRef.current = false;
      if (activeRoomIdRef.current) {
        writeMicPreference(activeRoomIdRef.current, 'off', accountId);
      }
      await stopLocalMicTrackOnly(lk);
      const classified = classifyMicError(error);
      if (mountedRef.current) {
        setMicStatus(classified.status);
        setMicErrorMessage(classified.message, classified.status === 'error');
      }
    } finally {
      if (mountedRef.current) {
        setIsTogglingMic(false);
      }
    }
  }, [accountId, endVoiceSession, isTogglingMic, setMicErrorMessage, syncVoiceParticipants, turnOffMic]);

  const startAudioPlayback = useCallback(async () => {
    const lk = livekitRoomRef.current;
    if (!lk) return;
    try {
      await lk.startAudio();
      if (mountedRef.current) {
        setCanPlaybackAudio(lk.canPlaybackAudio);
      }
    } catch {
      if (mountedRef.current) {
        setMicErrorMessage(i18n.t('groupCapture.voice.errors.playbackBlocked'));
      }
    }
  }, [setMicErrorMessage]);

  const clearMicError = useCallback(() => {
    setMicErrorMessage(null);
  }, [setMicErrorMessage]);

  const contextValue = useMemo<GroupVoiceContextValue>(
    () => ({
      livekitRoom,
      connectionState,
      micStatus,
      micError,
      isTogglingMic,
      canPlaybackAudio,
      voiceEnded,
      voiceEndReason,
      participantVoiceMap,
      ensureConnected,
      toggleMic,
      turnOffMic,
      endVoiceSession,
      disconnectRoom,
      startAudioPlayback,
      clearMicError,
    }),
    [
      livekitRoom,
      connectionState,
      micStatus,
      micError,
      isTogglingMic,
      canPlaybackAudio,
      voiceEnded,
      voiceEndReason,
      participantVoiceMap,
      ensureConnected,
      toggleMic,
      turnOffMic,
      endVoiceSession,
      disconnectRoom,
      startAudioPlayback,
      clearMicError,
    ],
  );

  return (
    <GroupVoiceContext.Provider value={contextValue}>
      {livekitRoom ? (
        <RoomContext.Provider value={livekitRoom}>
          <RoomAudioRenderer />
          {children}
        </RoomContext.Provider>
      ) : (
        children
      )}
    </GroupVoiceContext.Provider>
  );
}

export function useGroupVoice(): GroupVoiceContextValue {
  const ctx = useContext(GroupVoiceContext);
  if (!ctx) {
    throw new Error(i18n.t('groupCapture.voice.errors.providerRequired'));
  }
  return ctx;
}
