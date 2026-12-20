import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { requestContextStorage } from '../request-context.js';
import { ProblemDetailsFilter } from './problem-details.filter.js';

function createMockHost(url = '/api/tournaments') {
  const json = vi.fn();
  const type = vi.fn().mockReturnValue({ json });
  const status = vi.fn().mockReturnValue({ type });
  const response = { headersSent: false, status };
  const request = { method: 'POST', originalUrl: url, url };

  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, type, json };
}

describe('ProblemDetailsFilter', () => {
  it('formats HttpException as RFC 7807 with backward-compatible fields and requestId', () => {
    const filter = new ProblemDetailsFilter();
    const { host, status, type, json } = createMockHost('/api/tournaments');

    requestContextStorage.run({ requestId: 'req-abc-123' }, () => {
      filter.catch(new BadRequestException('Invalid slug format'), host);
    });

    expect(status).toHaveBeenCalledWith(400);
    expect(type).toHaveBeenCalledWith('application/problem+json');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 400,
        statusCode: 400,
        title: 'Bad Request',
        detail: 'Invalid slug format',
        message: 'Invalid slug format',
        instance: '/api/tournaments',
        requestId: 'req-abc-123',
      }),
    );
  });

  it('maps PostgreSQL unique (23505) and check (23514) errors cleanly', () => {
    const filter = new ProblemDetailsFilter();

    const uniqueCase = createMockHost('/api/tournaments');
    filter.catch(
      { code: '23505', constraint: 'tournaments_slug_unique' },
      uniqueCase.host,
    );
    expect(uniqueCase.status).toHaveBeenCalledWith(409);
    expect(uniqueCase.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 409,
        code: 'PG_UNIQUE_VIOLATION',
      }),
    );

    const checkCase = createMockHost('/api/matches');
    filter.catch(
      { cause: { code: '23514', constraint: 'matches_distinct_teams_check' } },
      checkCase.host,
    );
    expect(checkCase.status).toHaveBeenCalledWith(400);
    expect(checkCase.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 400,
        code: 'PG_CHECK_VIOLATION',
      }),
    );
  });
});
