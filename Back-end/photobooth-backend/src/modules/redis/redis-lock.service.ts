import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import type { Redis } from 'ioredis';

export interface CachedTierPayload {
  tier: 'free' | 'plus' | 'pro';
  current_period_end: string | null;
  booking_discount_pct: number;
  free_extra_frames: number;
}

interface IdempotencyEntry<T = unknown> {
  requestHash: string;
  response: T;
  createdAt: string;
}

/**
 * Lua Script nguyên tử: chỉ xóa key khóa nếu giá trị đang lưu khớp chính xác với ownerToken.
 * Ngăn chặn triệt để lỗi Request A bị treo quá TTL rồi xóa nhầm khóa mới của Request B.
 */
const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export const REDIS_FALLBACK_TOKEN = '__REDIS_FALLBACK__';

@Injectable()
export class RedisLockService {
  private readonly logger = new Logger(RedisLockService.name);

  constructor(@Optional() @Inject('REDIS') private readonly redis?: Redis) {}

  /**
   * Chiếm khóa phân tán (Distributed Mutex) với SET NX PX.
   * Trả về ownerToken nếu chiếm khóa thành công, null nếu đang bị khóa bởi request khác,
   * hoặc REDIS_FALLBACK_TOKEN nếu kết nối Redis tạm thời gián đoạn (để tầng DB dùng Advisory Lock).
   */
  async acquireLock(lockKey: string, ttlMs = 10000): Promise<string | null> {
    if (!this.redis) {
      return REDIS_FALLBACK_TOKEN;
    }

    const ownerToken = randomUUID();
    try {
      const result = await this.redis.set(lockKey, ownerToken, 'PX', ttlMs, 'NX');
      return result === 'OK' ? ownerToken : null;
    } catch (err: any) {
      this.logger.warn(
        `[RedisLock] Không thể kết nối Redis cho key "${lockKey}", chuyển sang PostgreSQL Advisory Lock fallback: ${err?.message}`,
      );
      return REDIS_FALLBACK_TOKEN;
    }
  }

  /**
   * Nhả khóa phân tán an toàn bằng Lua Script nguyên tử.
   */
  async releaseLock(lockKey: string, ownerToken: string): Promise<boolean> {
    if (!this.redis || ownerToken === REDIS_FALLBACK_TOKEN) {
      return true;
    }

    try {
      const deleted = await this.redis.eval(RELEASE_LOCK_LUA, 1, lockKey, ownerToken);
      return Number(deleted) === 1;
    } catch (err: any) {
      this.logger.warn(`[RedisLock] Lỗi khi nhả khóa "${lockKey}": ${err?.message}`);
      return false;
    }
  }

  /**
   * Thực thi tác vụ bên trong khóa phân tán (chặn Double-Click đồng thời cùng mili-giây).
   */
  async withLock<T>(
    lockKey: string,
    ttlMs: number,
    conflictMessage: string,
    work: (ctx: { isFallback: boolean }) => Promise<T>,
  ): Promise<T> {
    const token = await this.acquireLock(lockKey, ttlMs);
    if (!token) {
      throw new ConflictException(conflictMessage);
    }

    try {
      return await work({ isFallback: token === REDIS_FALLBACK_TOKEN });
    } finally {
      await this.releaseLock(lockKey, token);
    }
  }

  /**
   * Kiểm tra Idempotency-Key (chặn click lặp tuần tự do lag mạng / retry).
   * Nếu trùng key nhưng khác payload sẽ trả 422 theo chuẩn RFC Idempotency.
   */
  async checkIdempotency<T>(
    scope: string,
    accountId: string,
    idempotencyKey: string | undefined,
    payload: unknown,
  ): Promise<T | null> {
    const normalized = this.normalizeIdempotencyKey(idempotencyKey);
    if (!normalized || !this.redis) {
      return null;
    }

    const redisKey = this.buildIdemKey(scope, accountId, normalized);
    const requestHash = this.hashPayload(payload);

    try {
      const raw = await this.redis.get(redisKey);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as IdempotencyEntry<T>;
      if (parsed.requestHash !== requestHash) {
        throw new UnprocessableEntityException(
          'X-Idempotency-Key này đã được gắn với một gói thanh toán khác. Vui lòng tạo mã định danh mới.',
        );
      }

      this.logger.debug(`[Idempotency] Trả kết quả cache cho key "${redisKey}"`);
      return parsed.response;
    } catch (err: any) {
      if (err instanceof UnprocessableEntityException) {
        throw err;
      }
      this.logger.warn(`[Idempotency] Lỗi đọc cache "${redisKey}": ${err?.message}`);
      return null;
    }
  }

  async saveIdempotency<T>(
    scope: string,
    accountId: string,
    idempotencyKey: string | undefined,
    payload: unknown,
    response: T,
    ttlSeconds = 900,
  ): Promise<void> {
    const normalized = this.normalizeIdempotencyKey(idempotencyKey);
    if (!normalized || !this.redis) {
      return;
    }

    const redisKey = this.buildIdemKey(scope, accountId, normalized);
    const entry: IdempotencyEntry<T> = {
      requestHash: this.hashPayload(payload),
      response,
      createdAt: new Date().toISOString(),
    };

    try {
      await this.redis.set(redisKey, JSON.stringify(entry), 'EX', ttlSeconds);
    } catch (err: any) {
      this.logger.warn(`[Idempotency] Lỗi ghi cache "${redisKey}": ${err?.message}`);
    }
  }

  async invalidateIdempotency(
    scope: string,
    accountId: string,
    idempotencyKey?: string | null,
  ): Promise<void> {
    const normalized = this.normalizeIdempotencyKey(idempotencyKey ?? undefined);
    if (!normalized || !this.redis) return;

    try {
      await this.redis.del(this.buildIdemKey(scope, accountId, normalized));
    } catch {
      // Bỏ qua lỗi xóa cache
    }
  }

  /**
   * Cache-Aside cho Hạng Thuê Bao (Tier Entitlement) để kiểm tra quyền trong < 1ms.
   */
  async getCachedTier(accountId: string): Promise<CachedTierPayload | null> {
    if (!this.redis || !accountId) return null;

    const key = `sub:tier:${accountId}`;
    try {
      const raw = await this.redis.get(key);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as CachedTierPayload;
      if (
        parsed.current_period_end &&
        new Date(parsed.current_period_end).getTime() <= Date.now()
      ) {
        await this.redis.del(key);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async setCachedTier(
    accountId: string,
    payload: CachedTierPayload,
    ttlSeconds = 300,
  ): Promise<void> {
    if (!this.redis || !accountId) return;

    let effectiveTtl = ttlSeconds;
    if (payload.current_period_end) {
      const remainingSec = Math.floor(
        (new Date(payload.current_period_end).getTime() - Date.now()) / 1000,
      );
      if (remainingSec <= 0) return;
      effectiveTtl = Math.min(ttlSeconds, remainingSec);
    }

    try {
      await this.redis.set(`sub:tier:${accountId}`, JSON.stringify(payload), 'EX', effectiveTtl);
    } catch {
      // Bỏ qua lỗi ghi cache
    }
  }

  async invalidateTierCache(accountId: string): Promise<void> {
    if (!this.redis || !accountId) return;
    try {
      await this.redis.del(`sub:tier:${accountId}`);
    } catch {
      // Bỏ qua lỗi xóa cache
    }
  }

  private normalizeIdempotencyKey(key?: string): string | null {
    if (!key) return null;
    const trimmed = key.trim();
    if (!trimmed || trimmed.length > 128) return null;
    return trimmed;
  }

  private buildIdemKey(scope: string, accountId: string, key: string): string {
    return `idem:${scope}:${accountId}:${key}`;
  }

  private hashPayload(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload ?? {})).digest('hex');
  }
}
