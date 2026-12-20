import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface.js';
import type { Pool } from 'pg';
import { PG_POOL } from '../../database/database.constants.js';

interface MemoryBucket {
  hits: number;
  expiresAtMs: number;
  blockedUntilMs: number | null;
}

interface PgThrottleRow {
  hits: number;
  expires_at_ms: string;
  blocked_until_ms: string | null;
}

/**
 * 100% PostgreSQL 18 ThrottlerStorage (zero Redis) using an atomic UPSERT on
 * `public.throttler_entries`, with an automatic in-memory fallback when running
 * offline smoke tests without a PostgreSQL server.
 */
@Injectable()
export class PgThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(PgThrottlerStorage.name);
  private readonly memoryFallback = new Map<string, MemoryBucket>();
  private warnedOffline = false;

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const scopedKey = `${throttlerName}:${key}`;
    const nowMs = Date.now();
    const effectiveBlockMs = blockDuration > 0 ? blockDuration : ttl;

    try {
      const result = await this.pool.query<PgThrottleRow>(
        `
        INSERT INTO throttler_entries (key, hits, expires_at, blocked_until)
        VALUES (
          $1,
          1,
          NOW() + ($2::bigint * interval '1 millisecond'),
          CASE WHEN 1 > $3 THEN NOW() + ($4::bigint * interval '1 millisecond') ELSE NULL END
        )
        ON CONFLICT (key) DO UPDATE SET
          hits = CASE
            WHEN throttler_entries.expires_at <= NOW() THEN 1
            ELSE throttler_entries.hits + 1
          END,
          expires_at = CASE
            WHEN throttler_entries.expires_at <= NOW()
              THEN NOW() + ($2::bigint * interval '1 millisecond')
            ELSE throttler_entries.expires_at
          END,
          blocked_until = CASE
            WHEN throttler_entries.blocked_until IS NOT NULL AND throttler_entries.blocked_until > NOW()
              THEN throttler_entries.blocked_until
            WHEN (CASE WHEN throttler_entries.expires_at <= NOW() THEN 1 ELSE throttler_entries.hits + 1 END) > $3
              THEN NOW() + ($4::bigint * interval '1 millisecond')
            ELSE NULL
          END
        RETURNING
          hits,
          (EXTRACT(EPOCH FROM expires_at) * 1000)::bigint::text AS expires_at_ms,
          CASE WHEN blocked_until IS NOT NULL
            THEN (EXTRACT(EPOCH FROM blocked_until) * 1000)::bigint::text
            ELSE NULL
          END AS blocked_until_ms
        `,
        [scopedKey, ttl, limit, effectiveBlockMs],
      );

      const row = result.rows[0];
      if (!row) {
        return this.incrementInMemory(scopedKey, ttl, limit, effectiveBlockMs, nowMs);
      }

      const expiresAtMs = Number(row.expires_at_ms);
      const blockedUntilMs = row.blocked_until_ms
        ? Number(row.blocked_until_ms)
        : null;
      const isBlocked = blockedUntilMs !== null && blockedUntilMs > nowMs;

      return {
        totalHits: row.hits,
        timeToExpire: Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000)),
        isBlocked,
        timeToBlockExpire: isBlocked
          ? Math.max(0, Math.ceil((blockedUntilMs - nowMs) / 1000))
          : 0,
      };
    } catch (error) {
      if (!this.warnedOffline) {
        this.warnedOffline = true;
        this.logger.warn(
          `PostgreSQL throttler storage unavailable (${error instanceof Error ? error.message : 'unknown'}); falling back to in-memory counters`,
        );
      }
      return this.incrementInMemory(
        scopedKey,
        ttl,
        limit,
        effectiveBlockMs,
        nowMs,
      );
    }
  }

  private incrementInMemory(
    scopedKey: string,
    ttl: number,
    limit: number,
    blockDurationMs: number,
    nowMs: number,
  ): ThrottlerStorageRecord {
    const existing = this.memoryFallback.get(scopedKey);
    let bucket: MemoryBucket;

    if (!existing || existing.expiresAtMs <= nowMs) {
      bucket = {
        hits: 1,
        expiresAtMs: nowMs + ttl,
        blockedUntilMs: 1 > limit ? nowMs + blockDurationMs : null,
      };
    } else {
      const nextHits = existing.hits + 1;
      const stillBlocked =
        existing.blockedUntilMs !== null && existing.blockedUntilMs > nowMs;
      bucket = {
        hits: nextHits,
        expiresAtMs: existing.expiresAtMs,
        blockedUntilMs: stillBlocked
          ? existing.blockedUntilMs
          : nextHits > limit
            ? nowMs + blockDurationMs
            : null,
      };
    }

    this.memoryFallback.set(scopedKey, bucket);
    const isBlocked =
      bucket.blockedUntilMs !== null && bucket.blockedUntilMs > nowMs;

    return {
      totalHits: bucket.hits,
      timeToExpire: Math.max(0, Math.ceil((bucket.expiresAtMs - nowMs) / 1000)),
      isBlocked,
      timeToBlockExpire: isBlocked && bucket.blockedUntilMs
        ? Math.max(0, Math.ceil((bucket.blockedUntilMs - nowMs) / 1000))
        : 0,
    };
  }
}
