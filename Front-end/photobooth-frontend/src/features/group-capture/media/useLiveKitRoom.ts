import { Room as LkRoom } from 'livekit-client';
import { roomsApi } from '../api/rooms.api';

export interface ConnectLivekitOptions {
  enableCamera?: boolean;
}

export interface LivekitConnectionResult {
  room: LkRoom;
  voiceAllowed: boolean;
  voiceEndReason: string | null;
}

export async function connectLivekitRoom(
  roomId: string,
  options: ConnectLivekitOptions = {},
): Promise<LivekitConnectionResult> {
  const { token, url, voiceAllowed = true, voiceEndReason = null } = await roomsApi.livekitToken(roomId);
  const lk = new LkRoom({ adaptiveStream: true, dynacast: true });
  await lk.connect(url, token);

  if (options.enableCamera !== false) {
    await lk.localParticipant.setCameraEnabled(true);
  }

  return { room: lk, voiceAllowed, voiceEndReason };
}

export async function joinLivekit(roomId: string, options: ConnectLivekitOptions = {}) {
  const { room } = await connectLivekitRoom(roomId, options);
  return room;
}
