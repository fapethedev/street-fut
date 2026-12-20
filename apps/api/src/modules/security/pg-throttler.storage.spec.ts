import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PgThrottlerStorage } from './pg-throttler.storage.js';

describe('PgThrottlerStorage', () => {
  it('increments and blocks atomically via PostgreSQL UPSERT', async () => {
    const futureMs = Date.now() + 30_000;
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            hits: 1,
            expires_at_ms: String(futureMs),
            blocked_until_ms: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            hits: 3,
            expires_at_ms: String(futureMs),
            blocked_until_ms: String(futureMs),
          },
        ],
      });

    const storage = new PgThrottlerStorage({ query } as unknown as Pool);

    const first = await storage.increment('ip:127.0.0.1', 60_000, 2, 0, 'default');
    expect(first.totalHits).toBe(1);
    expect(first.isBlocked).toBe(false);

    const blocked = await storage.increment(
      'ip:127.0.0.1',
      60_000,
      2,
      0,
      'default',
    );
    expect(blocked.totalHits).toBe(3);
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBeGreaterThan(0);
  });

  it('falls back gracefully to in-memory counters if PostgreSQL is offline', async () => {
    const query = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const storage = new PgThrottlerStorage({ query } as unknown as Pool);

    const first = await storage.increment('ip:10.0.0.1', 60_000, 2, 0, 'default');
    const second = await storage.increment('ip:10.0.0.1', 60_000, 2, 0, 'default');
    const third = await storage.increment('ip:10.0.0.1', 60_000, 2, 0, 'default');

    expect(first.isBlocked).toBe(false);
    expect(second.isBlocked).toBe(false);
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(true);
  });
});
