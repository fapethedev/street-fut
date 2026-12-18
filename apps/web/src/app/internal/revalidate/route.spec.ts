import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTagMock = vi.fn();

vi.mock('next/cache', () => ({
  revalidateTag: (...args: unknown[]) => revalidateTagMock(...args),
}));

import { POST } from './route';

describe('POST /internal/revalidate', () => {
  beforeEach(() => {
    revalidateTagMock.mockReset();
    process.env.REVALIDATE_SECRET = 'test-revalidate-secret-1234';
  });

  it('rejects requests with missing or invalid secret', async () => {
    const req = new NextRequest('http://localhost:3000/internal/revalidate', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': 'wrong-secret',
      },
      body: JSON.stringify({ tags: ['tournaments'] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('revalidates unique tags immediately when secret matches', async () => {
    const req = new NextRequest('http://localhost:3000/internal/revalidate', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': 'test-revalidate-secret-1234',
      },
      body: JSON.stringify({
        tags: ['tournaments', 'tournament:cup-2026', 'tournaments'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { revalidated: boolean; tags: string[] };
    expect(json.revalidated).toBe(true);
    expect(json.tags).toEqual(['tournaments', 'tournament:cup-2026']);
    expect(revalidateTagMock).toHaveBeenCalledWith('tournaments', { expire: 0 });
    expect(revalidateTagMock).toHaveBeenCalledWith('tournament:cup-2026', {
      expire: 0,
    });
  });
});
