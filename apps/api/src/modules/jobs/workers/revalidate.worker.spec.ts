import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../config/env.schema.js';
import type { JobsService } from '../jobs.service.js';
import {
  RevalidateWorker,
  buildRevalidationTags,
} from './revalidate.worker.js';

describe('RevalidateWorker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds deterministic tournament and match cache tags', () => {
    const tags = buildRevalidationTags({
      tournamentSlug: 'street-cup-2026',
      tournamentId: '01950000-0000-7000-8000-000000000010',
      matchId: '01950000-0000-7000-8000-000000000020',
    });

    expect(tags).toEqual([
      'tournaments',
      'tournament:street-cup-2026',
      'tournament-id:01950000-0000-7000-8000-000000000010',
      'match:01950000-0000-7000-8000-000000000020',
    ]);
  });

  it('posts tags to /internal/revalidate with x-revalidate-secret', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ revalidated: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const config = {
      get: vi.fn((key: string) => {
        if (key === 'WEB_APP_URL') return 'http://localhost:3000/';
        if (key === 'REVALIDATE_SECRET') return 'super-secret-value-1234';
        return undefined;
      }),
    } as unknown as ConfigService<AppEnv, true>;

    const jobs = { registerWorker: vi.fn() } as unknown as JobsService;
    const worker = new RevalidateWorker(config, jobs);

    await worker.process({
      tournamentSlug: 'cup-2026',
      tournamentId: '01950000-0000-7000-8000-000000000010',
      matchId: '01950000-0000-7000-8000-000000000020',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/internal/revalidate',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-revalidate-secret': 'super-secret-value-1234',
        },
      }),
    );
  });

  it('throws on non-2xx responses so pg-boss retries with backoff', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Unauthorized', { status: 401 })),
    );

    const config = {
      get: vi.fn((key: string) => {
        if (key === 'WEB_APP_URL') return 'http://localhost:3000';
        if (key === 'REVALIDATE_SECRET') return 'wrong-secret';
        return undefined;
      }),
    } as unknown as ConfigService<AppEnv, true>;

    const worker = new RevalidateWorker(config, {
      registerWorker: vi.fn(),
    } as unknown as JobsService);

    await expect(
      worker.process({
        tournamentSlug: 'cup-2026',
        tournamentId: '01950000-0000-7000-8000-000000000010',
      }),
    ).rejects.toThrow(/revalidation failed \(401\)/);
  });
});
