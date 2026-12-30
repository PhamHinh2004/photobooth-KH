import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, Input, message, Modal, Spin, Typography } from 'antd';
import axios from 'axios';
import { removeBackground } from '@imgly/background-removal';
import { Layer, Stage, Text as KonvaText, Image as KonvaImage, Transformer } from 'react-konva';
import type Konva from 'konva';
import type { Socket } from 'socket.io-client';
import i18n from '@/shared/i18n';
import { useAuthStore } from '@/shared/stores/auth.store';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import GroupVoiceControlBar from '../components/GroupVoiceControlBar';
import { normalizeVoiceEndReason, useGroupVoice } from '../voice/GroupVoiceContext';
import { roomsApi, type SharedEditDocument, type SharedEditObject } from '../api/rooms.api';
import { connectRoomSocket, syncServerClock } from '../realtime/roomSocket';
import { loadFrameImage } from '../compose/composeGroupPhoto';
import type { Room } from '../types';
import { clearSharedEditReturn, saveSharedEditReturn } from '../sharedEditReturn';
import './GroupSharedEditPage.css';

const { Title, Text } = Typography;
const FONT_CATEGORIES = ['all', 'Sans serif', 'Serif', 'Handwriting', 'Display'] as const;
const GOOGLE_FONTS = [
  { name: 'Be Vietnam Pro', category: 'Sans serif' },
  { name: 'Roboto', category: 'Sans serif' },
  { name: 'Montserrat', category: 'Sans serif' },
  { name: 'Poppins', category: 'Sans serif' },
  { name: 'Nunito', category: 'Sans serif' },
  { name: 'Quicksand', category: 'Sans serif' },
  { name: 'Lato', category: 'Sans serif' },
  { name: 'Inter', category: 'Sans serif' },
  { name: 'DM Sans', category: 'Sans serif' },
  { name: 'Outfit', category: 'Sans serif' },
  { name: 'Josefin Sans', category: 'Sans serif' },
  { name: 'Playfair Display', category: 'Serif' },
  { name: 'Lora', category: 'Serif' },
  { name: 'Merriweather', category: 'Serif' },
  { name: 'Cormorant Garamond', category: 'Serif' },
  { name: 'Bodoni Moda', category: 'Serif' },
  { name: 'DM Serif Display', category: 'Serif' },
  { name: 'Dancing Script', category: 'Handwriting' },
  { name: 'Pacifico', category: 'Handwriting' },
  { name: 'Caveat', category: 'Handwriting' },
  { name: 'Great Vibes', category: 'Handwriting' },
  { name: 'Sacramento', category: 'Handwriting' },
  { name: 'Satisfy', category: 'Handwriting' },
  { name: 'Lobster', category: 'Display' },
  { name: 'Bungee', category: 'Display' },
  { name: 'Righteous', category: 'Display' },
  { name: 'Bebas Neue', category: 'Display' },
  { name: 'Abril Fatface', category: 'Display' },
  { name: 'Fredoka', category: 'Display' },
  { name: 'Lilita One', category: 'Display' },
] as const;
const FONT_SAMPLE = 'Aa Bb 123';
const ICON_STYLES = [
  {
    id: 'emoji',
    label: 'Emoji',
    icons: ['✨', '❤️', '🌸', '🌼', '🌈', '⭐', '💖', '🦋', '👑', '🎀', '📸', '🎉', '🍒', '🍓', '🧸', '☀️', '🌙', '🔥', '💫', '🪩'],
  },
  {
    id: 'retro',
    label: 'Retro Groovy',
    icons: ['fluent-emoji:sunflower', 'fluent-emoji:blossom', 'fluent-emoji:cherry-blossom', 'fluent-emoji:rainbow', 'fluent-emoji:sparkles', 'fluent-emoji:mirror-ball', 'fluent-emoji:victory-hand', 'fluent-emoji:cherries', 'fluent-emoji:mushroom', 'fluent-emoji:partying-face', 'fluent-emoji:sparkling-heart', 'fluent-emoji:lipstick'],
  },
  {
    id: 'isometric',
    label: 'Isometric',
    icons: ['fluent-emoji:brick', 'fluent-emoji:puzzle-piece', 'fluent-emoji:package', 'fluent-emoji:desktop-computer', 'fluent-emoji:laptop', 'fluent-emoji:joystick', 'fluent-emoji:keyboard', 'fluent-emoji:toolbox', 'fluent-emoji:gear', 'fluent-emoji:rocket', 'fluent-emoji:automobile', 'fluent-emoji:books'],
  },
  {
    id: 'hand-drawn',
    label: 'Hand-drawn',
    icons: ['openmoji:sparkles', 'openmoji:smiling-face-with-smiling-eyes', 'openmoji:cat-face', 'openmoji:dog-face', 'openmoji:rabbit-face', 'openmoji:cherry-blossom', 'openmoji:tulip', 'openmoji:sunflower', 'openmoji:star', 'openmoji:heart-suit', 'openmoji:camera', 'openmoji:rainbow'],
  },
  {
    id: '3d',
    label: '3D Depth',
    icons: ['fluent-emoji:red-heart', 'fluent-emoji:sparkles', 'fluent-emoji:fire', 'fluent-emoji:smiling-face-with-heart-eyes', 'fluent-emoji:star', 'fluent-emoji:crown', 'fluent-emoji:gem-stone', 'fluent-emoji:party-popper', 'fluent-emoji:balloon', 'fluent-emoji:camera-with-flash', 'fluent-emoji:butterfly', 'fluent-emoji:teddy-bear'],
  },
] as const;
const FONT_CSS_URL = (fontFamily: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily).replace(/%20/g, '+')}&display=swap`;
const googleFontLoads = new Map<string, Promise<void>>();

function clearSharedEditReturnSafely(accountId?: string) {
  if (!accountId) return;
  try {
    clearSharedEditReturn(accountId);
  } catch (error) {
    console.error('Không thể xóa lối tắt edit chung:', error);
    message.error(error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.clearReturnError'));
  }
}

function loadGoogleFont(fontFamily: string) {
  const cached = googleFontLoads.get(fontFamily);
  if (cached) return cached;
  const load = new Promise<void>((resolve, reject) => {
    const link = window.document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_CSS_URL(fontFamily);
    link.onload = () => {
      void window.document.fonts.load(`700 24px "${fontFamily}"`, FONT_SAMPLE).then(() => resolve(), reject);
    };
    link.onerror = () => reject(new Error(i18n.t('groupCapture.sharedEdit.fonts.googleLoadError', { fontFamily })));
    window.document.head.appendChild(link);
  });
  googleFontLoads.set(fontFamily, load);
  void load.catch(() => googleFontLoads.delete(fontFamily));
  return load;
}

function getIconUrl(icon: string) {
  return `https://api.iconify.design/${icon.replace(':', '/')}.svg`;
}

let textMeasureContext: CanvasRenderingContext2D | null | undefined;

function getSharedObjectWidth(object: SharedEditObject) {
  if (object.type === 'image') return object.fontSize;
  if (textMeasureContext === undefined) {
    textMeasureContext = window.document.createElement('canvas').getContext('2d');
  }
  if (!textMeasureContext) return Math.max(object.fontSize, object.value.length * object.fontSize * 0.6);

  const fontFamily = object.type === 'text' ? object.fontFamily || 'Arial' : 'Arial';
  const fontWeight = object.type === 'text' ? object.fontWeight || 700 : 400;
  textMeasureContext.font = `${fontWeight >= 600 ? 'bold' : 'normal'} ${object.fontSize}px "${fontFamily}"`;
  return Math.max(1, textMeasureContext.measureText(object.value).width + (object.type === 'text' ? 6 : 0));
}

type SharedLock = { objectId: string; accountId: string };
type SharedTransformProps = { x: number; y: number; fontSize: number; rotation: number; flipX: boolean };
type SharedOperation =
  | { type: 'add'; object: Omit<SharedEditObject, 'createdBy'> }
  | { type: 'update'; id: string; props: Record<string, unknown> }
  | { type: 'remove'; id: string };

function useImage(url: string | null, onError: (message: string) => void) {
  const [loadedImage, setLoadedImage] = useState<{ url: string; image: HTMLImageElement } | null>(null);

  useEffect(() => {
    let active = true;
    if (!url) return;
    void loadFrameImage(url).then((loaded) => {
      if (active) setLoadedImage({ url, image: loaded });
    }).catch((error: unknown) => {
      if (active) {
        const detail = error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.canvasImageLoadError');
        onError(detail);
        message.error(detail);
      }
    });
    return () => { active = false; };
  }, [onError, url]);

  return loadedImage?.url === url ? loadedImage.image : null;
}

function useImages(urls: string[], onError: (message: string) => void) {
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});
  const key = urls.join('|');

  useEffect(() => {
    let active = true;
    const uniqueUrls = [...new Set(key ? key.split('|') : [])];
    if (!uniqueUrls.length) return;

    void Promise.all(uniqueUrls.map(async (url) => {
      const image = await loadFrameImage(url);
      return [url, image] as const;
    })).then((entries) => {
      if (active) setImages(Object.fromEntries(entries));
    }).catch((error: unknown) => {
      if (!active) return;
      const detail = error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.iconLoadError');
      onError(detail);
      message.error(detail);
    });

    return () => { active = false; };
  }, [key, onError]);

  return key ? images : {};
}

export default function GroupSharedEditPage() {
  const { t } = useTranslation();
  const { code } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [room, setRoom] = useState<Room | null>(null);
  const [document, setDocument] = useState<SharedEditDocument | null>(null);
  const [locks, setLocks] = useState<SharedLock[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [canvasAssetError, setCanvasAssetError] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textValue, setTextValue] = useState('');
  const [textColor, setTextColor] = useState('#d946ef');
  const [textFont, setTextFont] = useState('Dancing Script');
  const [textWeight, setTextWeight] = useState(700);
  const [fontCategory, setFontCategory] = useState<(typeof FONT_CATEGORIES)[number]>('all');
  const [fontQuery, setFontQuery] = useState('');
  const [fontLoading, setFontLoading] = useState(false);
  const [fontError, setFontError] = useState<string | null>(null);
  const [iconQuery, setIconQuery] = useState('');
  const [iconResults, setIconResults] = useState<string[]>([]);
  const [iconSearchLoading, setIconSearchLoading] = useState(false);
  const [customIconLoading, setCustomIconLoading] = useState(false);
  const [customIconProgress, setCustomIconProgress] = useState(0);
  const [activeIconStyle, setActiveIconStyle] = useState<(typeof ICON_STYLES)[number]['id'] | 'custom'>('emoji');
  const [outlineColor, setOutlineColor] = useState('#ffffff');
  const [outlineWidth, setOutlineWidth] = useState(4);
  const socketRef = useRef<Socket | null>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const selectedNodeRef = useRef<Konva.Node | null>(null);
  const transformLockStateRef = useRef(new Map<string, 'pending' | 'acquired' | 'denied'>());
  const pendingTransformRef = useRef(new Map<string, SharedTransformProps>());
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const [stageViewport, setStageViewport] = useState({ width: 0, height: 0 });
  const { ensureConnected, endVoiceSession } = useGroupVoice();
  const [backendExpired, setBackendExpired] = useState(false);
  const serverClockOffsetRef = useRef(0);
  const expirySyncRequestedRef = useRef(false);
  const finalizedRef = useRef(false);
  const reportCanvasAssetError = useCallback((error: string) => {
    setCanvasAssetError(error);
  }, []);
  const baseImage = useImage(document?.baseImageUrl ?? null, reportCanvasAssetError);
  const frameImage = useImage(
    document?.baseIncludesFrame === false ? document.frameImageUrl : null,
    reportCanvasAssetError,
  );
  const customImageUrls = useMemo(
    () => document?.objects.filter((item) => item.type === 'image').map((item) => item.value) ?? [],
    [document?.objects],
  );
  const customImages = useImages(customImageUrls, reportCanvasAssetError);
  const sharedFonts = useMemo(
    () => [...new Set(document?.objects
      .filter((item) => item.type === 'text' && item.fontFamily)
      .map((item) => item.fontFamily!)
      .filter((font) => !['Arial', 'Georgia', 'serif', 'sans-serif', 'monospace', 'Trebuchet MS', 'Courier New'].includes(font)) ?? [])],
    [document?.objects],
  );

  const isHost = room?.host_account_id === String(user?.id);
  const isEditable = document?.status === 'editing' && !backendExpired && remainingSeconds > 0;
  const navigationBlocker = useBlocker(({ currentLocation, nextLocation, historyAction }) => {
    if (nextLocation.pathname === currentLocation.pathname) return false;
    if (!document || document.status === 'finalized') return false;
    if (nextLocation.pathname === `/group/${code}/result`) return false;

    const isEarlierGroupStep =
      nextLocation.pathname === `/group/${code}/studio` ||
      nextLocation.pathname === `/group/${code}/lobby` ||
      nextLocation.pathname === `/group/join/${code}` ||
      nextLocation.pathname === '/group/new' ||
      nextLocation.pathname === '/group/new/size' ||
      nextLocation.pathname === '/group/new/frame';

    return historyAction === 'POP' || isEarlierGroupStep;
  });
  const selectedObject = useMemo(
    () => document?.objects.find((item) => item.id === selectedId) ?? null,
    [document?.objects, selectedId],
  );
  const selectedObjectImage = selectedObject?.type === 'image' ? customImages[selectedObject.value] : null;
  const canManageSelectedObject = selectedObject
    ? (!selectedObject.createdBy || selectedObject.createdBy === String(user?.id) || isHost)
    : false;
  const canResizeSelectedObject = Boolean(
    selectedObject && (selectedObject.type === 'image' || canManageSelectedObject),
  );
  const selectedLockedByOther = selectedObject
    ? locks.some((lock) => lock.objectId === selectedObject.id && lock.accountId !== String(user?.id))
    : false;
  const stageScale = document && stageViewport.width > 0 && stageViewport.height > 0
    ? Math.min(
      1,
      stageViewport.width / document.canvasWidth,
      stageViewport.height / document.canvasHeight,
    )
    : 1;
  const selectedIconScreenSize = selectedObject?.type === 'image'
    ? selectedObject.fontSize * stageScale
    : null;
  const selectionAnchorSize = selectedIconScreenSize === null
    ? 14
    : Math.max(6, Math.min(10, selectedIconScreenSize * 0.08));
  const selectionBorderWidth = selectedIconScreenSize === null
    ? 2
    : Math.max(0.75, Math.min(1.25, selectedIconScreenSize * 0.012));
  const visibleFonts = useMemo(
    () => GOOGLE_FONTS.filter((font) =>
      (fontCategory === 'all' || font.category === fontCategory)
      && font.name.toLocaleLowerCase().includes(fontQuery.trim().toLocaleLowerCase()),
    ),
    [fontCategory, fontQuery],
  );

  useEffect(() => {
    if (!code || !user?.id) return;
    try {
      saveSharedEditReturn(String(user.id), code);
    } catch (error) {
      message.error(error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.saveReturnError'));
    }
  }, [code, user?.id]);

  useEffect(() => {
    if (!sharedFonts.length) return;
    void Promise.all(sharedFonts.map(loadGoogleFont)).catch((error: unknown) => {
      message.error(error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.sharedFontsLoadError'));
    });
  }, [sharedFonts]);

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;

    const node = selectedNodeRef.current;
    transformer.nodes(
      node && isEditable && canResizeSelectedObject && !selectedLockedByOther ? [node] : [],
    );
    transformer.getLayer()?.batchDraw();
  }, [canResizeSelectedObject, isEditable, selectedLockedByOther, selectedId, selectedObject, selectedObjectImage]);

  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container) return;

    const updateViewport = () => {
      const viewport = {
        width: Math.max(0, container.clientWidth - 20),
        height: Math.max(0, Math.min(window.innerHeight * 0.72, 900)),
      };
      setStageViewport((current) => (
        current.width === viewport.width && current.height === viewport.height ? current : viewport
      ));
    };
    const initialMeasure = window.requestAnimationFrame(updateViewport);
    const observer = new ResizeObserver(updateViewport);
    observer.observe(container);
    window.addEventListener('resize', updateViewport);
    return () => {
      window.cancelAnimationFrame(initialMeasure);
      observer.disconnect();
      window.removeEventListener('resize', updateViewport);
    };
  }, [baseImage, document?.canvasHeight, document?.canvasWidth, frameImage, loading]);

  useEffect(() => {
    let interval: number | undefined;
    if (customIconLoading) {
      setCustomIconProgress(0);
      interval = window.setInterval(() => {
        setCustomIconProgress((current) => {
          if (current < 22) return current + 4;
          if (current < 52) return current + 2;
          if (current < 82) return current + 1;
          if (current < 96) return current + 0.5;
          return current;
        });
      }, 120);
    } else {
      setCustomIconProgress(100);
    }
    return () => {
      if (interval) window.clearInterval(interval);
    };
  }, [customIconLoading]);

  const normalizeSharedObject = useCallback((object: SharedEditObject | Omit<SharedEditObject, 'createdBy'>) => ({
    ...object,
    flipX: object.flipX ?? false,
    createdBy: 'createdBy' in object ? (object.createdBy ?? String(user?.id ?? '')) : String(user?.id ?? ''),
  }), [user?.id]);

  const applyOperation = useCallback((operation: SharedOperation) => {
    const socket = socketRef.current;
    if (!socket) {
      message.error(i18n.t('groupCapture.sharedEdit.canvasDisconnectedOp'));
      return;
    }
    socket.emit('shared:op', { roomId: room?.id, operation }, (response: { seq?: number; message?: string }) => {
      if (!response || !Number.isInteger(response.seq)) {
        message.error(response?.message || i18n.t('groupCapture.sharedEdit.syncOpError'));
      }
    });
  }, [room?.id]);

  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;
    const init = async () => {
      if (!code) return;
      try {
        const loadedRoom = await roomsApi.getByCode(code);
        if (cancelled) return;
        if (loadedRoom.edit_policy !== 'collaborative') {
          clearSharedEditReturnSafely(user?.id ? String(user.id) : undefined);
          message.info(i18n.t('groupCapture.sharedEdit.notCollaborativeInfo'));
          navigate(`/group/${code}/studio`, { replace: true });
          return;
        }
        const snapshot = await roomsApi.sharedDocument(loadedRoom.id);
        if (cancelled) return;
        if (snapshot.status === 'finalized') {
          void endVoiceSession('shared_edit_finalized');
          clearSharedEditReturnSafely(user?.id ? String(user.id) : undefined);
          navigate(`/group/${code}/result`, { replace: true });
          return;
        }
        if (snapshot.serverNow) {
          serverClockOffsetRef.current = Date.parse(snapshot.serverNow) - Date.now();
        }
        const alreadyExpired = Boolean(snapshot.isExpired);
        setBackendExpired(alreadyExpired);
        expirySyncRequestedRef.current = alreadyExpired;
        if (alreadyExpired) {
          void endVoiceSession('shared_edit_expired');
        } else {
          void ensureConnected(loadedRoom, { enableCamera: false }).catch(() => undefined);
        }
        setRoom(loadedRoom);
        setDocument({
          ...snapshot,
          objects: snapshot.objects.map((object) => normalizeSharedObject(object)),
        });
        const token = useAuthStore.getState().token || localStorage.getItem('accessToken') || '';
        socket = connectRoomSocket(token, loadedRoom.id);
        socketRef.current = socket;
        void syncServerClock(socket).then((offset) => {
          if (!cancelled) serverClockOffsetRef.current = offset;
        });

        socket.on('connect', () => {
          socket?.emit('shared:join', loadedRoom.id, (reply: { document?: SharedEditDocument; locks?: SharedLock[] }) => {
            if (reply?.document) setDocument(reply.document);
            if (reply?.locks) setLocks(reply.locks);
          });
        });
        socket.on('shared:op_applied', (payload: { seq: number; by: string; operation: SharedOperation }) => {
          setDocument((current) => {
            if (!current || payload.seq <= current.seq) return current;
            if (payload.seq !== current.seq + 1) {
              void roomsApi.sharedDocument(loadedRoom.id).then((snapshot) => setDocument({
                ...snapshot,
                objects: snapshot.objects.map((object) => normalizeSharedObject(object)),
              })).catch(() => {
                message.error(i18n.t('groupCapture.sharedEdit.canvasOutOfSync'));
              });
              return current;
            }
            const objects = [...current.objects];
            const operation = payload.operation;
            if (operation.type === 'add') {
              objects.push(normalizeSharedObject({
                ...operation.object,
                createdBy: payload.by,
              }));
            }
            if (operation.type === 'update') {
              const index = objects.findIndex((item) => item.id === operation.id);
              if (index >= 0) {
                objects[index] = normalizeSharedObject({
                  ...objects[index],
                  ...operation.props,
                  createdBy: objects[index].createdBy ?? payload.by,
                } as SharedEditObject);
              }
            }
            if (operation.type === 'remove') {
              const index = objects.findIndex((item) => item.id === operation.id);
              if (index >= 0) objects.splice(index, 1);
            }
            return { ...current, objects, seq: payload.seq };
          });
        });
        socket.on('shared:locks', setLocks);
        socket.on('shared:move', (move: { objectId: string; x: number; y: number }) => {
          setDocument((current) => current ? {
            ...current,
            objects: current.objects.map((item) =>
              item.id === move.objectId ? { ...item, x: move.x, y: move.y } : item,
            ),
          } : current);
        });
        socket.on('room:shared_edit_expired', (payload?: { serverNow?: string }) => {
          if (payload?.serverNow) {
            serverClockOffsetRef.current = Date.parse(payload.serverNow) - Date.now();
          }
          setBackendExpired(true);
          setRemainingSeconds(0);
          void endVoiceSession('shared_edit_expired');
        });
        socket.on('room:voice_ended', (payload?: { reason?: string }) => {
          void endVoiceSession(normalizeVoiceEndReason(payload?.reason));
        });
        socket.on('room:composed_ready', () => {
          void endVoiceSession('shared_edit_finalized');
          clearSharedEditReturnSafely(user?.id ? String(user.id) : undefined);
          navigate(`/group/${code}/result`, { replace: true });
        });
      } catch (error) {
        if (!cancelled) {
          message.error(error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.openCanvasError'));
          navigate(`/group/${code}/studio`, { replace: true });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
      socketRef.current = null;
      socket?.disconnect();
    };
  }, [code, endVoiceSession, ensureConnected, navigate, user?.id]);

  useEffect(() => {
    const editEndsAt = document?.editEndsAt;
    if (!editEndsAt) return;
    const updateCountdown = () => {
      const serverNow = Date.now() + serverClockOffsetRef.current;
      const remaining = Math.max(0, Math.ceil((new Date(editEndsAt).getTime() - serverNow) / 1000));
      setRemainingSeconds(remaining);

      if (
        remaining === 0 &&
        !backendExpired &&
        room?.id &&
        document?.status === 'editing' &&
        !expirySyncRequestedRef.current
      ) {
        expirySyncRequestedRef.current = true;
        void roomsApi.sharedDocument(room.id)
          .then((fresh) => {
            if (fresh.serverNow) {
              serverClockOffsetRef.current = Date.parse(fresh.serverNow) - Date.now();
            }
            if (fresh.status === 'finalized') {
              void endVoiceSession('shared_edit_finalized');
              clearSharedEditReturnSafely(user?.id ? String(user.id) : undefined);
              navigate(`/group/${code}/result`, { replace: true });
              return;
            }
            if (fresh.isExpired) {
              setBackendExpired(true);
              void endVoiceSession('shared_edit_expired');
              return;
            }
            expirySyncRequestedRef.current = false;
          })
          .catch(() => {
            expirySyncRequestedRef.current = false;
          });
      }
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [backendExpired, code, document?.editEndsAt, document?.status, endVoiceSession, navigate, room?.id, user?.id]);

  const finishEditing = useCallback(async () => {
    if (!room || !document || finishing || finalizedRef.current) return;
    const serverNow = Date.now() + serverClockOffsetRef.current;
    if (!isHost && !backendExpired && serverNow < new Date(document.editEndsAt).getTime()) return;
    const stage = stageRef.current;
    if (!stage || !baseImage || (document.baseIncludesFrame === false && !frameImage)) {
      message.error(i18n.t('groupCapture.sharedEdit.canvasNotReadyFinalize'));
      return;
    }
    finalizedRef.current = true;
    setFinishing(true);
    try {
      await Promise.all(sharedFonts.map(loadGoogleFont));
      await window.document.fonts.ready;
      const transformer = transformerRef.current;
      const wasTransformerVisible = Boolean(transformer?.visible());
      transformer?.hide();
      let dataUrl: string;
      try {
        dataUrl = stage.toDataURL({ mimeType: 'image/png', pixelRatio: 1 / stageScale });
      } finally {
        if (wasTransformerVisible) transformer?.show();
        transformer?.getLayer()?.batchDraw();
      }
      const renderedImage = new Image();
      renderedImage.src = dataUrl;
      await renderedImage.decode();
      const outputCanvas = window.document.createElement('canvas');
      outputCanvas.width = document.canvasWidth;
      outputCanvas.height = document.canvasHeight;
      const context = outputCanvas.getContext('2d');
      if (!context) throw new Error(i18n.t('groupCapture.sharedEdit.createResultError'));
      context.drawImage(renderedImage, 0, 0, outputCanvas.width, outputCanvas.height);
      const image = await new Promise<Blob>((resolve, reject) => {
        outputCanvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error(i18n.t('groupCapture.sharedEdit.exportResultError')));
        }, 'image/png');
      });
      await roomsApi.finalizeSharedEditing(room.id, image, document.seq);
      await endVoiceSession('shared_edit_finalized');
      clearSharedEditReturnSafely(user?.id ? String(user.id) : undefined);
      navigate(`/group/${code}/result`, { replace: true });
    } catch (error) {
      finalizedRef.current = false;
      const apiMessage = axios.isAxiosError<{ message?: string | string[] }>(error)
        ? error.response?.data?.message
        : undefined;
      message.error(
        (Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage)
        || (error instanceof Error ? error.message : i18n.t('groupCapture.sharedEdit.finalizeError')),
      );
    } finally {
      setFinishing(false);
    }
  }, [backendExpired, baseImage, code, document, endVoiceSession, finishing, frameImage, isHost, navigate, room, sharedFonts, stageScale, user?.id]);

  useEffect(() => {
    if (document?.status === 'editing' && backendExpired && !loading) {
      void finishEditing();
    }
  }, [backendExpired, document?.status, finishEditing, loading]);

  const addSticker = (value: string) => {
    if (!document) return;
    const id = crypto.randomUUID();
    applyOperation({
      type: 'add',
      object: {
        id,
        type: 'sticker',
        value,
        x: 0.5 - Math.min(document.canvasWidth * 0.13, 160) / (2 * document.canvasWidth),
        y: 0.5 - Math.min(document.canvasWidth * 0.13, 160) / (2 * document.canvasHeight),
        fontSize: Math.min(document.canvasWidth * 0.13, 160),
        rotation: 0,
      },
    });
    setSelectedId(null);
  };

  const addText = async () => {
    if (!document || !textValue.trim()) return;
    setFontLoading(true);
    setFontError(null);
    try {
      await loadGoogleFont(textFont);
      if (editingTextId && selectedObject?.id === editingTextId && selectedObject.type === 'text') {
        applyOperation({
          type: 'update',
          id: selectedObject.id,
          props: {
            value: textValue.trim(),
            color: textColor,
            fontFamily: textFont,
            fontWeight: textWeight,
          },
        });
      } else {
        const id = crypto.randomUUID();
        applyOperation({
          type: 'add',
          object: {
            id,
            type: 'text',
            value: textValue.trim(),
            x: 0.5,
            y: 0.5,
            fontSize: Math.min(document.canvasWidth * 0.07, 96),
            rotation: 0,
            color: textColor,
            fontFamily: textFont,
            fontWeight: textWeight,
          },
        });
        setSelectedId(null);
      }
      setTextValue('');
      setEditingTextId(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : t('groupCapture.sharedEdit.fonts.loadError');
      setFontError(detail);
      message.error(detail);
    } finally {
      setFontLoading(false);
    }
  };

  const selectFont = async (fontFamily: string) => {
    const normalizedFont = fontFamily.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 .-]{0,79}$/.test(normalizedFont)) {
      message.error(t('groupCapture.sharedEdit.fonts.invalidName'));
      return;
    }
    setFontLoading(true);
    setFontError(null);
    try {
      await loadGoogleFont(normalizedFont);
      setTextFont(normalizedFont);
    } catch (error) {
      const detail = error instanceof Error ? error.message : t('groupCapture.sharedEdit.fonts.loadError');
      setFontError(detail);
      message.error(detail);
    } finally {
      setFontLoading(false);
    }
  };

  const searchIcons = async () => {
    const query = iconQuery.trim();
    if (!query) {
      setIconResults([]);
      return;
    }
    setIconSearchLoading(true);
    try {
      const response = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=24`);
      if (!response.ok) throw new Error(t('groupCapture.sharedEdit.icons.searchStatusError', { status: response.status }));
      const result = await response.json() as { icons?: string[] };
      setIconResults(result.icons ?? []);
    } catch (error) {
      message.error(error instanceof Error ? error.message : t('groupCapture.sharedEdit.icons.searchError'));
      setIconResults([]);
    } finally {
      setIconSearchLoading(false);
    }
  };

  const uploadIconBlob = async (blob: Blob) => {
    if (!document || !room) return;
    const imageUrl = await roomsApi.uploadSharedEditAsset(room.id, blob);
    const size = Math.min(document.canvasWidth * 0.2, 128);
    const id = crypto.randomUUID();
    applyOperation({
      type: 'add',
      object: {
        id,
        type: 'image',
        value: imageUrl,
        x: 0.5 - size / (2 * document.canvasWidth),
        y: 0.5 - size / (2 * document.canvasHeight),
        fontSize: size,
        rotation: 0,
      },
    });
    setSelectedId(null);
  };

  const addIconify = async (iconName: string) => {
    setCustomIconLoading(true);
    try {
      const response = await fetch(`https://api.iconify.design/${iconName.replace(':', '/')}.svg`, {
        headers: { Accept: 'image/svg+xml' },
      });
      if (!response.ok) throw new Error(t('groupCapture.sharedEdit.icons.fetchStatusError', { status: response.status }));
      const svgText = await response.text();
      if (!/<svg[\s>]/i.test(svgText)) {
        throw new Error(t('groupCapture.sharedEdit.icons.invalidSvg'));
      }
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error(t('groupCapture.sharedEdit.icons.decodeError')));
        element.src = svgUrl;
      }).finally(() => URL.revokeObjectURL(svgUrl));
      const canvas = window.document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error(t('groupCapture.sharedEdit.icons.createCanvasError'));
      context.clearRect(0, 0, 256, 256);
      context.drawImage(image, 16, 16, 224, 224);
      const png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(t('groupCapture.sharedEdit.icons.toPngError'))), 'image/png');
      });
      await uploadIconBlob(png);
    } catch (error) {
      message.error(error instanceof Error ? error.message : t('groupCapture.sharedEdit.icons.addError'));
    } finally {
      setCustomIconLoading(false);
    }
  };

  const addCustomIcon = async (file?: File) => {
    if (!file || !document) return;
    if (!file.type.startsWith('image/')) {
      message.error(t('groupCapture.sharedEdit.icons.invalidImageFile'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error(t('groupCapture.sharedEdit.icons.fileTooLarge'));
      return;
    }
    setCustomIconLoading(true);
    const sourceUrl = URL.createObjectURL(file);
    try {
      const processedFile = await removeBackground(file);
      const processedUrl = URL.createObjectURL(processedFile);
      let image: HTMLImageElement;
      try {
        image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error(t('groupCapture.sharedEdit.icons.openBgRemovedError')));
          element.src = processedUrl;
        });
      } finally {
        URL.revokeObjectURL(processedUrl);
      }
      const canvas = window.document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error(t('groupCapture.sharedEdit.icons.createCanvasError'));
      context.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(224 / image.naturalWidth, 224 / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      const x = (256 - width) / 2;
      const y = (256 - height) / 2;
      if (outlineWidth > 0) {
        context.shadowColor = outlineColor;
        context.shadowBlur = outlineWidth * 2;
        context.drawImage(image, x, y, width, height);
        context.shadowBlur = 0;
      }
      context.drawImage(image, x, y, width, height);
      const png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(t('groupCapture.sharedEdit.icons.processError'))), 'image/png');
      });
      await uploadIconBlob(png);
    } catch (error) {
      console.error('Không thể tạo icon:', error);
      message.error(error instanceof Error ? error.message : t('groupCapture.sharedEdit.icons.createError'));
    } finally {
      URL.revokeObjectURL(sourceUrl);
      setCustomIconLoading(false);
    }
  };

  const handleDragStart = (object: SharedEditObject, node: Konva.Node) => {
    const socket = socketRef.current;
    if (!socket || !room) return;
    socket.emit('shared:lock', { roomId: room.id, objectId: object.id }, (reply: { acquired?: boolean }) => {
      if (!reply?.acquired) {
        node.stopDrag();
        message.info(t('groupCapture.sharedEdit.locks.movingByOther'));
      }
    });
  };

  const handleDragMove = (object: SharedEditObject, node: Konva.Node) => {
    if (!room || !document) return;
    const objectWidth = object.flipX ? getSharedObjectWidth(object) : 0;
    const x = Math.max(0, Math.min(1, (node.x() - objectWidth) / document.canvasWidth));
    const y = Math.max(0, Math.min(1, node.y() / document.canvasHeight));
    socketRef.current?.emit('shared:move', { roomId: room.id, objectId: object.id, x, y });
  };

  const handleDragEnd = (object: SharedEditObject, node: Konva.Node) => {
    const objectWidth = object.flipX ? getSharedObjectWidth(object) : 0;
    const x = Math.max(0, Math.min(1, (node.x() - objectWidth) / (document?.canvasWidth ?? 1)));
    const y = Math.max(0, Math.min(1, node.y() / (document?.canvasHeight ?? 1)));
    applyOperation({ type: 'update', id: object.id, props: { x, y } });
    socketRef.current?.emit('shared:release', { roomId: room?.id, objectId: object.id });
  };

  const resetTransformedNode = (object: SharedEditObject, node: Konva.Node) => {
    if (!document) return;
    const objectWidth = object.flipX ? getSharedObjectWidth(object) : 0;
    node.setAttrs({
      x: object.x * document.canvasWidth + objectWidth,
      y: object.y * document.canvasHeight,
      scaleX: object.flipX ? -1 : 1,
      scaleY: 1,
      rotation: object.rotation,
    });
    node.getLayer()?.batchDraw();
  };

  const commitTransform = (objectId: string, props: SharedTransformProps) => {
    applyOperation({ type: 'update', id: objectId, props });
    socketRef.current?.emit('shared:release', { roomId: room?.id, objectId });
    transformLockStateRef.current.delete(objectId);
    pendingTransformRef.current.delete(objectId);
  };

  const handleTransformStart = (object: SharedEditObject, node: Konva.Node) => {
    const socket = socketRef.current;
    if (!socket || !room || !document) {
      resetTransformedNode(object, node);
      transformerRef.current?.stopTransform();
      message.error(t('groupCapture.sharedEdit.locks.disconnected'));
      return;
    }
    transformLockStateRef.current.set(object.id, 'pending');
    socket.emit('shared:lock', { roomId: room.id, objectId: object.id }, (reply: { acquired?: boolean }) => {
      if (reply?.acquired) {
        transformLockStateRef.current.set(object.id, 'acquired');
        const pending = pendingTransformRef.current.get(object.id);
        if (pending) commitTransform(object.id, pending);
        return;
      }

      transformLockStateRef.current.set(object.id, 'denied');
      pendingTransformRef.current.delete(object.id);
      transformerRef.current?.stopTransform();
      resetTransformedNode(object, node);
      transformLockStateRef.current.delete(object.id);
      message.info(t('groupCapture.sharedEdit.locks.editingByOther'));
    });
  };

  const handleTransform = (object: SharedEditObject, node: Konva.Node) => {
    if (!document || !room) return;
    const flipX = node.scaleX() < 0;
    const scale = Math.sqrt(Math.abs(node.scaleX() * node.scaleY()));
    const transformedObject = {
      ...object,
      fontSize: Math.max(16, Math.min(400, object.fontSize * scale)),
    };
    const objectWidth = flipX ? getSharedObjectWidth(transformedObject) : 0;
    const x = Math.max(0, Math.min(1, (node.x() - objectWidth) / document.canvasWidth));
    const y = Math.max(0, Math.min(1, node.y() / document.canvasHeight));
    socketRef.current?.emit('shared:move', { roomId: room.id, objectId: object.id, x, y });
  };

  const handleTransformEnd = (object: SharedEditObject, node: Konva.Node) => {
    const lockState = transformLockStateRef.current.get(object.id);
    if (lockState === 'denied') return;
    if (lockState !== 'pending' && lockState !== 'acquired') {
      resetTransformedNode(object, node);
      return;
    }
    const flipX = node.scaleX() < 0;
    const scale = Math.sqrt(Math.abs(node.scaleX() * node.scaleY()));
    const fontSize = Math.max(16, Math.min(400, Math.round(object.fontSize * scale)));
    const transformedObject = { ...object, fontSize };
    const objectWidth = flipX ? getSharedObjectWidth(transformedObject) : 0;
    const x = Math.max(0, Math.min(1, (node.x() - objectWidth) / (document?.canvasWidth ?? 1)));
    const y = Math.max(0, Math.min(1, node.y() / (document?.canvasHeight ?? 1)));
    const rotation = ((node.rotation() % 360) + 360) % 360;

    node.scaleX(flipX ? -1 : 1);
    node.scaleY(1);
    const props = { x, y, fontSize, rotation, flipX };
    if (lockState === 'pending') {
      pendingTransformRef.current.set(object.id, props);
      return;
    }
    commitTransform(object.id, props);
  };

  const handleDelete = () => {
    if (!selectedObject) return;
    if (!canManageSelectedObject) {
      message.info(t('groupCapture.sharedEdit.permissions.deleteDenied'));
      return;
    }
    applyOperation({ type: 'remove', id: selectedObject.id });
    setSelectedId(null);
  };

  const transformSelected = (props: { fontSize?: number; rotation?: number; flipX?: boolean }) => {
    if (!selectedObject) return;
    const canApplyTransform = props.fontSize !== undefined && props.rotation === undefined && props.flipX === undefined
      ? canResizeSelectedObject
      : canManageSelectedObject;
    if (!canApplyTransform) {
      message.info(t('groupCapture.sharedEdit.permissions.editDenied'));
      return;
    }
    applyOperation({ type: 'update', id: selectedObject.id, props });
  };

  const selectedObjectControls = selectedObject ? (
    <section className="mt-4 rounded-xl border border-fuchsia-200 bg-fuchsia-50/60 p-3">
      <Text strong className="block">{t('groupCapture.sharedEdit.selection.title')}</Text>
      <Text type="secondary" className="mt-1 block">
        {t('groupCapture.sharedEdit.selection.hint')}
      </Text>
      <Text type="secondary" className="mt-1 block truncate">
        {selectedObject.type === 'text' ? selectedObject.value : selectedObject.type === 'sticker' ? selectedObject.value : t('groupCapture.sharedEdit.selection.iconFallback')}
      </Text>
      {selectedObject.type === 'text' && (
        <Button
          className="mt-2 w-full"
          disabled={!isEditable || !canManageSelectedObject}
          onClick={() => {
            setEditingTextId(selectedObject.id);
            setTextValue(selectedObject.value);
            setTextColor(selectedObject.color || '#d946ef');
            setTextFont(selectedObject.fontFamily || 'Dancing Script');
            setTextWeight(selectedObject.fontWeight || 700);
          }}
        >
          {t('groupCapture.sharedEdit.selection.editTextBtn')}
        </Button>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button size="small" disabled={!isEditable || !canManageSelectedObject} onClick={() => transformSelected({ rotation: ((selectedObject.rotation - 15) % 360 + 360) % 360 })}>{t('groupCapture.sharedEdit.selection.rotateLeft')}</Button>
        <Button size="small" disabled={!isEditable || !canManageSelectedObject} onClick={() => transformSelected({ rotation: (selectedObject.rotation + 15) % 360 })}>{t('groupCapture.sharedEdit.selection.rotateRight')}</Button>
        <Button size="small" disabled={!isEditable || !canManageSelectedObject} onClick={() => transformSelected({ rotation: (selectedObject.rotation + 180) % 360 })}>{t('groupCapture.sharedEdit.selection.rotate180')}</Button>
        <Button size="small" disabled={!isEditable || !canManageSelectedObject} onClick={() => transformSelected({ flipX: !selectedObject.flipX })}>
          {selectedObject.flipX ? t('groupCapture.sharedEdit.selection.unflipHorizontal') : t('groupCapture.sharedEdit.selection.flipHorizontal')}
        </Button>
        <Button size="small" disabled={!isEditable || !canResizeSelectedObject || selectedObject.fontSize >= 400} onClick={() => transformSelected({ fontSize: Math.min(400, selectedObject.fontSize + 12) })}>{t('groupCapture.sharedEdit.selection.enlarge')}</Button>
        <Button size="small" disabled={!isEditable || !canResizeSelectedObject || selectedObject.fontSize <= 16} onClick={() => transformSelected({ fontSize: Math.max(16, selectedObject.fontSize - 12) })}>{t('groupCapture.sharedEdit.selection.shrink')}</Button>
      </div>
      <Button danger className="mt-2 w-full" disabled={!isEditable || !canManageSelectedObject} onClick={handleDelete}>
        {t('groupCapture.sharedEdit.selection.deleteObject')}
      </Button>
    </section>
  ) : (
    <Alert
      className="mt-4"
      type="info"
      showIcon
      message={t('groupCapture.sharedEdit.selection.emptyAlert')}
    />
  );

  if (loading || !document || !room) {
    return (
      <div
        className="flex min-h-[65vh] items-center justify-center pt-24"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        <Spin size="large" />
      </div>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 pb-10 pt-24 md:px-8 md:pt-28">
      <Modal
        title={t('groupCapture.sharedEdit.blocker.title')}
        open={navigationBlocker.state === 'blocked'}
        onOk={() => navigationBlocker.reset?.()}
        onCancel={() => navigationBlocker.reset?.()}
        okText={t('groupCapture.sharedEdit.blocker.okText')}
        cancelButtonProps={{ style: { display: 'none' } }}
        closable={false}
        maskClosable={false}
        centered
      >
        {t('groupCapture.sharedEdit.blocker.content')}
      </Modal>
      <GroupCaptureProgress activeStep={4} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Text type="secondary">{t('groupCapture.sharedEdit.headerEyebrow', { name: room.name || room.room_code })}</Text>
          <Title level={2} className="!mb-0">{t('groupCapture.sharedEdit.headerTitle')}</Title>
        </div>
        <div className="flex items-center gap-3">
          <Text strong>
            {document.status === 'finalized'
              ? t('groupCapture.sharedEdit.statusFinalized')
              : t('groupCapture.sharedEdit.statusRemaining', {
                  time: `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`,
                })}
          </Text>
          {document.status === 'editing' && isHost && (
            <Button type="primary" loading={finishing} onClick={() => void finishEditing()}>
              {t('groupCapture.sharedEdit.finishBtn')}
            </Button>
          )}
          {document.status === 'editing' && !isHost && backendExpired && (
            <Button type="primary" loading={finishing} onClick={() => void finishEditing()}>{t('groupCapture.sharedEdit.saveExpiredBtn')}</Button>
          )}
        </div>
      </div>

      <GroupVoiceControlBar
        participants={room.participants ?? []}
        showParticipantBadges
        className="mb-5"
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_360px]">
        <Card className="group-shared-canvas-panel overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/90 shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
          {canvasAssetError ? (
            <Alert
              type="error"
              showIcon
              message={t('groupCapture.sharedEdit.assetErrorTitle')}
              description={canvasAssetError}
            />
          ) : !baseImage || (document.baseIncludesFrame === false && !frameImage) ? (
            <div
              className="flex min-h-80 items-center justify-center"
              style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
            >
              <Spin tip={t('groupCapture.sharedEdit.loadingCanvas')} />
            </div>
          ) : (
            <div ref={stageContainerRef} className="shared-edit-stage w-full">
              <Stage
                ref={stageRef}
                width={Math.round(document.canvasWidth * stageScale)}
                height={Math.round(document.canvasHeight * stageScale)}
                onMouseDown={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null);
                }}
                onTouchStart={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null);
                }}
              >
                <Layer listening={false} scaleX={stageScale} scaleY={stageScale}>
                  <KonvaImage image={baseImage} width={document.canvasWidth} height={document.canvasHeight} />
                  {document.baseIncludesFrame === false && frameImage && (
                    <KonvaImage image={frameImage} width={document.canvasWidth} height={document.canvasHeight} />
                  )}
                </Layer>
                <Layer scaleX={stageScale} scaleY={stageScale}>
                  {document.objects.map((object) => {
                    const lockedByOther = locks.some((lock) => lock.objectId === object.id && lock.accountId !== String(user?.id));
                    const objectWidth = getSharedObjectWidth(object);
                    if (object.type === 'image') {
                      const image = customImages[object.value];
                      if (!image) return null;
                      return (
                        <KonvaImage
                          key={object.id}
                          image={image}
                          x={object.x * document.canvasWidth + (object.flipX ? objectWidth : 0)}
                          y={object.y * document.canvasHeight}
                          width={object.fontSize}
                          height={object.fontSize}
                          offsetX={object.flipX ? objectWidth : 0}
                          scaleX={object.flipX ? -1 : 1}
                          rotation={object.rotation}
                          ref={(node) => {
                            if (selectedId === object.id) selectedNodeRef.current = node;
                          }}
                          draggable={Boolean(isEditable && !lockedByOther)}
                          onClick={(event) => {
                            event.cancelBubble = true;
                            setSelectedId(object.id);
                          }}
                          onTap={(event) => {
                            event.cancelBubble = true;
                            setSelectedId(object.id);
                          }}
                          onDragStart={(event) => handleDragStart(object, event.target)}
                          onDragMove={(event) => handleDragMove(object, event.target)}
                          onDragEnd={(event) => handleDragEnd(object, event.target)}
                          onTransformStart={(event) => handleTransformStart(object, event.target)}
                          onTransform={(event) => handleTransform(object, event.target)}
                          onTransformEnd={(event) => handleTransformEnd(object, event.target)}
                        />
                      );
                    }
                    return (
                      <KonvaText
                        key={object.id}
                        text={object.value}
                        x={object.x * document.canvasWidth + (object.flipX ? objectWidth : 0)}
                        y={object.y * document.canvasHeight}
                        offsetX={object.flipX ? objectWidth : 0}
                        scaleX={object.flipX ? -1 : 1}
                        fontSize={object.fontSize}
                        fill={object.type === 'text' ? object.color || '#ffffff' : '#ffffff'}
                        fontFamily={object.type === 'text' ? object.fontFamily || 'Arial' : 'Arial'}
                        fontStyle={object.type === 'text' && (object.fontWeight || 700) >= 600 ? 'bold' : 'normal'}
                        rotation={object.rotation}
                        ref={(node) => {
                          if (selectedId === object.id) selectedNodeRef.current = node;
                        }}
                        draggable={Boolean(isEditable && !lockedByOther)}
                        onClick={(event) => {
                          event.cancelBubble = true;
                          setSelectedId(object.id);
                        }}
                        onTap={(event) => {
                          event.cancelBubble = true;
                          setSelectedId(object.id);
                        }}
                        onDragStart={(event) => handleDragStart(object, event.target)}
                        onDragMove={(event) => handleDragMove(object, event.target)}
                        onDragEnd={(event) => handleDragEnd(object, event.target)}
                        onTransformStart={(event) => handleTransformStart(object, event.target)}
                        onTransform={(event) => handleTransform(object, event.target)}
                        onTransformEnd={(event) => handleTransformEnd(object, event.target)}
                      />
                    );
                  })}
                  <Transformer
                    ref={transformerRef}
                    rotateEnabled={canManageSelectedObject}
                    flipEnabled={canManageSelectedObject}
                    keepRatio
                    enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-left', 'middle-right']}
                    rotationSnaps={[0, 90, 180, 270]}
                    boundBoxFunc={(oldBox, newBox) => (
                      newBox.height < 0 || Math.abs(newBox.width) < 16 || Math.abs(newBox.height) < 16
                        ? oldBox
                        : newBox
                    )}
                    anchorSize={selectionAnchorSize}
                    anchorStrokeWidth={selectionBorderWidth}
                    anchorFill="#ffffff"
                    anchorStroke="#d946ef"
                    borderStroke="#d946ef"
                    borderStrokeWidth={selectionBorderWidth}
                    padding={selectedIconScreenSize === null ? 4 : 2}
                    rotateAnchorOffset={selectedIconScreenSize === null ? 32 : 20}
                  />
                </Layer>
              </Stage>
            </div>
          )}
        </Card>

        <Card title={t('groupCapture.sharedEdit.toolsTitle')} className="h-fit group-shared-tools">
          <Text type="secondary">{t('groupCapture.sharedEdit.toolsHint')}</Text>
          {selectedObjectControls}
          <div className="mt-4 space-y-3">
            <details className="group-shared-accordion overflow-hidden rounded-2xl border border-pink-100 bg-gradient-to-br from-white via-pink-50/40 to-fuchsia-50/60 shadow-sm">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-r from-[#ec4899] to-[#f43f5e] text-sm font-bold text-white shadow-sm">1</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900">{t('groupCapture.sharedEdit.icons.accordionTitle')}</span>
                    <span className="block truncate text-xs text-slate-500">{t('groupCapture.sharedEdit.icons.accordionDesc')}</span>
                  </span>
                </span>
                <span className="flex flex-none items-center gap-3">
                  <span className="rounded-full border border-fuchsia-200 bg-fuchsia-50 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-700">
                    {t('groupCapture.sharedEdit.icons.countBadge', { count: document.objects.filter((item) => item.type !== 'text').length })}
                  </span>
                  <span className="group-shared-accordion-chevron text-slate-500" aria-hidden="true" />
                </span>
              </summary>
              <div
                className="group-shared-accordion-content border-t border-pink-100/80 p-3"
                role="region"
                aria-label={t('groupCapture.sharedEdit.icons.regionAria')}
                tabIndex={0}
              >
                <div className="group-shared-toolbar grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-3">
            {ICON_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                disabled={!isEditable}
                onClick={() => {
                  setActiveIconStyle(style.id);
                  setIconQuery('');
                  setIconResults([]);
                }}
                aria-pressed={activeIconStyle === style.id}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                  activeIconStyle === style.id ? 'bg-white text-fuchsia-700 shadow-sm' : 'text-slate-600 hover:bg-white/70'
                }`}
              >
                {style.id === 'hand-drawn'
                  ? t('groupCapture.sharedEdit.icons.styles.handDrawn')
                  : style.id === '3d'
                    ? t('groupCapture.sharedEdit.icons.styles.threeD')
                    : style.label}
              </button>
            ))}
            <button
              type="button"
              disabled={!isEditable}
              onClick={() => setActiveIconStyle('custom')}
              aria-pressed={activeIconStyle === 'custom'}
              className={`rounded-lg px-2 py-2 text-xs font-semibold ${
                activeIconStyle === 'custom' ? 'bg-fuchsia-600 text-white' : 'text-fuchsia-700 hover:bg-white/70'
              }`}
            >
              {t('groupCapture.sharedEdit.icons.customTab')}
            </button>
          </div>
          {activeIconStyle !== 'custom' && (
            <div
              className="group-shared-icon-grid mt-3 grid grid-cols-4 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2 pr-3"
            >
              {(iconQuery.trim()
                ? iconResults
                : ICON_STYLES.find((style) => style.id === activeIconStyle)?.icons ?? []
              ).map((icon) => (
                <Button
                  key={icon}
                  title={icon}
                  aria-label={t('groupCapture.sharedEdit.icons.addIconAria', { icon })}
                  disabled={!isEditable || customIconLoading}
                  className="group-shared-icon-button !h-12 !px-1"
                  onClick={() => activeIconStyle === 'emoji' && !iconQuery.trim() ? addSticker(icon) : void addIconify(icon)}
                >
                  {activeIconStyle === 'emoji' && !iconQuery.trim()
                    ? <span className="text-xl">{icon}</span>
                    : <img src={getIconUrl(icon)} alt="" className="mx-auto h-7 w-7" loading="lazy" />}
                </Button>
              ))}
            </div>
          )}
          {activeIconStyle !== 'custom' && (
          <div className="mt-4 border-t pt-4">
            <Text strong>{t('groupCapture.sharedEdit.icons.searchTitle')}</Text>
            <div className="mt-2 flex gap-2">
              <Input
                value={iconQuery}
                disabled={!isEditable || customIconLoading}
                onChange={(event) => setIconQuery(event.target.value)}
                onPressEnter={() => void searchIcons()}
                placeholder={t('groupCapture.sharedEdit.icons.searchPlaceholder')}
                maxLength={40}
              />
              <Button disabled={!isEditable || !iconQuery.trim() || iconSearchLoading} loading={iconSearchLoading} onClick={() => void searchIcons()}>
                {t('groupCapture.sharedEdit.icons.searchBtn')}
              </Button>
            </div>
          </div>
          )}
          {activeIconStyle === 'custom' && (
          <div className="mt-4 border-t pt-4">
            <Text strong>{t('groupCapture.sharedEdit.icons.customTitle')}</Text>
            <Text type="secondary" className="mt-1 block text-xs">{t('groupCapture.sharedEdit.icons.customHint')}</Text>
            <div className="mt-2 flex items-center gap-2">
              <Text className="text-xs">{t('groupCapture.sharedEdit.icons.outlineColorLabel')}</Text>
              <input
                type="color"
                aria-label={t('groupCapture.sharedEdit.icons.outlineColorAria')}
                value={outlineColor}
                disabled={!isEditable}
                onChange={(event) => setOutlineColor(event.target.value)}
                className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <Input
                type="range"
                aria-label={t('groupCapture.sharedEdit.icons.outlineWidthAria')}
                min={0}
                max={16}
                value={outlineWidth}
                disabled={!isEditable}
                onChange={(event) => setOutlineWidth(Number(event.target.value))}
                className="min-w-0 flex-1"
              />
              <span className="text-xs">{outlineWidth}px</span>
            </div>
            <input
              className="mt-2 block w-full text-xs"
              type="file"
              accept="image/*"
              disabled={!isEditable || customIconLoading}
              onChange={(event) => {
                void addCustomIcon(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
            {customIconLoading && (
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                  <span>{t('groupCapture.sharedEdit.icons.removingBg')}</span>
                  <span>{Math.min(99, Math.round(customIconProgress))}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-violet-500 to-pink-500 transition-all duration-200"
                    style={{ width: `${Math.min(100, customIconProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          )}
              </div>
            </details>
            <details className="group-shared-accordion overflow-hidden rounded-2xl border border-fuchsia-100 bg-gradient-to-br from-white via-fuchsia-50/50 to-violet-50/70 shadow-sm">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-500 text-sm font-bold text-white shadow-sm">2</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900">{t('groupCapture.sharedEdit.text.accordionTitle')}</span>
                    <span className="block truncate text-xs text-slate-500">{t('groupCapture.sharedEdit.text.accordionDesc')}</span>
                  </span>
                </span>
                <span className="flex flex-none items-center gap-3">
                  <span className="hidden rounded-full border border-fuchsia-100 bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-700 sm:inline">
                    Google Fonts
                  </span>
                  <span className="group-shared-accordion-chevron text-slate-500" aria-hidden="true" />
                </span>
              </summary>
              <div
                className="group-shared-accordion-content border-t border-fuchsia-100/80 p-3"
                role="region"
                aria-label={t('groupCapture.sharedEdit.text.regionAria')}
                tabIndex={0}
              >
          <section className="group-shared-section rounded-xl border border-fuchsia-100 bg-white/60 p-3">
            <Input.TextArea
              value={textValue}
              disabled={!isEditable}
              onChange={(event) => setTextValue(event.target.value)}
              maxLength={40}
              rows={2}
              placeholder={t('groupCapture.sharedEdit.text.placeholder')}
              aria-label={t('groupCapture.sharedEdit.text.contentAria')}
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                {t('groupCapture.sharedEdit.text.colorLabel')}
                <input
                  type="color"
                  aria-label={t('groupCapture.sharedEdit.text.colorAria')}
                  value={textColor}
                  disabled={!isEditable}
                  onChange={(event) => setTextColor(event.target.value)}
                  className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </label>
              <span className="min-w-0 flex-1 truncate text-right text-sm" style={{ color: textColor, fontFamily: `"${textFont}", sans-serif`, fontWeight: textWeight }}>
                {textValue || FONT_SAMPLE}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {FONT_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  disabled={!isEditable}
                  onClick={() => setFontCategory(category)}
                  className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                    fontCategory === category ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {category === 'all' ? t('groupCapture.sharedEdit.fonts.categories.all') : category}
                </button>
              ))}
            </div>
            <Input
              className="mt-2"
              value={fontQuery}
              disabled={!isEditable}
              onChange={(event) => setFontQuery(event.target.value)}
              onPressEnter={() => {
                if (fontQuery.trim() && visibleFonts.length === 0) void selectFont(fontQuery);
              }}
              placeholder={t('groupCapture.sharedEdit.text.fontSearchPlaceholder')}
              aria-label={t('groupCapture.sharedEdit.text.fontSearchAria')}
            />
            <div className="mt-2 grid grid-cols-2 gap-2 pr-1 sm:grid-cols-3">
              {visibleFonts.map((font) => (
                <button
                  key={font.name}
                  type="button"
                  disabled={!isEditable || fontLoading}
                  onClick={() => void selectFont(font.name)}
                  aria-pressed={textFont === font.name}
                  className={`min-w-0 rounded-lg border px-2 py-2 text-left ${
                    textFont === font.name ? 'border-fuchsia-300 bg-white ring-1 ring-fuchsia-100' : 'border-slate-200 bg-white/70'
                  }`}
                >
                  <span className="block truncate text-sm text-slate-800" style={{ fontFamily: `"${font.name}", sans-serif` }}>{FONT_SAMPLE}</span>
                  <span className="block truncate text-[9px] text-slate-500">{font.name}</span>
                </button>
              ))}
              {visibleFonts.length === 0 && (
                <div className="col-span-full text-center text-xs text-slate-500">
                  {t('groupCapture.sharedEdit.text.noFonts')}
                  <button
                    type="button"
                    disabled={!isEditable || fontLoading || !/^[A-Za-z0-9][A-Za-z0-9 .-]{0,79}$/.test(fontQuery.trim())}
                    onClick={() => void selectFont(fontQuery)}
                    className="ml-1 font-semibold text-fuchsia-700 disabled:opacity-50"
                  >
                    {t('groupCapture.sharedEdit.text.tryLoadFont')}
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-fuchsia-100 pt-3">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                {t('groupCapture.sharedEdit.text.weightLabel')}
                <select
                  value={textWeight}
                  disabled={!isEditable}
                  onChange={(event) => setTextWeight(Number(event.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                >
                  {[400, 500, 600, 700, 800].map((weight) => <option key={weight} value={weight}>{weight}</option>)}
                </select>
              </label>
              <Button
                type="primary"
                disabled={!isEditable || !textValue.trim()}
                loading={fontLoading}
                onClick={() => void addText()}
              >
                {editingTextId ? t('groupCapture.sharedEdit.text.saveTextBtn') : t('groupCapture.sharedEdit.text.addTextBtn')}
              </Button>
            </div>
            {fontError && <p role="alert" className="mt-2 text-xs text-red-600">{fontError}</p>}
          </section>
              </div>
            </details>
          </div>
          <div className="mt-5 border-t pt-4">
            <Text strong>{t('groupCapture.sharedEdit.participants.title')}</Text>
            <div className="mt-2 flex flex-wrap gap-2">
              {(room.participants || []).map((participant) => (
                <span key={participant.account_id} className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                  {participant.account.username}{participant.is_host ? t('groupCapture.sharedEdit.participants.hostSuffix') : ''}
                </span>
              ))}
            </div>
          </div>
          {document.status === 'finalized' && (
            <Button type="primary" className="mt-4 w-full" onClick={() => navigate(`/group/${code}/result`)}>
              {t('groupCapture.sharedEdit.viewFinalizedBtn')}
            </Button>
          )}
        </Card>
      </div>

    </main>
  );
}
