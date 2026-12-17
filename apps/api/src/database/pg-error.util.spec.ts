import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  extractPgError,
  mapPgErrorToHttpException,
} from './pg-error.util.js';

describe('pg-error.util', () => {
  it('extracts PostgreSQL SQLSTATE through nested Drizzle error causes', () => {
    const wrapped = new Error('DrizzleQueryError', {
      cause: {
        code: '23505',
        constraint: 'tournaments_slug_unique',
      },
    });

    expect(extractPgError(wrapped)).toEqual({
      code: '23505',
      constraint: 'tournaments_slug_unique',
      detail: undefined,
    });
  });

  it('maps 23505 to ConflictException', () => {
    const err = { cause: { code: '23505' } };
    expect(() =>
      mapPgErrorToHttpException(err, { unique: 'Slug already taken' }),
    ).toThrow(ConflictException);
  });

  it('maps 23514 check violations to BadRequestException', () => {
    const err = {
      cause: { code: '23514', constraint: 'matches_distinct_teams_check' },
    };
    expect(() => mapPgErrorToHttpException(err)).toThrow(BadRequestException);
  });

  it('maps 23503 foreign key and 22P02 syntax errors to BadRequestException', () => {
    expect(() =>
      mapPgErrorToHttpException({ cause: { code: '23503' } }),
    ).toThrow(BadRequestException);
    expect(() =>
      mapPgErrorToHttpException({ cause: { code: '22P02' } }),
    ).toThrow(BadRequestException);
  });

  it('rethrows unrelated errors unchanged', () => {
    const custom = new Error('boom');
    expect(() => mapPgErrorToHttpException(custom)).toThrow(custom);
  });
});
