import { describe, expect, it, vi } from 'vitest';
import type { Database } from '../../database/database.module.js';
import type { JobsService } from '../jobs/jobs.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns ok for liveness probe', () => {
    const execute = vi.fn();
    const db = { execute } as unknown as Database;
    const jobs = { getStatus: vi.fn(() => 'up' as const) } as unknown as JobsService;
    const controller = new HealthController(db, jobs);

    const res = controller.getHealth();
    expect(res.status).toBe('ok');
    expect(res.service).toBe('street-fut-api');
    expect(execute).not.toHaveBeenCalled();
  });

  it('reports ok readiness when postgres responds and pg-boss is up', async () => {
    const db = {
      execute: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
    } as unknown as Database;
    const jobs = { getStatus: vi.fn(() => 'up' as const) } as unknown as JobsService;
    const controller = new HealthController(db, jobs);

    const res = await controller.getReadiness();
    expect(res.status).toBe('ok');
    expect(res.database).toBe('up');
    expect(res.pgBoss).toBe('up');
  });

  it('reports degraded readiness when postgres fails', async () => {
    const db = {
      execute: vi.fn().mockRejectedValue(new Error('connection refused')),
    } as unknown as Database;
    const jobs = { getStatus: vi.fn(() => 'disabled' as const) } as unknown as JobsService;
    const controller = new HealthController(db, jobs);

    const res = await controller.getReadiness();
    expect(res.status).toBe('degraded');
    expect(res.database).toBe('down');
    expect(res.pgBoss).toBe('disabled');
  });
});
