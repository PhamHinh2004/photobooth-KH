import { Room, type RoomEditPolicy } from '../types';
import axios from 'axios';
import i18n from '@/shared/i18n';
import { useAuthStore } from '@/shared/stores/auth.store';
import { API_BASE_URL } from '@/shared/api/apiConfig';

const API = API_BASE_URL;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface RoomResultPayload {
  photo?: { processed_file_url?: string | null } | null;
  recording?: { file_url?: string | null } | null;
  gif?: { image_url?: string | null } | null;
  sessionResult?: { id: string } | null;
}

export interface RoomAlbumResponse {
  room: {
    id: string;
    roomCode: string;
    name?: string | null;
    hostAccountId?: string;
    completedAt: string;
    expiresAt: string;
    editPolicy: RoomEditPolicy;
  };
  photos: Array<{
    id: string;
    url: string;
    originalUrl?: string;
    ownerName: string;
    ownerId: string;
    createdAt: string;
  }>;
  recording: { id: string; url: string; duration?: number } | null;
  gif: { id: string; url: string } | null;
}

export type DriveExportStatus = 'PENDING' | 'UPLOADING' | 'DONE' | 'FAILED' | 'EXPIRED';
export type DriveShareMode = 'MEMBERS' | 'LINK';

export interface DriveExportRecord {
  id: string;
  sourceType: 'room' | 'booking';
  sourceId: string;
  status: DriveExportStatus;
  shareMode: DriveShareMode;
  sharedEmails: string[];
  unsharedEmails: string[];
  driveFolderUrl: string | null;
  totalFiles: number;
  uploadedFiles: number;
  error: string | null;
  attempts: number;
  expiresAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface RoomResultVariant {
  id: string;
  accountId: string;
  username: string;
  createdAt: string;
  photoUrl: string;
}

export interface SharedEditObject {
  id: string;
  type: 'sticker' | 'text' | 'image';
  value: string;
  x: number;
  y: number;
  fontSize: number;
  rotation: number;
  flipX?: boolean;
  color?: string;
  fontFamily?: string;
  fontWeight?: number;
  createdBy?: string;
}

export interface SharedEditDocument {
  roomId: string;
  baseImageUrl: string;
  frameImageUrl: string;
  baseIncludesFrame?: boolean;
  canvasWidth: number;
  canvasHeight: number;
  objects: SharedEditObject[];
  seq: number;
  status: 'editing' | 'finalized';
  editEndsAt: string;
  finalImageUrl: string | null;
  serverNow?: string;
  isExpired?: boolean;
}

function getToken() {
  return useAuthStore.getState().token || localStorage.getItem('accessToken');
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(init.headers ?? {})
    },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new ApiError(res.status, errorData?.message ?? res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const roomsApi = {
  create: (dto: { name?: string; max_participants: number; countdown_seconds: number; lobby_timeout_seconds: number }) =>
    req<Room>('/rooms', json(dto)),

  selectFrame: (id: string, frameId: string) =>
    req(`/rooms/${id}/frame`, { ...json({ frameId }), method: 'PATCH' }),

  getByCode: (code: string) => req<Room>(`/rooms/code/${code}`),

  join: (id: string) => req(`/rooms/${id}/join`, json({})),

  ready: (id: string) => req(`/rooms/${id}/participants/me/ready`, { method: 'PATCH' }),

  leaveLobby: (id: string, keepalive = false) =>
    req(`/rooms/${id}/participants/me/leave`, { method: 'PATCH', keepalive }),

  openStudio: (id: string) => req(`/rooms/${id}/open-studio`, json({})),

  setEditPolicy: (id: string, policy: RoomEditPolicy) =>
    req<{ roomId: string; edit_policy: RoomEditPolicy }>(`/rooms/${id}/edit-policy`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ policy }),
    }),

  livekitToken: (id: string) =>
    req<{
      token: string;
      url: string;
      voiceAllowed?: boolean;
      voiceEndReason?: string | null;
    }>(`/rooms/${id}/livekit-token`, json({})),

  startCountdown: (id: string) => req(`/rooms/${id}/start-countdown`, json({})),

  uploadCapture: async (id: string, jpeg: Blob, roundIndex: number) => {
    const f = new FormData();
    f.append('file', jpeg, 'capture.jpg');
    f.append('roundIndex', String(roundIndex));
    const token = getToken();
    const res = await axios.post(`${API}/rooms/${id}/captures`, f, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return res.data;
  },

  getCapture: async (id: string, slotIndex: number) => {
    const res = await fetch(`${API}/rooms/${id}/captures/${slotIndex}`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (!res.ok) throw new ApiError(res.status, res.status === 410 ? i18n.t('groupCapture.api.rawExpired') : i18n.t('groupCapture.api.downloadImageFailed'));
    return res.blob();
  },

  compose: async (id: string, original: Blob, processed: Blob, recordingId?: string, gifId?: string) => {
    const f = new FormData();
    f.append('original', original, 'original.png');
    f.append('processed', processed, 'processed.png');
    if (recordingId) f.append('recordingId', recordingId);
    if (gifId) f.append('gifId', gifId);

    const token = getToken();
    const res = await axios.post(`${API}/rooms/${id}/compose`, f, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return res.data;
  },

  result: (id: string) => req<RoomResultPayload>(`/rooms/${id}/result`),

  results: (id: string) =>
    req<{ results: RoomResultVariant[] }>(`/rooms/${id}/results`),

  startSharedEditing: async (id: string, baseImage: Blob, recordingId?: string, gifId?: string) => {
    const formData = new FormData();
    formData.append('file', baseImage, 'shared-base.png');
    if (recordingId) formData.append('recordingId', recordingId);
    if (gifId) formData.append('gifId', gifId);
    const token = getToken();
    const response = await axios.post<SharedEditDocument>(`${API}/rooms/${id}/shared-edit`, formData, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
  },

  sharedDocument: (id: string) => req<SharedEditDocument>(`/rooms/${id}/shared-edit`),

  uploadSharedEditAsset: async (id: string, image: Blob) => {
    const formData = new FormData();
    formData.append('file', image, 'shared-icon.png');
    const token = getToken();
    const response = await axios.post<{ imageUrl: string }>(`${API}/rooms/${id}/shared-edit/assets`, formData, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data.imageUrl;
  },

  finalizeSharedEditing: async (id: string, image: Blob, seq: number) => {
    const formData = new FormData();
    formData.append('file', image, 'shared-result.png');
    formData.append('seq', String(seq));
    const token = getToken();
    const response = await axios.post(`${API}/rooms/${id}/shared-edit/finalize`, formData, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
  },

  getAlbum: (code: string) => req<RoomAlbumResponse>(`/rooms/code/${code}/album`),

  getDriveExport: (roomId: string) =>
    req<DriveExportRecord>(`/drive-exports/by-source/room/${roomId}`),

  requestDriveExport: (roomId: string) =>
    req<DriveExportRecord>('/drive-exports', json({ sourceType: 'room', sourceId: roomId })),

  retryDriveExport: (exportId: string) =>
    req<DriveExportRecord>(`/drive-exports/${exportId}/retry`, json({})),
};
