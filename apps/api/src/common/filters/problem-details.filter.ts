import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getCurrentRequestId } from '../request-context.js';

interface PgErrorShape {
  code?: string;
  constraint?: string;
  detail?: string;
  cause?: PgErrorShape;
}

function extractPgError(error: unknown): PgErrorShape | null {
  if (!error || typeof error !== 'object') {
    return null;
  }
  const candidate = error as PgErrorShape;
  if (typeof candidate.code === 'string') {
    return candidate;
  }
  if (candidate.cause && typeof candidate.cause.code === 'string') {
    return candidate.cause;
  }
  return null;
}

function statusToTitle(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'Bad Request';
    case HttpStatus.UNAUTHORIZED:
      return 'Unauthorized';
    case HttpStatus.FORBIDDEN:
      return 'Forbidden';
    case HttpStatus.NOT_FOUND:
      return 'Not Found';
    case HttpStatus.CONFLICT:
      return 'Conflict';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'Too Many Requests';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'Service Unavailable';
    default:
      return status >= 500 ? 'Internal Server Error' : 'Error';
  }
}

export interface ProblemDetailsBody {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  code?: string;
  // Backward-compatible NestJS fields
  statusCode: number;
  message: string | string[];
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    if (response.headersSent) {
      return;
    }

    const requestId = getCurrentRequestId();
    const instance = request.originalUrl ?? request.url ?? '/';

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let detail = 'An unexpected error occurred';
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        message = payload;
        detail = payload;
      } else if (payload && typeof payload === 'object') {
        const record = payload as Record<string, unknown>;
        if (Array.isArray(record.message)) {
          message = record.message.map(String);
          detail = message.join('; ');
        } else if (typeof record.message === 'string') {
          message = record.message;
          detail = record.message;
        } else {
          message = exception.message;
          detail = exception.message;
        }
        if (typeof record.code === 'string') {
          code = record.code;
        }
      }
    } else {
      const pgErr = extractPgError(exception);
      if (pgErr?.code === '23505') {
        status = HttpStatus.CONFLICT;
        code = 'PG_UNIQUE_VIOLATION';
        message = 'A conflicting resource already exists';
        detail = pgErr.constraint
          ? `Unique constraint "${pgErr.constraint}" violated`
          : message;
      } else if (pgErr?.code === '23514') {
        status = HttpStatus.BAD_REQUEST;
        code = 'PG_CHECK_VIOLATION';
        message = 'Database invariant check failed';
        detail = pgErr.constraint
          ? `Check constraint "${pgErr.constraint}" violated`
          : message;
      } else if (pgErr?.code === '23503') {
        status = HttpStatus.CONFLICT;
        code = 'PG_FOREIGN_KEY_VIOLATION';
        message = 'Referenced resource does not exist or is still in use';
        detail = pgErr.constraint
          ? `Foreign key constraint "${pgErr.constraint}" violated`
          : message;
      } else if (pgErr?.code === '22P02') {
        status = HttpStatus.BAD_REQUEST;
        code = 'PG_INVALID_INPUT';
        message = 'Invalid identifier or input syntax';
        detail = message;
      } else {
        this.logger.error('Unhandled API exception', {
          requestId,
          method: request.method,
          path: instance,
          error:
            exception instanceof Error ? exception.message : String(exception),
        });
      }
    }

    const body: ProblemDetailsBody = {
      type: `https://street-fut.local/problems/${status}`,
      title: statusToTitle(status),
      status,
      detail,
      instance,
      ...(requestId ? { requestId } : {}),
      ...(code ? { code } : {}),
      statusCode: status,
      message,
    };

    response.status(status).type('application/problem+json').json(body);
  }
}
