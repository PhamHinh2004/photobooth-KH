import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';

export type RoomEditPolicy = 'host_only' | 'all_participants' | 'collaborative';

export interface RoomMediaIds {
  recordingId?: string;
  gifId?: string;
}

@Injectable()
export class RoomCaptureStore {
  constructor(@Inject('REDIS') private readonly redis: Redis) {}

  /** room:{roomCode}:{username}:{slotIndex} */
  key(roomCode: string, username: string, slotIndex: number) {
    return `room:${roomCode}:${encodeURIComponent(username)}:${slotIndex}`;
  }

  private editPolicyKey(roomCode: string) {
    return `room:${roomCode}:edit-policy`;
  }

  private mediaKey(roomCode: string) {
    return `room:${roomCode}:media`;
  }

  async getEditPolicy(roomCode: string): Promise<RoomEditPolicy> {
    const value = await this.redis.get(this.editPolicyKey(roomCode));
    if (value === 'host_only' || value === 'collaborative') return value;
    return 'all_participants';
  }

  setEditPolicy(roomCode: string, policy: RoomEditPolicy, ttlSeconds: number) {
    return this.redis.set(this.editPolicyKey(roomCode), policy, 'EX', ttlSeconds);
  }

  async getRoomMedia(roomCode: string): Promise<RoomMediaIds | null> {
    const raw = await this.redis.get(this.mediaKey(roomCode));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as RoomMediaIds;
      return {
        ...(typeof parsed.recordingId === 'string' && parsed.recordingId ? { recordingId: parsed.recordingId } : {}),
        ...(typeof parsed.gifId === 'string' && parsed.gifId ? { gifId: parsed.gifId } : {}),
      };
    } catch {
      return null;
    }
  }

  async setRoomMedia(roomCode: string, media: RoomMediaIds, ttlSeconds: number): Promise<RoomMediaIds> {
    const existing = (await this.getRoomMedia(roomCode)) ?? {};
    const merged: RoomMediaIds = {
      ...existing,
      ...(media.recordingId ? { recordingId: media.recordingId } : {}),
      ...(media.gifId ? { gifId: media.gifId } : {}),
    };
    await this.redis.set(this.mediaKey(roomCode), JSON.stringify(merged), 'EX', ttlSeconds);
    return merged;
  }

  save(roomCode: string, username: string, slotIndex: number, buf: Buffer, ttlSeconds: number) {
    return this.redis.set(this.key(roomCode, username, slotIndex), buf, 'EX', ttlSeconds);
  }

  get(roomCode: string, username: string, slotIndex: number): Promise<Buffer | null> {
    return this.redis.getBuffer(this.key(roomCode, username, slotIndex));
  }

  async deleteMany(keys: string[]) {
    if (keys.length) await this.redis.del(...keys);
  }
}
