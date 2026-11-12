import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, Input, message, Spin, Typography } from 'antd';
import { removeBackground } from '@imgly/background-removal';
import { Layer, Stage, Text as KonvaText, Image as KonvaImage } from 'react-konva';
import type Konva from 'konva';
import type { Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/auth.store';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import { roomsApi, type SharedEditDocument, type SharedEditObject } from '../api/rooms.api';
import { connectRoomSocket } from '../realtime/roomSocket';
import { loadFrameImage } from '../compose/composeGroupPhoto';
import type { Room } from '../types';
import './GroupSharedEditPage.css';

const { Title, Text } = Typography;
const FONT_CATEGORIES = ['Tất cả', 'Sans serif', 'Serif', 'Handwriting', 'Display'] as const;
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
    label: 'Vẽ tay',
    icons: ['openmoji:sparkles', 'openmoji:smiling-face-with-smiling-eyes', 'openmoji:cat-face', 'openmoji:dog-face', 'openmoji:rabbit-face', 'openmoji:cherry-blossom', 'openmoji:tulip', 'openmoji:sunflower', 'openmoji:star', 'openmoji:heart-suit', 'openmoji:camera', 'openmoji:rainbow'],
  },
  {
    id: '3d',
    label: 'Chiều sâu 3D',
    icons: ['fluent-emoji:red-heart', 'fluent-emoji:sparkles', 'fluent-emoji:fire', 'fluent-emoji:smiling-face-with-heart-eyes', 'fluent-emoji:star', 'fluent-emoji:crown', 'fluent-emoji:gem-stone', 'fluent-emoji:party-popper', 'fluent-emoji:balloon', 'fluent-emoji:camera-with-flash', 'fluent-emoji:butterfly', 'fluent-emoji:teddy-bear'],
  },
] as const;
const FONT_CSS_URL = (fontFamily: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily).replace(/%20/g, '+')}&display=swap`;
const googleFontLoads = new Map<string, Promise<void>>();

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
    link.onerror = () => reject(new Error(`Không tải được font ${fontFamily} từ Google Fonts.`));
    window.document.head.appendChild(link);
  });
  googleFontLoads.set(fontFamily, load);
  void load.catch(() => googleFontLoads.delete(fontFamily));
  return load;
}

function getIconUrl(icon: string) {
  return `https://api.iconify.design/${icon.replace(':', '/')}.svg`;
}

type SharedLock = { objectId: string; accountId: string };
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
        const detail = error instanceof Error ? error.message : 'Không tải được ảnh canvas';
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
      const detail = error instanceof Error ? error.message : 'Không tải được icon';
      onError(detail);
      message.error(detail);
    });

    return () => { active = false; };
  }, [key, onError]);

  return key ? images : {};
}

export default function GroupSharedEditPage() {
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
  const [fontCategory, setFontCategory] = useState<(typeof FONT_CATEGORIES)[number]>('Tất cả');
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
  const isEditable = document?.status === 'editing' && remainingSeconds > 0;
  const selectedObject = useMemo(
    () => document?.objects.find((item) => item.id === selectedId) ?? null,
    [document?.objects, selectedId],
  );
  const canManageSelectedObject = selectedObject
    ? (!selectedObject.createdBy || selectedObject.createdBy === String(user?.id) || isHost)
    : false;
  const visibleFonts = useMemo(
    () => GOOGLE_FONTS.filter((font) =>
      (fontCategory === 'Tất cả' || font.category === fontCategory)
      && font.name.toLocaleLowerCase().includes(fontQuery.trim().toLocaleLowerCase()),
    ),
    [fontCategory, fontQuery],
  );

  useEffect(() => {
    if (!sharedFonts.length) return;
    void Promise.all(sharedFonts.map(loadGoogleFont)).catch((error: unknown) => {
      message.error(error instanceof Error ? error.message : 'Không tải được font chữ đã chia sẻ.');
    });
  }, [sharedFonts]);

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
    createdBy: 'createdBy' in object ? (object.createdBy ?? String(user?.id ?? '')) : String(user?.id ?? ''),
  }), [user?.id]);

  const applyOperation = useCallback((operation: SharedOperation) => {
    const socket = socketRef.current;
    if (!socket) {
      message.error('Mất kết nối canvas; vui lòng tải lại trang.');
      return;
    }
    socket.emit('shared:op', { roomId: room?.id, operation }, (response: { seq?: number; message?: string }) => {
      if (!response || !Number.isInteger(response.seq)) {
        message.error(response?.message || 'Không thể đồng bộ thao tác.');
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
          message.info('Phòng này không ở chế độ chỉnh sửa chung.');
          navigate(`/group/${code}/studio`, { replace: true });
          return;
        }
        const snapshot = await roomsApi.sharedDocument(loadedRoom.id);
        if (cancelled) return;
        setRoom(loadedRoom);
        setDocument({
          ...snapshot,
          objects: snapshot.objects.map((object) => normalizeSharedObject(object)),
        });
        const token = useAuthStore.getState().token || localStorage.getItem('accessToken') || '';
        socket = connectRoomSocket(token, loadedRoom.id);
        socketRef.current = socket;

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
                message.error('Canvas bị lệch đồng bộ. Vui lòng tải lại trang.');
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
        socket.on('room:composed_ready', () => navigate(`/group/${code}/result`, { replace: true }));
      } catch (error) {
        if (!cancelled) {
          message.error(error instanceof Error ? error.message : 'Không thể mở canvas chỉnh sửa chung');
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
  }, [code, navigate]);

  useEffect(() => {
    const editEndsAt = document?.editEndsAt;
    if (!editEndsAt) return;
    const updateCountdown = () => {
      setRemainingSeconds(Math.max(0, Math.ceil((new Date(editEndsAt).getTime() - Date.now()) / 1000)));
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [document?.editEndsAt]);

  const finishEditing = useCallback(async () => {
    if (!room || !document || finishing || finalizedRef.current) return;
    if (!isHost && Date.now() < new Date(document.editEndsAt).getTime()) return;
    const stage = stageRef.current;
    if (!stage || !baseImage || (document.baseIncludesFrame === false && !frameImage)) {
      message.error('Chưa tải xong ảnh canvas để chốt.');
      return;
    }
    finalizedRef.current = true;
    setFinishing(true);
    try {
      await Promise.all(sharedFonts.map(loadGoogleFont));
      await window.document.fonts.ready;
      const dataUrl = stage.toDataURL({ mimeType: 'image/png', pixelRatio: 1 });
      const image = await fetch(dataUrl).then((response) => response.blob());
      await roomsApi.finalizeSharedEditing(room.id, image, document.seq);
      navigate(`/group/${code}/result`, { replace: true });
    } catch (error) {
      finalizedRef.current = false;
      message.error(error instanceof Error ? error.message : 'Không thể chốt ảnh nhóm');
    } finally {
      setFinishing(false);
    }
  }, [baseImage, code, document, finishing, frameImage, isHost, navigate, room, sharedFonts]);

  useEffect(() => {
    if (document?.status === 'editing' &&
        Date.now() >= new Date(document.editEndsAt).getTime() && !loading) {
      void finishEditing();
    }
  }, [document?.editEndsAt, document?.status, finishEditing, loading]);

  const addSticker = (value: string) => {
    if (!document) return;
    applyOperation({
      type: 'add',
      object: {
        id: crypto.randomUUID(),
        type: 'sticker',
        value,
        x: 0.5 - Math.min(document.canvasWidth * 0.13, 160) / (2 * document.canvasWidth),
        y: 0.5 - Math.min(document.canvasWidth * 0.13, 160) / (2 * document.canvasHeight),
        fontSize: Math.min(document.canvasWidth * 0.13, 160),
        rotation: 0,
      },
    });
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
        applyOperation({
          type: 'add',
          object: {
            id: crypto.randomUUID(),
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
      }
      setTextValue('');
      setEditingTextId(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Không tải được font. Vui lòng thử lại.';
      setFontError(detail);
      message.error(detail);
    } finally {
      setFontLoading(false);
    }
  };

  const selectFont = async (fontFamily: string) => {
    const normalizedFont = fontFamily.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 .-]{0,79}$/.test(normalizedFont)) {
      message.error('Tên font chỉ được chứa chữ cái, số, dấu cách, dấu chấm và dấu gạch ngang.');
      return;
    }
    setFontLoading(true);
    setFontError(null);
    try {
      await loadGoogleFont(normalizedFont);
      setTextFont(normalizedFont);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Không tải được font. Vui lòng thử lại.';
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
      if (!response.ok) throw new Error(`Tìm icon không thành công (${response.status})`);
      const result = await response.json() as { icons?: string[] };
      setIconResults(result.icons ?? []);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể tìm icon');
      setIconResults([]);
    } finally {
      setIconSearchLoading(false);
    }
  };

  const uploadIconBlob = async (blob: Blob) => {
    if (!document || !room) return;
    const imageUrl = await roomsApi.uploadSharedEditAsset(room.id, blob);
    const size = Math.min(document.canvasWidth * 0.2, 128);
    applyOperation({
      type: 'add',
      object: {
        id: crypto.randomUUID(),
        type: 'image',
        value: imageUrl,
        x: 0.5 - size / (2 * document.canvasWidth),
        y: 0.5 - size / (2 * document.canvasHeight),
        fontSize: size,
        rotation: 0,
      },
    });
  };

  const addIconify = async (iconName: string) => {
    setCustomIconLoading(true);
    try {
      const response = await fetch(`https://api.iconify.design/${iconName.replace(':', '/')}.svg`);
      if (!response.ok) throw new Error(`Không tải được icon (${response.status})`);
      const svg = await response.blob();
      const bitmap = await createImageBitmap(svg);
      const canvas = window.document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Không thể tạo ảnh icon');
      context.drawImage(bitmap, 16, 16, 224, 224);
      bitmap.close();
      const png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Không thể chuyển icon thành PNG')), 'image/png');
      });
      await uploadIconBlob(png);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể thêm icon');
    } finally {
      setCustomIconLoading(false);
    }
  };

  const addCustomIcon = async (file?: File) => {
    if (!file || !document) return;
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chọn một tệp ảnh.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error('Ảnh icon phải nhỏ hơn 5 MB.');
      return;
    }
    setCustomIconLoading(true);
    const sourceUrl = URL.createObjectURL(file);
    try {
      const processedFile = await removeBackground(file);
      const processedUrl = URL.createObjectURL(processedFile);
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Không thể mở ảnh icon đã xóa nền'));
        element.src = processedUrl;
      });
      const canvas = window.document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Không thể tạo ảnh icon');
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
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Không thể xử lý ảnh icon')), 'image/png');
      });
      await uploadIconBlob(png);
    } catch (error) {
      console.error('Không thể tạo icon:', error);
      message.error(error instanceof Error ? error.message : 'Không thể tạo icon');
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
        message.info('Thành viên khác đang di chuyển đối tượng này.');
      }
    });
  };

  const handleDragMove = (object: SharedEditObject, node: Konva.Node) => {
    if (!room || !document) return;
    const x = Math.max(0, Math.min(1, node.x() / document.canvasWidth));
    const y = Math.max(0, Math.min(1, node.y() / document.canvasHeight));
    socketRef.current?.emit('shared:move', { roomId: room.id, objectId: object.id, x, y });
  };

  const handleDragEnd = (object: SharedEditObject, node: Konva.Node) => {
    const x = Math.max(0, Math.min(1, node.x() / (document?.canvasWidth ?? 1)));
    const y = Math.max(0, Math.min(1, node.y() / (document?.canvasHeight ?? 1)));
    applyOperation({ type: 'update', id: object.id, props: { x, y } });
    socketRef.current?.emit('shared:release', { roomId: room?.id, objectId: object.id });
  };

  const handleDelete = () => {
    if (!selectedObject) return;
    if (!canManageSelectedObject) {
      message.info('Bạn chỉ có thể xoá vật thể do chính mình tạo hoặc do chủ phòng quản lý.');
      return;
    }
    applyOperation({ type: 'remove', id: selectedObject.id });
    setSelectedId(null);
  };

  const transformSelected = (props: { fontSize?: number; rotation?: number }) => {
    if (!selectedObject) return;
    if (!canManageSelectedObject) {
      message.info('Bạn chỉ có thể chỉnh vật thể do chính mình tạo hoặc do chủ phòng quản lý.');
      return;
    }
    applyOperation({ type: 'update', id: selectedObject.id, props });
  };

  if (loading || !document || !room) {
    return <div className="flex min-h-[65vh] items-center justify-center pt-24"><Spin size="large" /></div>;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 pb-10 pt-24 md:px-8 md:pt-28">
      <GroupCaptureProgress activeStep={4} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Text type="secondary">CHỈNH SỬA CHUNG · {room.name || room.room_code}</Text>
          <Title level={2} className="!mb-0">Cùng tạo ảnh nhóm</Title>
        </div>
        <div className="flex items-center gap-3">
          <Text strong>{document.status === 'finalized' ? 'Đã chốt ảnh' : `Còn ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`}</Text>
          {document.status === 'editing' && isHost && (
            <Button type="primary" loading={finishing} onClick={() => void finishEditing()}>
              Hoàn tất ảnh
            </Button>
          )}
          {document.status === 'editing' && !isHost && remainingSeconds === 0 && (
            <Button type="primary" loading={finishing} onClick={() => void finishEditing()}>Lưu ảnh chung</Button>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_360px]">
        <Card className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/90 shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
          {canvasAssetError ? (
            <Alert
              type="error"
              showIcon
              message="Không tải được ảnh nền hoặc frame"
              description={canvasAssetError}
            />
          ) : !baseImage || (document.baseIncludesFrame === false && !frameImage) ? (
            <div className="flex min-h-80 items-center justify-center"><Spin tip="Đang tải canvas..." /></div>
          ) : (
            <div className="shared-edit-stage w-full">
              <Stage
                ref={stageRef}
                width={document.canvasWidth}
                height={document.canvasHeight}
                onMouseDown={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null);
                }}
                onTouchStart={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null);
                }}
              >
                <Layer listening={false}>
                  <KonvaImage image={baseImage} width={document.canvasWidth} height={document.canvasHeight} />
                  {document.baseIncludesFrame === false && frameImage && (
                    <KonvaImage image={frameImage} width={document.canvasWidth} height={document.canvasHeight} />
                  )}
                </Layer>
                <Layer>
                  {document.objects.map((object) => {
                    const lockedByOther = locks.some((lock) => lock.objectId === object.id && lock.accountId !== String(user?.id));
                    if (object.type === 'image') {
                      const image = customImages[object.value];
                      if (!image) return null;
                      return (
                        <KonvaImage
                          key={object.id}
                          image={image}
                          x={object.x * document.canvasWidth}
                          y={object.y * document.canvasHeight}
                          width={object.fontSize}
                          height={object.fontSize}
                          rotation={object.rotation}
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
                          shadowColor={selectedId === object.id ? '#ec4899' : undefined}
                          shadowBlur={selectedId === object.id ? 12 : 0}
                        />
                      );
                    }
                    return (
                      <KonvaText
                        key={object.id}
                        text={object.value}
                        x={object.x * document.canvasWidth}
                        y={object.y * document.canvasHeight}
                        fontSize={object.fontSize}
                        fill={object.type === 'text' ? object.color || '#ffffff' : '#ffffff'}
                        fontFamily={object.type === 'text' ? object.fontFamily || 'Arial' : 'Arial'}
                        fontStyle={object.type === 'text' && (object.fontWeight || 700) >= 600 ? 'bold' : 'normal'}
                        stroke={object.type === 'text' ? '#4a1942' : undefined}
                        strokeWidth={object.type === 'text' ? 3 : 0}
                        rotation={object.rotation}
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
                        shadowColor={selectedId === object.id ? '#ec4899' : undefined}
                        shadowBlur={selectedId === object.id ? 12 : 0}
                      />
                    );
                  })}
                </Layer>
              </Stage>
            </div>
          )}
        </Card>

        <Card title="Công cụ chung" className="h-fit group-shared-tools">
          <Text type="secondary">Mọi người trong phòng đều thấy thay đổi ngay khi được xác nhận.</Text>
          <div className="group-shared-toolbar mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-3">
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
                {style.label}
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
              ✂️ Tạo riêng
            </button>
          </div>
          {activeIconStyle !== 'custom' && (
            <div className="group-shared-icon-grid mt-3 grid grid-cols-4 gap-2">
              {(iconQuery.trim()
                ? iconResults
                : ICON_STYLES.find((style) => style.id === activeIconStyle)?.icons ?? []
              ).map((icon) => (
                <Button
                  key={icon}
                  title={icon}
                  aria-label={`Thêm icon ${icon}`}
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
            <Text strong>Tìm icon</Text>
            <div className="mt-2 flex gap-2">
              <Input
                value={iconQuery}
                disabled={!isEditable || customIconLoading}
                onChange={(event) => setIconQuery(event.target.value)}
                onPressEnter={() => void searchIcons()}
                placeholder="Ví dụ: heart, flower..."
                maxLength={40}
              />
              <Button disabled={!isEditable || !iconQuery.trim() || iconSearchLoading} loading={iconSearchLoading} onClick={() => void searchIcons()}>
                Tìm
              </Button>
            </div>
          </div>
          )}
          {activeIconStyle === 'custom' && (
          <div className="mt-4 border-t pt-4">
            <Text strong>Tạo icon riêng</Text>
            <Text type="secondary" className="mt-1 block text-xs">Tải ảnh nền trong suốt để giữ viền đẹp khi ghép.</Text>
            <div className="mt-2 flex items-center gap-2">
              <Text className="text-xs">Màu viền</Text>
              <input
                type="color"
                aria-label="Màu viền icon"
                value={outlineColor}
                disabled={!isEditable}
                onChange={(event) => setOutlineColor(event.target.value)}
                className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <Input
                type="range"
                aria-label="Độ dày viền icon"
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
                  <span>Đang xóa nền</span>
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
          <section className="group-shared-section mt-4 rounded-xl border border-fuchsia-100 bg-gradient-to-br from-white via-fuchsia-50/50 to-violet-50/70 p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <Text strong>Tạo chữ kỷ niệm</Text>
              <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-fuchsia-700">Google Fonts</span>
            </div>
            <Input.TextArea
              value={textValue}
              disabled={!isEditable}
              onChange={(event) => setTextValue(event.target.value)}
              maxLength={40}
              rows={2}
              placeholder="Ví dụ: Kỷ niệm thật vui..."
              aria-label="Nội dung chữ trên ảnh chung"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Màu chữ
                <input
                  type="color"
                  aria-label="Màu chữ"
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
                  {category}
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
              placeholder="Tìm font, ví dụ: Pacifico..."
              aria-label="Tìm font Google Fonts"
            />
            <div className="mt-2 grid max-h-36 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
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
                  Không có font trong danh sách.
                  <button
                    type="button"
                    disabled={!isEditable || fontLoading || !/^[A-Za-z0-9][A-Za-z0-9 .-]{0,79}$/.test(fontQuery.trim())}
                    onClick={() => void selectFont(fontQuery)}
                    className="ml-1 font-semibold text-fuchsia-700 disabled:opacity-50"
                  >
                    Thử tải font này
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-fuchsia-100 pt-3">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Độ đậm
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
                {editingTextId ? 'Lưu chữ' : '+ Thêm chữ'}
              </Button>
            </div>
            {fontError && <p role="alert" className="mt-2 text-xs text-red-600">{fontError}</p>}
          </section>
          {selectedObject && (
            <>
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
                  Sửa chữ đã chọn
                </Button>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button
                  size="small"
                  disabled={!isEditable || !canManageSelectedObject}
                  onClick={() => transformSelected({ rotation: ((selectedObject.rotation - 15) % 360 + 360) % 360 })}
                >
                  Xoay trái
                </Button>
                <Button
                  size="small"
                  disabled={!isEditable || !canManageSelectedObject}
                  onClick={() => transformSelected({ rotation: (selectedObject.rotation + 15) % 360 })}
                >
                  Xoay phải
                </Button>
                <Button
                  size="small"
                  disabled={!isEditable || !canManageSelectedObject || selectedObject.fontSize >= 400}
                  onClick={() => transformSelected({ fontSize: Math.min(400, selectedObject.fontSize + 12) })}
                >
                  Phóng to
                </Button>
                <Button
                  size="small"
                  disabled={!isEditable || !canManageSelectedObject || selectedObject.fontSize <= 16}
                  onClick={() => transformSelected({ fontSize: Math.max(16, selectedObject.fontSize - 12) })}
                >
                  Thu nhỏ
                </Button>
              </div>
              <Button
                danger
                className="mt-2 w-full"
                disabled={!isEditable || !canManageSelectedObject}
                onClick={handleDelete}
              >
                Xóa đối tượng đã chọn
              </Button>
            </>
          )}
          <div className="mt-5 border-t pt-4">
            <Text strong>Đang chỉnh sửa</Text>
            <div className="mt-2 flex flex-wrap gap-2">
              {(room.participants || []).map((participant) => (
                <span key={participant.account_id} className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                  {participant.account.username}{participant.is_host ? ' · Chủ phòng' : ''}
                </span>
              ))}
            </div>
          </div>
          {document.status === 'finalized' && (
            <Button type="primary" className="mt-4 w-full" onClick={() => navigate(`/group/${code}/result`)}>
              Xem ảnh đã chốt
            </Button>
          )}
        </Card>
      </div>

    </main>
  );
}
