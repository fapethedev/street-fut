import type { MessageEvent } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../config/env.schema.js';
import { RealtimeService } from './realtime.service.js';
import { PG_LIVE_CHANNEL } from './realtime.types.js';

function createRealtimeService(enabled = false) {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  const pool = { query } as unknown as Pool;
  const config = {
    get: vi.fn((key: string) => {
      if (key === 'REALTIME_ENABLED') return enabled;
      if (key === 'DATABASE_URL') {
        return 'postgresql://postgres:postgres@localhost:5432/street_fut';
      }
      return undefined;
    }),
  } as unknown as ConfigService<AppEnv, true>;

  return { service: new RealtimeService(config, pool), query };
}

describe('RealtimeService', () => {
  it('emits connected event and filters live notifications by matchId', async () => {
    const { service } = createRealtimeService(false);
    await service.onModuleInit();

    const received: MessageEvent[] = [];
    let completed = false;
    const sub = service.streamForMatch('match-1').subscribe({
      next: (ev) => received.push(ev),
      complete: () => {
        completed = true;
      },
    });

    service.handleRawNotification(
      JSON.stringify({
        type: 'match.event_recorded',
        tournamentId: 'tour-1',
        matchId: 'match-2',
        homeScore: 1,
        awayScore: 0,
        updatedAt: '2026-12-18T10:00:00.000Z',
      }),
    );

    service.handleRawNotification(
      JSON.stringify({
        type: 'match.event_recorded',
        tournamentId: 'tour-1',
        matchId: 'match-1',
        homeScore: 2,
        awayScore: 1,
        updatedAt: '2026-12-18T10:01:00.000Z',
      }),
    );

    // Malformed payload should be safely ignored
    service.handleRawNotification('{not-valid-json');

    expect(received).toHaveLength(2);
    expect(received[0]?.type).toBe('connected');
    expect(received[1]?.type).toBe('match.event_recorded');
    expect(received[1]?.data).toMatchObject({
      matchId: 'match-1',
      homeScore: 2,
      awayScore: 1,
    });

    service.beforeApplicationShutdown();
    expect(completed).toBe(true);
    sub.unsubscribe();
  });

  it('publishes pg_notify on the configured channel when realtime is enabled', async () => {
    const { service, query } = createRealtimeService(true);
    // Simulate enabled state without opening a real socket in unit tests
    (service as unknown as { enabled: boolean }).enabled = true;

    const payload = {
      type: 'match.finished' as const,
      tournamentId: 'tour-1',
      matchId: 'match-1',
      status: 'FINISHED' as const,
      homeScore: 3,
      awayScore: 1,
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    await service.publish(payload);

    expect(query).toHaveBeenCalledWith('SELECT pg_notify($1, $2)', [
      PG_LIVE_CHANNEL,
      JSON.stringify(payload),
    ]);
  });

  it('streams tournament-level updates across multiple matches', async () => {
    const { service } = createRealtimeService(false);
    await service.onModuleInit();

    const received: MessageEvent[] = [];
    const sub = service.streamForTournament('tour-A').subscribe((ev) => {
      received.push(ev);
    });

    await service.publish({
      type: 'document.ready',
      tournamentId: 'tour-A',
      matchId: 'match-9',
      documentId: 'doc-1',
      updatedAt: '2026-12-18T12:00:00.000Z',
    });

    await service.publish({
      type: 'match.started',
      tournamentId: 'tour-B',
      matchId: 'match-10',
      updatedAt: '2026-12-18T12:01:00.000Z',
    });

    expect(received.map((ev) => ev.type)).toEqual([
      'connected',
      'document.ready',
    ]);
    sub.unsubscribe();
    service.beforeApplicationShutdown();
  });

  it('replays missed events when reconnecting with Last-Event-ID', async () => {
    const { service } = createRealtimeService(false);
    await service.onModuleInit();

    await service.publish({
      type: 'match.started',
      tournamentId: 'tour-1',
      matchId: 'match-replay',
      status: 'LIVE',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });

    await service.publish({
      type: 'match.event_recorded',
      tournamentId: 'tour-1',
      matchId: 'match-replay',
      homeScore: 1,
      awayScore: 0,
      updatedAt: '2026-12-20T10:01:00.000Z',
    });

    const received: MessageEvent[] = [];
    const sub = service.streamForMatch('match-replay', '1').subscribe((ev) => {
      received.push(ev);
    });

    expect(received.map((ev) => ev.type)).toEqual([
      'connected',
      'match.event_recorded',
    ]);
    expect(received[1]?.id).toBe('2');
    sub.unsubscribe();
    service.beforeApplicationShutdown();
  });
});
