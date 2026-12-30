import { useCallback, useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate, useBlocker } from 'react-router-dom';
import i18n from '@/shared/i18n';
import { useGroupCaptureStore } from '../store/roomStore';
import { connectRoomSocket, syncServerClock } from '../realtime/roomSocket';
import { grabJpeg } from '../media/grabJpeg';
import GroupVoiceControlBar from '../components/GroupVoiceControlBar';
import { normalizeVoiceEndReason, useGroupVoice } from '../voice/GroupVoiceContext';
import { composeGroupPhoto, loadFrameImage } from '../compose/composeGroupPhoto';
import { drawImageCover } from '../compose/drawImageCover';
import { roomsApi } from '../api/rooms.api';
import { getFrames } from '@/features/capture-studio/api/capture.api';
import type { Frame } from '@/shared/types/capture.types';
import { Track, LocalVideoTrack, RoomEvent, Room as LiveKitRoomObj } from 'livekit-client';
import { Button, Typography, message, Card, Spin, Modal } from 'antd';
import { Socket } from 'socket.io-client';
import { useAuthStore } from '@/shared/stores/auth.store';
import { GridLayout, ParticipantTile, useTracks } from '@livekit/components-react';
import '@livekit/components-styles';
import axios from 'axios';
import gifshot from 'gifshot';
import { API_BASE_URL } from '@/shared/api/apiConfig';
import FilterScreen from '@/features/capture-studio/components/step5/FilterScreen';
import { createEmptyPhotoEditorDraft, usePostProductionStore } from '@/shared/stores/post-production.store';
import type { LayoutConfig } from '../types';

const { Title } = Typography;
const API = API_BASE_URL;
const FRAMES_PER_SLOT = 24;
const GROUP_GIF_SAMPLE_INTERVAL_TICKS = 4;
const GROUP_GIF_FRAME_INTERVAL = 0.13;
const GROUP_MEDIA_MAX_WIDTH = 640;
const GROUP_MEDIA_MAX_HEIGHT = 960;

type WebkitAudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

function createAudioContext(): AudioContext | null {
  const AudioContextConstructor = window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
  if (!AudioContextConstructor) return null;

  try {
    return new AudioContextConstructor();
  } catch (error) {
    console.warn('Không thể khởi tạo âm thanh chụp nhóm:', error);
    return null;
  }
}

function playCountdownBeep(audioContext: AudioContext, frequency: number, duration: number) {
  try {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(0.12, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (error) {
    console.warn('Không thể phát tiếng đếm ngược chụp nhóm:', error);
  }
}

function playShutterSound(audioContext: AudioContext) {
  try {
    const duration = 0.08;
    const bufferSize = Math.floor(audioContext.sampleRate * duration);
    const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < bufferSize; index++) {
      data[index] = Math.random() * 2 - 1;
    }

    const noise = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    noise.buffer = buffer;
    gain.gain.setValueAtTime(0.25, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
    noise.connect(gain);
    gain.connect(audioContext.destination);
    noise.start();
  } catch (error) {
    console.warn('Không thể phát tiếng màn trập chụp nhóm:', error);
  }
}

function StudioStage({ onCameraCountChange }: { onCameraCountChange: (count: number) => void }) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false }
  );

  useEffect(() => {
    const cameraParticipants = new Set(
      tracks
        .filter((track) => Boolean(track.publication?.track))
        .map((track) => track.participant.identity),
    );
    onCameraCountChange(cameraParticipants.size);
  }, [tracks, onCameraCountChange]);

  return (
    <div className="w-full h-full">
      <GridLayout tracks={tracks}>
        <ParticipantTile />
      </GridLayout>
    </div>
  );
}

interface GroupVideoSource {
  track: Track;
  video: HTMLVideoElement;
}

function drawGrid(ctx: CanvasRenderingContext2D, videos: HTMLVideoElement[], width: number, height: number) {
  const count = videos.length;
  if (count === 0) {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const slotWidth = width / cols;
  const slotHeight = height / rows;
  videos.forEach((video, index) => {
    const row = Math.floor(index / cols);
    const col = index % cols;
    ctx.drawImage(video, col * slotWidth, row * slotHeight, slotWidth, slotHeight);
  });
}

function drawComposedGifFrame(
  ctx: CanvasRenderingContext2D,
  layout: LayoutConfig,
  frameImage: HTMLImageElement,
  slotFrames: Map<number, HTMLCanvasElement[]>,
  fallbackImages: ImageBitmap[],
  frameIndex: number,
  canvasWidth: number,
  canvasHeight: number,
) {
  const scaleX = canvasWidth / layout.canvas_width;
  const scaleY = canvasHeight / layout.canvas_height;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  layout.slots.forEach((slot, slotIndex) => {
    const destX = slot.x * scaleX;
    const destY = slot.y * scaleY;
    const destW = slot.width * scaleX;
    const destH = slot.height * scaleY;

    const frames = slotFrames.get(slotIndex);
    if (frames && frames.length > 0) {
      const slotCanvas = frames[frameIndex % frames.length];
      ctx.drawImage(slotCanvas, destX, destY, destW, destH);
    } else if (fallbackImages[slotIndex]) {
      drawImageCover(ctx, fallbackImages[slotIndex], {
        x: destX,
        y: destY,
        width: destW,
        height: destH,
      });
    }
  });

  ctx.drawImage(frameImage, 0, 0, canvasWidth, canvasHeight);
}

interface GroupPostProduction {
  slotPhotoUrls: string[];
  frame: Frame;
  recordingId?: string;
  gifId?: string;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(i18n.t('groupCapture.studio.exportError'))), 'image/png');
  });
}

export default function GroupStudioPage() {
  const { t } = useTranslation();
  const { code } = useParams();
  const navigate = useNavigate();
  const { currentRoom, selectedFrameId, setCurrentRoom } = useGroupCaptureStore();
  const { user } = useAuthStore();
  const postProductionSession = usePostProductionStore((state) => state.session);
  const isPostProductionHydrated = usePostProductionStore((state) =>
    state.isHydrated && state.hydratedOwnerAccountId === String(user?.id));
  const startPostProductionSession = usePostProductionStore((state) => state.startSession);
  const updateEditorDraft = usePostProductionStore((state) => state.updateDraft);
  const updateGroupMedia = usePostProductionStore((state) => state.updateGroupMedia);
  const clearPostProductionSession = usePostProductionStore((state) => state.clearSession);
  const resumePostProductionSession = usePostProductionStore((state) => state.resumeSession);

  const storedGroupSession = postProductionSession?.kind === 'group'
    && postProductionSession.roomCode === code
    && postProductionSession.ownerAccountId === String(user?.id)
    ? postProductionSession
    : null;
  const storedGroupSessionRoomId = storedGroupSession?.roomId;
  const resumeGroupSession = storedGroupSessionRoomId === currentRoom?.id ? storedGroupSession : null;
  const resumeGroupRoomId = resumeGroupSession?.roomId;
  const resumeGroupPhotos = resumeGroupSession?.photos;
  const resumeGroupFrame = resumeGroupSession?.frame;
  const resumeGroupRecordingId = resumeGroupSession?.recordingId;
  const resumeGroupGifId = resumeGroupSession?.gifId;
  const isResumingGroupSessionRef = useRef(false);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [breakCountdown, setBreakCountdown] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastSoundCountdownRef = useRef<number | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [totalRounds, setTotalRounds] = useState(1);
  const [captureSequenceStarted, setCaptureSequenceStarted] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'composing' | 'editing' | 'saving'>(() => resumeGroupSession ? 'editing' : 'idle');
  const [postProduction, setPostProduction] = useState<GroupPostProduction | null>(() => resumeGroupSession ? {
    slotPhotoUrls: resumeGroupSession.photos,
    frame: resumeGroupSession.frame,
    recordingId: resumeGroupSession.recordingId,
    gifId: resumeGroupSession.gifId,
  } : null);
  const postProductionRef = useRef(postProduction);
  const [capturedSlots, setCapturedSlots] = useState<Set<number>>(() => new Set());
  const capturedCount = capturedSlots.size;
  const { livekitRoom: livekitRoomObj, ensureConnected, endVoiceSession } = useGroupVoice();
  const [frameDetails, setFrameDetails] = useState<Frame | null>(null);
  const [connectedCameraCount, setConnectedCameraCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [editingPreparationProgress, setEditingPreparationProgress] = useState({ readyCount: 0, totalCount: 0 });
  const [isLocallyPreparedForEditing, setIsLocallyPreparedForEditing] = useState(false);
  const isInPostProduction =
    phase === 'composing' ||
    phase === 'editing' ||
    phase === 'saving' ||
    Boolean(postProduction);
  const { state: navigationBlockerState, reset: resetBlockedNavigation } = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) => {
      if (nextLocation.pathname === currentLocation.pathname) return false;
      if (captureSequenceStarted) return true;
      if (!isInPostProduction) return false;

      const isProgressingForward =
        nextLocation.pathname === `/group/${code}/shared-edit` ||
        nextLocation.pathname === `/group/${code}/result`;
      if (isProgressingForward) return false;

      const isEarlierGroupStep =
        nextLocation.pathname === `/group/${code}/lobby` ||
        nextLocation.pathname === `/group/join/${code}` ||
        nextLocation.pathname === '/group/new' ||
        nextLocation.pathname === '/group/new/size' ||
        nextLocation.pathname === '/group/new/frame';

      return historyAction === 'POP' || isEarlierGroupStep;
    },
  );

  const isHost = currentRoom?.host_account_id === String(user?.id);
  const canCreateGroupMedia = isHost;
  const isWaitingForHost = currentRoom?.edit_policy === 'host_only' && !isHost;
  const currentRoomRef = useRef(currentRoom);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const frameDetailsRef = useRef<Frame | null>(null);
  const frameImageRef = useRef<HTMLImageElement | null>(null);
  const livekitRoomRef = useRef<LiveKitRoomObj | null>(null);

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = createAudioContext();
    }
    const audioContext = audioContextRef.current;
    if (audioContext?.state === 'suspended') {
      void audioContext.resume().catch((error: unknown) => {
        console.warn('Không thể kích hoạt âm thanh chụp nhóm:', error);
      });
    }
    return audioContext;
  }, []);

  const playCountdownSound = useCallback((remaining: number, isBreak: boolean) => {
    if (remaining <= 0 || lastSoundCountdownRef.current === remaining) return;
    lastSoundCountdownRef.current = remaining;
    if (!soundEnabledRef.current) return;

    const audioContext = getAudioContext();
    if (!audioContext) return;
    playCountdownBeep(audioContext, isBreak ? 660 : remaining === 1 ? 1100 : 880, isBreak ? 0.1 : 0.12);
  }, [getAudioContext]);

  const toggleCaptureSound = useCallback(() => {
    const nextEnabled = !soundEnabledRef.current;
    soundEnabledRef.current = nextEnabled;
    setSoundEnabled(nextEnabled);
    if (nextEnabled) getAudioContext();
  }, [getAudioContext]);

  useEffect(() => () => {
    const audioContext = audioContextRef.current;
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close().catch((error: unknown) => {
        console.warn('Không thể đóng âm thanh chụp nhóm:', error);
      });
    }
  }, []);

  useEffect(() => {
    if (!captureSequenceStarted) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [captureSequenceStarted]);

  useEffect(() => {
    if (!isPostProductionHydrated || !storedGroupSessionRoomId || currentRoom?.id === storedGroupSessionRoomId || !code) return;
    let cancelled = false;
    roomsApi.getByCode(code)
      .then((room) => {
        if (cancelled) return;
        if (room.status === 'completed') {
          clearPostProductionSession(room.id);
          navigate(`/group/${code}/result`);
          return;
        }
        setCurrentRoom(room);
      })
      .catch((error: unknown) => {
        if (!cancelled) message.error(error instanceof Error ? error.message : i18n.t('groupCapture.studio.reloadRoomError'));
      });
    return () => {
      cancelled = true;
    };
  }, [
    clearPostProductionSession,
    code,
    currentRoom?.id,
    isPostProductionHydrated,
    navigate,
    setCurrentRoom,
    storedGroupSessionRoomId,
  ]);

  useEffect(() => {
    if (!resumeGroupRoomId || !resumeGroupPhotos || !resumeGroupFrame) return;
    isResumingGroupSessionRef.current = true;
    setPostProduction((current) => current ?? {
      slotPhotoUrls: resumeGroupPhotos,
      frame: resumeGroupFrame,
      recordingId: resumeGroupRecordingId,
      gifId: resumeGroupGifId,
    });
    setPhase('editing');
    resumePostProductionSession();
  }, [
    resumeGroupRoomId,
    resumeGroupPhotos,
    resumeGroupFrame,
    resumeGroupRecordingId,
    resumeGroupGifId,
    resumePostProductionSession,
  ]);

  useEffect(() => {
    if (!postProduction?.slotPhotoUrls.length) return;
    return () => {
      const activeSession = usePostProductionStore.getState().session;
      if (activeSession?.kind === 'group' && activeSession.roomId === currentRoomRef.current?.id) return;
      postProduction.slotPhotoUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [postProduction?.slotPhotoUrls]);

  // Recording refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gifCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStoppedRef = useRef<Promise<void>>(Promise.resolve());
  const recordedChunks = useRef<Blob[]>([]);
  const slotFramesRef = useRef<Map<number, HTMLCanvasElement[]>>(new Map());
  const currentRoundRef = useRef<number>(0);
  const groupVideoSourcesRef = useRef<Map<string, GroupVideoSource>>(new Map());
  const gifSamplingRef = useRef(false);
  const drawIntervalRef = useRef<any>(null);
  const isRecording = useRef(false);

  useEffect(() => {
    currentRoomRef.current = currentRoom;
  }, [currentRoom]);

  useEffect(() => {
    livekitRoomRef.current = livekitRoomObj;
  }, [livekitRoomObj]);

  useEffect(() => {
    postProductionRef.current = postProduction;
  }, [postProduction]);

  useEffect(() => {
    async function fetchFrame() {
      try {
        const frames = await getFrames();
        const frameId = currentRoom?.frame_id || selectedFrameId;
        const found = frames.find(f => f.id === frameId);
        if (found) {
          const frameImage = await loadFrameImage(found.image_url || found.thumbnail_url);
          frameImageRef.current = frameImage;
          frameDetailsRef.current = found;
          setFrameDetails(found);
        }
      } catch (err) {
        console.error('Failed to load frame', err);
      }
    }
    fetchFrame();
  }, [currentRoom, selectedFrameId]);

  useEffect(() => {
    const groupVideoSources = groupVideoSourcesRef.current;
    const slotFrames = slotFramesRef.current;
    let sk: Socket | null = null;
    let lk: LiveKitRoomObj | null = null;
    let detachLocalTrackListener: (() => void) | null = null;
    let isCancelled = false;

    async function init() {
      const captureRoom = currentRoomRef.current;
      if (!isPostProductionHydrated || !captureRoom || !code || isCancelled) return;
      
      const token = useAuthStore.getState().token || localStorage.getItem('accessToken') || '';
      sk = connectRoomSocket(token, captureRoom.id);
      if (isCancelled) {
        sk.disconnect();
        return;
      }
      const serverTimeOffset = await syncServerClock(sk);
      if (isCancelled) return;
      const getServerNow = () => Date.now() + serverTimeOffset;

      sk.on('room:countdown_started', ({ countdownEndsAt, roundIndex: activeRound, totalRounds: rounds }: { countdownEndsAt: number; roundIndex: number; totalRounds: number }) => {
        currentRoundRef.current = activeRound;
        lastSoundCountdownRef.current = null;
        if (activeRound === 0) {
          slotFramesRef.current.clear();
        }
        gifSamplingRef.current = true;
        if (!isCancelled) {
          setBreakCountdown(null);
          setRoundIndex(activeRound);
          setTotalRounds(rounds);
          setCaptureSequenceStarted(true);
        }
        
        // Bắt đầu ghi hình lưới video và sample GIF
        if (canCreateGroupMedia && canvasRef.current && !isRecording.current) {
          isRecording.current = true;
          recordedChunks.current = [];
          let drawCount = 0;
          const ctx = canvasRef.current.getContext('2d');
          if (ctx) {
            let recordingStream: MediaStream | null = null;
            try {
              const stream = canvasRef.current.captureStream(30);
              recordingStream = stream;
              const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
                .find((type) => MediaRecorder.isTypeSupported(type));
              const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
              recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.current.push(e.data); };
              recordingStoppedRef.current = new Promise<void>((resolve) => {
                recorder.addEventListener('stop', () => {
                  stream.getTracks().forEach((track) => track.stop());
                  resolve();
                }, { once: true });
              });
              mediaRecorderRef.current = recorder;
              recorder.start();
            } catch (err) {
              console.error('Recorder setup failed', err);
              recordingStoppedRef.current = Promise.resolve();
              recordingStream?.getTracks().forEach((track) => track.stop());
              message.warning(i18n.t('groupCapture.studio.recordingUnsupported'));
            }

            drawIntervalRef.current = setInterval(() => {
              const videos = Array.from(document.querySelectorAll('.lk-participant-tile video')) as HTMLVideoElement[];
              if (canvasRef.current && videos.length > 0) {
                drawGrid(ctx, videos, canvasRef.current.width, canvasRef.current.height);
              }

              const livekitRoom = livekitRoomRef.current;
              const activeLayout = frameDetailsRef.current?.layout_config;
              if (livekitRoom && activeLayout) {
                const scale = Math.min(
                  1,
                  GROUP_MEDIA_MAX_WIDTH / activeLayout.canvas_width,
                  GROUP_MEDIA_MAX_HEIGHT / activeLayout.canvas_height,
                );
                const outputWidth = Math.round(activeLayout.canvas_width * scale);
                const outputHeight = Math.round(activeLayout.canvas_height * scale);
                const scaleX = outputWidth / activeLayout.canvas_width;
                const scaleY = outputHeight / activeLayout.canvas_height;

                const liveParticipants = [livekitRoom.localParticipant, ...livekitRoom.remoteParticipants.values()];
                const activeAccountIds = new Set<string>();
                liveParticipants.forEach((participant) => {
                  const accountId = participant.identity.split(':')[0];
                  const cameraTrack = participant.getTrackPublication(Track.Source.Camera)?.track;
                  if (!cameraTrack) return;
                  activeAccountIds.add(accountId);
                  const currentSource = groupVideoSources.get(accountId);
                  if (currentSource?.track !== cameraTrack) {
                    if (currentSource) currentSource.track.detach(currentSource.video);
                    const video = document.createElement('video');
                    video.autoplay = true;
                    video.muted = true;
                    video.playsInline = true;
                    cameraTrack.attach(video);
                    void video.play().catch((error: unknown) => {
                      console.warn('Không thể phát camera trong GIF nhóm:', error);
                    });
                    groupVideoSources.set(accountId, { track: cameraTrack, video });
                  }
                });
                groupVideoSources.forEach((source, accountId) => {
                  if (!activeAccountIds.has(accountId)) {
                    source.track.detach(source.video);
                    groupVideoSources.delete(accountId);
                  }
                });

                drawCount += 1;
                // Thu thập các khung hình cho các ô (slot) tương ứng với lượt chụp hiện tại
                if (gifSamplingRef.current && drawCount % GROUP_GIF_SAMPLE_INTERVAL_TICKS === 0) {
                  const room = currentRoomRef.current;
                  const round = currentRoundRef.current;
                  const maxParticipants = room?.max_participants || 1;
                  const roomParticipants = room?.participants || [];

                  roomParticipants.forEach((participant) => {
                    const pSlotIndex = typeof participant.slot_index === 'number' ? participant.slot_index : 0;
                    const targetSlotIndex = round * maxParticipants + pSlotIndex;
                    if (targetSlotIndex >= activeLayout.slots.length) return;

                    let video = groupVideoSources.get(participant.account_id)?.video;
                    if (
                      (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) &&
                      String(user?.id) === participant.account_id &&
                      localVideoRef.current &&
                      localVideoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
                    ) {
                      video = localVideoRef.current;
                    }
                    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

                    const slot = activeLayout.slots[targetSlotIndex];
                    const destW = Math.max(1, Math.round(slot.width * scaleX));
                    const destH = Math.max(1, Math.round(slot.height * scaleY));

                    const slotCanvas = document.createElement('canvas');
                    slotCanvas.width = destW;
                    slotCanvas.height = destH;
                    const sCtx = slotCanvas.getContext('2d');
                    if (sCtx) {
                      drawImageCover(sCtx, video, { x: 0, y: 0, width: destW, height: destH });
                      const existing = slotFramesRef.current.get(targetSlotIndex) || [];
                      if (existing.length >= FRAMES_PER_SLOT) {
                        existing.shift();
                      }
                      existing.push(slotCanvas);
                      slotFramesRef.current.set(targetSlotIndex, existing);
                    }
                  });
                }
              }
            }, 33);
          }
        }

        const timer = setInterval(() => {
          if (isCancelled) {
            clearInterval(timer);
            return;
          }
          const remaining = Math.ceil((countdownEndsAt - getServerNow()) / 1000);
          setCountdown(remaining > 0 ? remaining : null);
          playCountdownSound(remaining, false);
          if (remaining <= 0) clearInterval(timer);
        }, 100);
        const remaining = Math.ceil((countdownEndsAt - getServerNow()) / 1000);
        setCountdown(remaining > 0 ? remaining : null);
        playCountdownSound(remaining, false);
      });

      sk.on('room:break_started', ({ breakEndsAt }: { breakEndsAt: number }) => {
        gifSamplingRef.current = false;
        lastSoundCountdownRef.current = null;
        setCountdown(null);
        const updateBreakCountdown = () => {
          const remaining = Math.ceil((breakEndsAt - getServerNow()) / 1000);
          setBreakCountdown(remaining > 0 ? remaining : null);
          playCountdownSound(remaining, true);
          if (remaining <= 0) clearInterval(timer);
        };
        const timer = setInterval(updateBreakCountdown, 100);
        updateBreakCountdown();
      });

      sk.on('room:capture_trigger', ({ triggerAt, roundIndex: activeRound, totalRounds: rounds }: { triggerAt: number; roundIndex: number; totalRounds: number }) => {
        const wait = Math.max(0, triggerAt - getServerNow());

        setTimeout(async () => {
          if (isCancelled) return;
          gifSamplingRef.current = false;
          setCountdown(null);
          setBreakCountdown(null);
          setFlash(true);
          if (soundEnabledRef.current) {
            const audioContext = getAudioContext();
            if (audioContext) playShutterSound(audioContext);
          }
          lastSoundCountdownRef.current = null;
          setTimeout(() => setFlash(false), 220);

          // Keep the shared recording alive until the final round.
          if (canCreateGroupMedia && activeRound === rounds - 1) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            if (drawIntervalRef.current) clearInterval(drawIntervalRef.current);
            isRecording.current = false;
          }

          if (!localVideoRef.current) return;
          try {
            const jpeg = await grabJpeg(localVideoRef.current);
            let success = false;
            for (let i = 0; i < 2; i++) {
              if (isCancelled) break;
              try {
                await roomsApi.uploadCapture(captureRoom.id, jpeg, activeRound);
                success = true;
                break;
              } catch (e) {
                console.error('Upload fail retry', e);
              }
            }
            if (!isCancelled && success) {
              message.success(i18n.t('groupCapture.studio.capturedToast'));
            } else if (!isCancelled) {
              message.error(i18n.t('groupCapture.studio.uploadCaptureError'));
            }
          } catch (e) {
            console.error(e);
          }
        }, wait);
      });

      sk.on('room:participant_captured', ({ slotIndex }: { slotIndex: number }) => {
        if (!isCancelled) {
          setCapturedSlots((previous) => new Set(previous).add(slotIndex));
        }
      });

      sk.on('room:editing_progress', (progress: {
        readyCount: number;
        totalCount: number;
        recordingId?: string;
        gifId?: string;
      }) => {
        if (!isCancelled) {
          setEditingPreparationProgress({
            readyCount: progress.readyCount,
            totalCount: progress.totalCount,
          });
          if (progress.recordingId || progress.gifId) {
            setPostProduction((current) => current ? {
              ...current,
              recordingId: progress.recordingId ?? current.recordingId,
              gifId: progress.gifId ?? current.gifId,
            } : current);
            updateGroupMedia(captureRoom.id, progress.recordingId, progress.gifId);
          }
        }
      });

      sk.on('room:editing_ready', (media: { recordingId?: string; gifId?: string }) => {
        if (!isCancelled && captureRoom.edit_policy === 'all_participants') {
          const prepared = postProductionRef.current;
          const currentSession = usePostProductionStore.getState().session;
          const hasActiveSession = currentSession?.kind === 'group'
            && currentSession.roomId === captureRoom.id
            && currentSession.ownerAccountId === String(user?.id);
          if (prepared && user?.id && !hasActiveSession) {
            startPostProductionSession({
              kind: 'group',
              ownerAccountId: String(user.id),
              roomId: captureRoom.id,
              roomCode: code ?? captureRoom.room_code,
              editPolicy: captureRoom.edit_policy,
              photos: prepared.slotPhotoUrls,
              frame: prepared.frame,
              recordingId: media?.recordingId ?? prepared.recordingId,
              gifId: media?.gifId ?? prepared.gifId,
              draft: createEmptyPhotoEditorDraft(prepared.slotPhotoUrls.length),
            });
          }
          if (media?.recordingId || media?.gifId) {
            setPostProduction((current) => current ? {
              ...current,
              recordingId: media.recordingId ?? current.recordingId,
              gifId: media.gifId ?? current.gifId,
            } : current);
            updateGroupMedia(captureRoom.id, media.recordingId, media.gifId);
          }
          setPhase('editing');
        }
      });

      sk.on('room:all_captured', async ({ roomId, slots }: any) => {
        setCaptureSequenceStarted(false);
        const canEditResult = isHost || captureRoom.edit_policy === 'all_participants';
        if (!canEditResult) {
          if (captureRoom.edit_policy === 'host_only' && user?.id) {
            startPostProductionSession({
              kind: 'group-info',
              ownerAccountId: String(user.id),
              roomId,
              roomCode: code ?? captureRoom.room_code,
              editPolicy: 'host_only',
            });
          }
          if (!isCancelled) setPhase('composing');
          return;
        }

        if (!isCancelled) setPhase('composing');
        try {
          if (canCreateGroupMedia) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            if (drawIntervalRef.current) {
              clearInterval(drawIntervalRef.current);
              drawIntervalRef.current = null;
            }
            isRecording.current = false;
            gifSamplingRef.current = false;
          }
          await recordingStoppedRef.current;
          const frames = await getFrames();
          const frameId = captureRoom.frame_id || selectedFrameId;
          const frame = frames.find(f => f.id === frameId);
          if (!frame) throw new Error(i18n.t('groupCapture.studio.frameNotFoundError'));

          const orderedSlots = [...slots].sort((a: { slotIndex: number }, b: { slotIndex: number }) => a.slotIndex - b.slotIndex);
          const captureBlobs = await Promise.all(
            orderedSlots.map((slot: { slotIndex: number }) => roomsApi.getCapture(roomId, slot.slotIndex))
          );
          const images = await Promise.all(captureBlobs.map((blob) => createImageBitmap(blob)));

          if (isCancelled) return;
          const { originalBlob } = await composeGroupPhoto({
            images,
            layout: frame.layout_config,
            frameImageUrl: frame.image_url || frame.thumbnail_url || 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
          });

          if (isCancelled) return;
          const slotPhotoUrls = captureBlobs.map((blob) => URL.createObjectURL(blob));
          const composedPostProduction = {
            slotPhotoUrls,
            frame,
          };
          postProductionRef.current = composedPostProduction;
          setPostProduction(composedPostProduction);
          // Thành viên thường báo sẵn sàng ngay; host đợi upload xong Video & GIF rồi mới mở barrier chỉnh sửa.
          if (captureRoom.edit_policy === 'all_participants' && !canCreateGroupMedia) {
            setIsLocallyPreparedForEditing(true);
            sk?.emit(
              'room:editing_prepared',
              { roomId },
              (progress: { readyCount?: number; totalCount?: number; message?: string } | undefined) => {
                if (!progress?.message) return;
                message.error(progress.message);
              },
            );
          }

          // Upload Video and GIF (chạy song song để giảm thời gian chờ)
          let videoId: string | undefined, gifId: string | undefined;
          const userToken = useAuthStore.getState().token || localStorage.getItem('accessToken');

          const uploadVideoTask = (async () => {
            if (!canCreateGroupMedia || !user?.id || recordedChunks.current.length === 0) return;
            const recordedMime = mediaRecorderRef.current?.mimeType || recordedChunks.current[0]?.type || 'video/webm';
            const videoExt = recordedMime.includes('mp4') ? 'mp4' : 'webm';
            const videoBlob = new Blob(recordedChunks.current, { type: recordedMime });
            const vf = new FormData();
            vf.append('accountId', String(user.id));
            vf.append('file', videoBlob, `recording.${videoExt}`);
            try {
              const vr = await axios.post(`${API}/recordings`, vf, {
                headers: { Authorization: `Bearer ${userToken}` },
                timeout: 120000,
              });
              videoId = vr.data.id;
            } catch (err) {
              console.error('Upload video hậu trường nhóm thất bại:', err);
              message.warning(i18n.t('groupCapture.studio.uploadVideoWarning'));
            }
          })();

          const uploadGifTask = (async () => {
            const activeLayout = frame.layout_config;
            const activeFrame = frameImageRef.current || await loadFrameImage(frame.image_url || frame.thumbnail_url);
            const gifCanvas = gifCanvasRef.current || document.createElement('canvas');
            const gifCtx = gifCanvas.getContext('2d');
            const hasSlotFrames = Array.from(slotFramesRef.current.values()).some((f) => f.length > 0);

            if (canCreateGroupMedia && user?.id && gifCtx && activeLayout && activeFrame && (hasSlotFrames || images.length > 0)) {
              const scale = Math.min(
                1,
                GROUP_MEDIA_MAX_WIDTH / activeLayout.canvas_width,
                GROUP_MEDIA_MAX_HEIGHT / activeLayout.canvas_height,
              );
              const outputWidth = Math.round(activeLayout.canvas_width * scale);
              const outputHeight = Math.round(activeLayout.canvas_height * scale);
              gifCanvas.width = outputWidth;
              gifCanvas.height = outputHeight;

              let maxFrames = 0;
              for (let s = 0; s < activeLayout.slots.length; s++) {
                const count = slotFramesRef.current.get(s)?.length || 0;
                if (count > maxFrames) maxFrames = count;
              }
              const numFrames = Math.max(maxFrames, 1);

              const finalGifFrames: string[] = [];
              for (let f = 0; f < numFrames; f++) {
                drawComposedGifFrame(
                  gifCtx,
                  activeLayout,
                  activeFrame,
                  slotFramesRef.current,
                  images,
                  f,
                  outputWidth,
                  outputHeight,
                );
                finalGifFrames.push(gifCanvas.toDataURL('image/jpeg', 0.8));
              }

              await new Promise<void>((resolve) => {
                gifshot.createGIF({
                  images: finalGifFrames,
                  gifWidth: outputWidth,
                  gifHeight: outputHeight,
                  interval: GROUP_GIF_FRAME_INTERVAL,
                  numFrames: finalGifFrames.length,
                }, async (obj: any) => {
                  if (!obj.error) {
                    try {
                      const res = await fetch(obj.image);
                      const gifBlob = await res.blob();
                      const gf = new FormData();
                      gf.append('accountId', String(user.id));
                      gf.append('gifType', 'standard');
                      gf.append('file', gifBlob, 'animated.gif');
                      const gr = await axios.post(`${API}/gifs`, gf, {
                        headers: { Authorization: `Bearer ${userToken}` },
                        timeout: 120000,
                      });
                      gifId = gr.data.id;
                    } catch (err) {
                      console.error('Upload GIF nhóm thất bại:', err);
                      message.warning(i18n.t('groupCapture.studio.uploadGifWarning'));
                    }
                  } else {
                    console.error('Tạo GIF nhóm thất bại:', obj.errorMsg || obj.error);
                    message.warning(i18n.t('groupCapture.studio.createGifWarning'));
                  }
                  resolve();
                });
              });
              slotFramesRef.current.clear();
            } else if (canCreateGroupMedia) {
              message.warning(i18n.t('groupCapture.studio.noGifFramesWarning'));
            }
          })();

          await Promise.all([uploadVideoTask, uploadGifTask]);

          if (isCancelled) return;
          if (videoId || gifId) {
            const current = postProductionRef.current;
            if (current) {
              const updated = { ...current, recordingId: videoId, gifId };
              postProductionRef.current = updated;
              setPostProduction(updated);
            }
            updateGroupMedia(roomId, videoId, gifId);
          }
          if (captureRoom.edit_policy === 'all_participants' && canCreateGroupMedia) {
            setIsLocallyPreparedForEditing(true);
            sk?.emit(
              'room:editing_prepared',
              {
                roomId,
                ...(videoId ? { recordingId: videoId } : {}),
                ...(gifId ? { gifId } : {}),
              },
              (progress: { readyCount?: number; totalCount?: number; message?: string } | undefined) => {
                if (!progress?.message) return;
                message.error(progress.message);
              },
            );
          }
          if (captureRoom.edit_policy === 'collaborative') {
            await roomsApi.startSharedEditing(roomId, originalBlob, videoId, gifId);
            return;
          }
          if (captureRoom.edit_policy !== 'all_participants') {
            if (user?.id) {
              const prepared = postProductionRef.current;
              if (prepared) {
                startPostProductionSession({
                  kind: 'group',
                  ownerAccountId: String(user.id),
                  roomId,
                  roomCode: code ?? captureRoom.room_code,
                  editPolicy: captureRoom.edit_policy ?? 'host_only',
                  photos: prepared.slotPhotoUrls,
                  frame: prepared.frame,
                  recordingId: prepared.recordingId,
                  gifId: prepared.gifId,
                  draft: createEmptyPhotoEditorDraft(prepared.slotPhotoUrls.length),
                });
              }
            }
            setPhase('editing');
          }
        } catch (e: any) {
          if (!isCancelled) {
            message.error(e.message || i18n.t('groupCapture.studio.composeError'));
            setPhase('idle');
          }
        }
      });

      sk.on('room:voice_ended', (payload?: { reason?: string }) => {
        if (!isCancelled) {
          void endVoiceSession(normalizeVoiceEndReason(payload?.reason));
        }
      });

      sk.on('room:composed_ready', () => {
        if (!isCancelled) {
          void endVoiceSession('room_completed');
          setCaptureSequenceStarted(false);
          clearPostProductionSession(captureRoom.id);
          navigate(`/group/${code}/result`, { replace: true });
        }
      });

      sk.on('room:shared_edit_ready', () => {
        if (!isCancelled) navigate(`/group/${code}/shared-edit`, { replace: true });
      });

      try {
        if (isResumingGroupSessionRef.current) {
          await ensureConnected(captureRoom, { enableCamera: false }).catch(() => undefined);
          return;
        }
        const joinedLk = await ensureConnected(captureRoom, { enableCamera: true });
        if (isCancelled || !joinedLk) {
          return;
        }
        lk = joinedLk;
        livekitRoomRef.current = lk;

        // Attach local camera to hidden video element for high-res snapshot
        if (localVideoRef.current) {
          const attachTrack = () => {
            if (!lk) return;
            const pub = lk.localParticipant.getTrackPublication(Track.Source.Camera);
            if (pub && pub.track && localVideoRef.current) {
              (pub.track as LocalVideoTrack).attach(localVideoRef.current);
            }
          };
          attachTrack();
          lk.localParticipant.on(RoomEvent.LocalTrackPublished, attachTrack);
          detachLocalTrackListener = () => {
            lk?.localParticipant.off(RoomEvent.LocalTrackPublished, attachTrack);
          };
        }
      } catch (e) {
        console.error(e);
      }
    }

    init();

    return () => {
      isCancelled = true;
      detachLocalTrackListener?.();
      if (drawIntervalRef.current) clearInterval(drawIntervalRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      slotFrames.clear();
      groupVideoSources.forEach((source) => source.track.detach(source.video));
      groupVideoSources.clear();
      if (sk) sk.disconnect();
    };
  }, [
    code,
    currentRoom?.id,
    currentRoom?.edit_policy,
    selectedFrameId,
    isPostProductionHydrated,
    isHost,
    canCreateGroupMedia,
    user?.id,
    navigate,
    ensureConnected,
    endVoiceSession,
    startPostProductionSession,
    updateGroupMedia,
    clearPostProductionSession,
    getAudioContext,
    playCountdownSound,
  ]);

  if (!isPostProductionHydrated) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-7xl items-center justify-center px-4 pt-24">
        <Spin size="large" tip={t('groupCapture.studio.restoringSession')} />
      </main>
    );
  }

  if (storedGroupSession && !resumeGroupSession) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-7xl items-center justify-center px-4 pt-24">
        <Spin size="large" tip={t('groupCapture.studio.reloadingRoom')} />
      </main>
    );
  }

  const navigationBlockerModal = (
    <Modal
      title={captureSequenceStarted ? t('groupCapture.studio.blockerCapturingTitle') : t('groupCapture.studio.blockerEditingTitle')}
      open={navigationBlockerState === 'blocked'}
      onOk={() => resetBlockedNavigation?.()}
      onCancel={() => resetBlockedNavigation?.()}
      okText={captureSequenceStarted ? t('groupCapture.studio.blockerCapturingOk') : t('groupCapture.studio.blockerEditingOk')}
      cancelButtonProps={{ style: { display: 'none' } }}
      closable={false}
      maskClosable={false}
      centered
    >
      {captureSequenceStarted
        ? t('groupCapture.studio.blockerCapturingDesc')
        : t('groupCapture.studio.blockerEditingDesc')}
    </Modal>
  );

  if (phase === 'editing' && postProduction) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-7xl px-4 pb-6 pt-24 sm:px-6 md:pt-28">
        {navigationBlockerModal}
        <GroupVoiceControlBar
          participants={currentRoom?.participants ?? []}
          showParticipantBadges
          compact
          className="mb-4"
        />
        <FilterScreen
          photos={postProduction.slotPhotoUrls}
          frame={postProduction.frame}
          enableBackgroundRemoval
          initialDraft={resumeGroupSession?.draft}
          onDraftChange={updateEditorDraft}
          onNext={async (processedCanvas, originalCanvas) => {
            if (!currentRoom) return;
            try {
              setPhase('saving');
              const [originalBlob, processedBlob] = await Promise.all([
                canvasToPngBlob(originalCanvas),
                canvasToPngBlob(processedCanvas),
              ]);
              const latestPostProduction = postProductionRef.current;
              await roomsApi.compose(
                currentRoom.id,
                originalBlob,
                processedBlob,
                latestPostProduction?.recordingId ?? postProduction.recordingId,
                latestPostProduction?.gifId ?? postProduction.gifId,
              );
              if (currentRoom.edit_policy === 'all_participants') {
                clearPostProductionSession(currentRoom.id);
                navigate(`/group/${code}/result`, { replace: true });
              }
            } catch (error) {
              message.error(error instanceof Error ? error.message : t('groupCapture.studio.saveEditError'));
              setPhase('editing');
            }
          }}
        />
      </main>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 pt-24 md:pt-28 relative">
      {navigationBlockerModal}
      <div className="flex justify-between items-center mb-4">
        <Title level={3} className="!m-0">{t('groupCapture.studio.title')}</Title>
        <div className="px-4 py-2 bg-blue-100 text-blue-700 rounded-full font-bold">
          {t('groupCapture.studio.progress', {
            captured: capturedCount,
            total: frameDetails?.layout_config.slots.length ?? currentRoom?.max_participants,
          })}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white/80 px-4 py-3 text-sm">
        <span className="font-semibold text-slate-700">
          {t('groupCapture.studio.roundLabel', { current: roundIndex + 1, total: totalRounds })}
        </span>
        <span className="text-slate-500">
          {t('groupCapture.studio.roundHint', { count: currentRoom?.max_participants })}
        </span>
        <Button
          size="small"
          aria-pressed={soundEnabled}
          onClick={toggleCaptureSound}
          title={t('groupCapture.studio.soundToggleTitle')}
        >
          {t('groupCapture.studio.soundToggleLabel', {
            state: soundEnabled ? t('groupCapture.studio.soundOn') : t('groupCapture.studio.soundOff'),
          })}
        </Button>
      </div>

      <GroupVoiceControlBar
        participants={currentRoom?.participants ?? []}
        showParticipantBadges
        compact
        className="mb-4"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
           <Card className="bg-gray-900 overflow-hidden relative border-0" bodyStyle={{ padding: 0, height: 500 }}>
             {/* Hidden canvas for recording */}
             <canvas ref={canvasRef} width={1280} height={720} className="hidden" />
             {/* Hidden canvas for the frame-based animated GIF */}
             <canvas ref={gifCanvasRef} className="hidden" />
             {/* Hidden video for high-res photo */}
             <video ref={localVideoRef} autoPlay playsInline muted className="hidden" />
             
             {/* Split screen grid */}
             {livekitRoomObj ? (
               <div data-lk-theme="default" className="absolute inset-0 w-full h-full bg-black">
                 <StudioStage onCameraCountChange={setConnectedCameraCount} />
               </div>
             ) : (
               <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                 <Spin size="large" />
                 <div className="mt-4">{t('groupCapture.studio.connectingCamera')}</div>
               </div>
             )}

            {flash && <div className="absolute inset-0 z-50 bg-white pointer-events-none" />}

            {countdown !== null && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/35 text-white backdrop-blur-[2px] animate-fadeIn pointer-events-none">
                <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#89CFF0] bg-black/40 shadow-[0_0_50px_rgba(137,207,240,0.6)] sm:h-32 sm:w-32">
                  <span className="text-6xl font-black drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] animate-pulse sm:text-7xl">{countdown}</span>
                </div>
                <span className="mt-3 rounded-full border border-white/20 bg-black/60 px-4 py-1 text-xs font-bold uppercase tracking-widest backdrop-blur-md">
                  {t('groupCapture.studio.prepareShot', { round: roundIndex + 1 })}
                </span>
              </div>
            )}

            {breakCountdown !== null && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/40 text-white backdrop-blur-[2px] animate-fadeIn pointer-events-none">
                <div className="mb-1 text-base font-black uppercase text-[#FF00FF] drop-shadow-md sm:text-lg">{t('groupCapture.studio.prepareNewPose')}</div>
                <div className="my-2 flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#FF00FF] bg-black/40 shadow-[0_0_40px_rgba(255,0,255,0.6)]">
                  <span className="text-5xl font-black animate-bounce sm:text-6xl">{breakCountdown}</span>
                </div>
                <span className="rounded-full border border-white/20 bg-black/60 px-4 py-1 text-xs font-bold uppercase tracking-wider text-pink-200 backdrop-blur-md">{t('groupCapture.studio.breakHint')}</span>
              </div>
            )}

            {(phase === 'composing' || phase === 'saving') && (
              <div
                className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center text-white z-40"
                style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
              >
                <Spin size="large" />
                <div className="mt-4 font-bold text-lg">
                  {phase === 'saving'
                    ? isWaitingForHost
                      ? t('groupCapture.studio.savingWaitingHost')
                      : t('groupCapture.studio.savingSelf')
                    : isWaitingForHost
                      ? t('groupCapture.studio.composingWaitingHost')
                      : currentRoom?.edit_policy === 'all_participants'
                        ? isLocallyPreparedForEditing
                          ? t('groupCapture.studio.composingSyncingMembers')
                          : t('groupCapture.studio.composingPreparingPersonal')
                        : t('groupCapture.studio.composingDefault')}
                </div>
                {phase === 'composing' &&
                  currentRoom?.edit_policy === 'all_participants' &&
                  isLocallyPreparedForEditing &&
                  editingPreparationProgress.totalCount > 0 && (
                    <div className="mt-2 text-sm text-white/80">
                      {t('groupCapture.studio.preparedMembersProgress', {
                        ready: editingPreparationProgress.readyCount,
                        total: editingPreparationProgress.totalCount,
                      })}
                    </div>
                  )}
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card title={t('groupCapture.studio.frameCardTitle', { name: frameDetails?.name || currentRoom?.frame_id || selectedFrameId })} className="mb-4">
            <div className="bg-gray-100 h-[300px] flex items-center justify-center text-gray-500 rounded overflow-hidden">
              {frameDetails ? (
                <img
                  src={frameDetails.image_url || frameDetails.thumbnail_url}
                  alt={frameDetails.name}
                  className="w-full h-full object-contain drop-shadow-md"
                />
              ) : (
                <Spin tip={t('groupCapture.studio.loadingFrame')} />
              )}
            </div>
          </Card>

          {isHost && !postProduction && phase !== 'composing' ? (
            <>
              <div className="mb-2 text-center text-xs text-slate-500">
                {t('groupCapture.studio.camerasReady', {
                  ready: connectedCameraCount,
                  total: currentRoom?.participants?.length ?? currentRoom?.max_participants,
                })}
              </div>
              <Button
                type="primary"
                size="large"
                block
                className="bg-pink-600 hover:bg-pink-700 h-14 text-lg font-bold"
                onClick={async () => {
                  setCaptureSequenceStarted(true);
                  try {
                    await roomsApi.startCountdown(currentRoom!.id);
                  } catch (error) {
                    setCaptureSequenceStarted(false);
                    message.error(error instanceof Error ? error.message : t('groupCapture.studio.startCaptureError'));
                  }
                }}
                disabled={captureSequenceStarted || countdown !== null || connectedCameraCount < (currentRoom?.participants?.length ?? currentRoom?.max_participants ?? 0)}
              >
                {countdown !== null
                  ? t('groupCapture.studio.btnCountdown', { round: roundIndex + 1 })
                  : captureSequenceStarted
                    ? t('groupCapture.studio.btnWaitingRound', { current: roundIndex + 1, total: totalRounds })
                    : t('groupCapture.studio.btnStart')}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
