import { describe, expect, it, vi } from 'vitest';
import {
  createMemoryActionStorage,
  createOfflineMatchQueue,
  type OfflineMatchAction,
} from './offline-match-queue';

describe('offlineMatchQueue', () => {
  it('replays queued actions strictly in FIFO order and deduplicates clientEventId', async () => {
    const queue = createOfflineMatchQueue(createMemoryActionStorage());

    await queue.enqueue({
      type: 'START_MATCH',
      matchId: 'm1',
    });
    const ev1 = await queue.enqueue({
      type: 'RECORD_EVENT',
      matchId: 'm1',
      clientEventId: '00000000-0000-4000-8000-000000000001',
      payload: {
        clientEventId: '00000000-0000-4000-8000-000000000001',
        type: 'GOAL',
        teamId: 'team-a',
        minute: 12,
      },
    });
    // Duplicate clientEventId should not create a second entry
    const ev1Dup = await queue.enqueue({
      type: 'RECORD_EVENT',
      matchId: 'm1',
      clientEventId: '00000000-0000-4000-8000-000000000001',
      payload: {
        clientEventId: '00000000-0000-4000-8000-000000000001',
        type: 'GOAL',
        teamId: 'team-a',
        minute: 12,
      },
    });
    await queue.enqueue({
      type: 'FINISH_MATCH',
      matchId: 'm1',
      payload: {},
    });

    expect(ev1Dup.id).toBe(ev1.id);
    expect(await queue.listActions('m1')).toHaveLength(3);

    const executedOrder: OfflineMatchAction['type'][] = [];
    const summary = await queue.flush('m1', async (action) => {
      executedOrder.push(action.type);
      return { outcome: 'synced' };
    });

    expect(executedOrder).toEqual(['START_MATCH', 'RECORD_EVENT', 'FINISH_MATCH']);
    expect(summary).toEqual({
      syncedCount: 3,
      conflictCount: 0,
      remainingCount: 0,
      stoppedOnRetryableError: false,
    });
    expect(await queue.listActions('m1')).toHaveLength(0);
  });

  it('halts replay on retryable network errors to preserve causal order', async () => {
    const queue = createOfflineMatchQueue(createMemoryActionStorage());

    await queue.enqueue({ type: 'START_MATCH', matchId: 'm2' });
    await queue.enqueue({
      type: 'RECORD_EVENT',
      matchId: 'm2',
      clientEventId: '00000000-0000-4000-8000-000000000002',
      payload: {
        clientEventId: '00000000-0000-4000-8000-000000000002',
        type: 'GOAL',
        teamId: 'team-a',
      },
    });

    const executor = vi
      .fn()
      .mockResolvedValueOnce({ outcome: 'retryable_error', message: 'Offline' });

    const summary = await queue.flush('m2', executor);

    expect(executor).toHaveBeenCalledTimes(1);
    expect(summary).toEqual({
      syncedCount: 0,
      conflictCount: 0,
      remainingCount: 2,
      stoppedOnRetryableError: true,
    });

    const pending = await queue.listActions('m2');
    expect(pending[0]?.attempts).toBe(1);
    expect(pending[0]?.status).toBe('PENDING');
  });

  it('marks permanent 4xx errors as CONFLICT without blocking subsequent actions', async () => {
    const queue = createOfflineMatchQueue(createMemoryActionStorage());

    await queue.enqueue({
      type: 'RECORD_EVENT',
      matchId: 'm3',
      clientEventId: '00000000-0000-4000-8000-000000000003',
      payload: {
        clientEventId: '00000000-0000-4000-8000-000000000003',
        type: 'GOAL',
        teamId: 'invalid-team',
      },
    });
    await queue.enqueue({
      type: 'RECORD_EVENT',
      matchId: 'm3',
      clientEventId: '00000000-0000-4000-8000-000000000004',
      payload: {
        clientEventId: '00000000-0000-4000-8000-000000000004',
        type: 'YELLOW_CARD',
        teamId: 'team-a',
      },
    });

    const executor = vi
      .fn()
      .mockResolvedValueOnce({
        outcome: 'permanent_error',
        message: 'Invalid teamId',
      })
      .mockResolvedValueOnce({ outcome: 'synced' });

    const summary = await queue.flush('m3', executor);

    expect(summary).toEqual({
      syncedCount: 1,
      conflictCount: 1,
      remainingCount: 0,
      stoppedOnRetryableError: false,
    });

    const items = await queue.listActions('m3');
    expect(items).toHaveLength(1);
    expect(items[0]?.status).toBe('CONFLICT');
    expect(items[0]?.lastError).toBe('Invalid teamId');
  });
});
