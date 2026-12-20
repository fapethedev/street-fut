import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

interface AuthenticatedExpressRequest extends Request {
  user?: { id?: string };
  session?: { user?: { id?: string } };
}

@Injectable()
export class UserOrIpThrottlerGuard extends ThrottlerGuard {
  protected override async shouldSkip(
    context: ExecutionContext,
  ): Promise<boolean> {
    if (await super.shouldSkip(context)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const path = request?.originalUrl ?? request?.url ?? '';
    // Better Auth manages its own rate limiting under /api/auth/*
    if (path.startsWith('/api/auth')) {
      return true;
    }
    return false;
  }

  protected override getTracker(
    req: Record<string, unknown>,
  ): Promise<string> {
    const request = req as unknown as AuthenticatedExpressRequest;
    const userId = request.session?.user?.id ?? request.user?.id;
    if (typeof userId === 'string' && userId.length > 0) {
      return Promise.resolve(`user:${userId}`);
    }
    const ip =
      typeof request.ip === 'string' && request.ip.length > 0
        ? request.ip
        : 'unknown';
    return Promise.resolve(`ip:${ip}`);
  }
}
