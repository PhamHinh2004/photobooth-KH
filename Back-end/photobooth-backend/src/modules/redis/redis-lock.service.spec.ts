import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { RedisLockService } from './redis-lock.service';

/**
 * In-memory stateful Redis emulator thực thi đúng hành vi nguyên tử của SET NX PX và Lua Script compare-and-delete
 */
class InMemoryRedisSimulator {
  private readonly store = new Map<string, { value: string; expiresAt: number }>();

  private purgeIfExpired(key: string) {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
    }
  }

  async set(
    key: string,
    value: string,
    mode: 'PX' | 'EX',
    duration: number,
    flag?: 'NX',
  ): Promise<'OK' | null> {
    this.purgeIfExpired(key);
    if (flag === 'NX' && this.store.has(key)) {
      return null;
    }
    const ttlMs = mode === 'PX' ? duration : duration * 1000;
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return 'OK';
  }

  async get(key: string): Promise<string | null> {
    this.purgeIfExpired(key);
    return this.store.get(key)?.value ?? null;
  }

  async del(...keys: string[]): Promise<number> {
    let deleted = 0;
    for (const k of keys) {
      if (this.store.delete(k)) deleted++;
    }
    return deleted;
  }

  async eval(
    _script: string,
    _numKeys: number,
    key: string,
    expectedOwnerToken: string,
  ): Promise<number> {
    this.purgeIfExpired(key);
    const current = this.store.get(key);
    if (current && current.value === expectedOwnerToken) {
      this.store.delete(key);
      return 1;
    }
    return 0;
  }
}

describe('RedisLockService (Distributed Mutex + Lua Release + Idempotency)', () => {
  let redisSim: InMemoryRedisSimulator;
  let lockService: RedisLockService;

  beforeEach(() => {
    redisSim = new InMemoryRedisSimulator();
    lockService = new RedisLockService(redisSim as any);
  });

  it('chặn đứng Double-Click đồng thời (chỉ 1 trong 2 request song song được thực thi)', async () => {
    let executions = 0;
    const task = () =>
      lockService.withLock(
        'lock:sub:checkout:user-1',
        5000,
        'Đang xử lý giao dịch',
        async () => {
          executions++;
          await new Promise((r) => setTimeout(r, 30));
          return 'QR_CREATED';
        },
      );

    const results = await Promise.allSettled([task(), task()]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

    expect(executions).toBe(1);
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
  });

  it('Lua Script không xóa nhầm khóa mới của Request B khi Request A nhả khóa muộn bằng token cũ', async () => {
    const lockKey = 'lock:sub:checkout:user-2';
    const tokenA = await lockService.acquireLock(lockKey, 10);
    expect(tokenA).toBeTruthy();

    // Chờ TTL của Request A hết hạn
    await new Promise((r) => setTimeout(r, 20));

    // Request B chiếm được khóa hợp lệ
    const tokenB = await lockService.acquireLock(lockKey, 5000);
    expect(tokenB).toBeTruthy();
    expect(tokenB).not.toBe(tokenA);

    // Request A tỉnh dậy gọi releaseLock với tokenA cũ -> không được xóa khóa của B
    const releasedByStaleA = await lockService.releaseLock(lockKey, tokenA!);
    expect(releasedByStaleA).toBe(false);

    // Request C thử chiếm khóa lúc này vẫn phải bị chặn vì khóa của B còn nguyên
    const tokenC = await lockService.acquireLock(lockKey, 5000);
    expect(tokenC).toBeNull();

    // Request B nhả khóa hợp lệ
    const releasedByB = await lockService.releaseLock(lockKey, tokenB!);
    expect(releasedByB).toBe(true);
  });

  it('xử lý Idempotency-Key chuẩn: trả lại kết quả cũ cho cùng payload và báo lỗi 422 nếu khác payload', async () => {
    await lockService.saveIdempotency(
      'sub_checkout',
      'acc-100',
      'idem-key-abc',
      { planId: 'plan-plus-30d' },
      { payment_url: 'https://zalopay/qr-1' },
      900,
    );

    const hit = await lockService.checkIdempotency<{ payment_url: string }>(
      'sub_checkout',
      'acc-100',
      'idem-key-abc',
      { planId: 'plan-plus-30d' },
    );
    expect(hit?.payment_url).toBe('https://zalopay/qr-1');

    await expect(
      lockService.checkIdempotency(
        'sub_checkout',
        'acc-100',
        'idem-key-abc',
        { planId: 'plan-pro-365d' },
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
