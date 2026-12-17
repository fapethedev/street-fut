import { BadRequestException, ConflictException } from '@nestjs/common';

export interface PgErrorDetails {
  code: string;
  constraint?: string;
  detail?: string;
}

interface ErrorWithPgFields {
  code?: unknown;
  constraint?: unknown;
  detail?: unknown;
  cause?: unknown;
}

/**
 * Walks Drizzle's wrapped `error.cause` chain to extract the underlying PostgreSQL SQLSTATE error.
 */
export function extractPgError(error: unknown): PgErrorDetails | null {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    const candidate = current as ErrorWithPgFields;
    if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
      return {
        code: candidate.code,
        constraint:
          typeof candidate.constraint === 'string'
            ? candidate.constraint
            : undefined,
        detail:
          typeof candidate.detail === 'string' ? candidate.detail : undefined,
      };
    }
    current = candidate.cause;
  }
  return null;
}

export interface PgErrorMessages {
  unique?: string;
  check?: string;
  foreignKey?: string;
  invalidSyntax?: string;
}

export function mapPgErrorToHttpException(
  error: unknown,
  messages: PgErrorMessages = {},
): never {
  const pgError = extractPgError(error);
  if (!pgError) {
    throw error;
  }

  switch (pgError.code) {
    case '23505':
      throw new ConflictException(
        messages.unique ?? 'Resource already exists',
      );
    case '23514':
      throw new BadRequestException(
        messages.check ??
          `Database constraint violated${pgError.constraint ? `: ${pgError.constraint}` : ''}`,
      );
    case '23503':
      throw new BadRequestException(
        messages.foreignKey ?? 'Referenced resource does not exist',
      );
    case '22P02':
      throw new BadRequestException(
        messages.invalidSyntax ?? 'Invalid identifier format',
      );
    default:
      throw error;
  }
}
