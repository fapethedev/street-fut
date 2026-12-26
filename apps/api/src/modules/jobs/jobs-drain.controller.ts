import { timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { API_PREFIX } from '../../common/constants.js';
import type { AppEnv } from '../../config/env.schema.js';
import { JobsService, type DrainJobsResult } from './jobs.service.js';

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.byteLength !== b.byteLength) return false;
  return timingSafeEqual(a, b);
}

/**
 * Serverless job-drain endpoint invoked by Vercel Cron (or external schedulers)
 * when running `pg-boss` in `PGBOSS_MODE=serverless`.
 */
@ApiTags('internal')
@SkipThrottle()
@Controller(`${API_PREFIX}/internal/jobs`)
export class JobsDrainController {
  constructor(
    private readonly jobsService: JobsService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private assertAuthorized(req: Request): void {
    const cronSecret = this.config.get('CRON_SECRET', { infer: true })?.trim();
    if (!cronSecret) {
      throw new UnauthorizedException('CRON_SECRET is not configured');
    }

    const authHeader =
      typeof req.headers.authorization === 'string'
        ? req.headers.authorization
        : '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const provided = match?.[1]?.trim() ?? '';

    if (!provided || !secretsMatch(provided, cronSecret)) {
      throw new UnauthorizedException('Invalid cron authorization token');
    }
  }

  @Get('drain')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'drainJobsGet',
    summary: 'Drain pending pg-boss jobs (Vercel Cron GET handler)',
  })
  drainGet(@Req() req: Request): Promise<DrainJobsResult> {
    this.assertAuthorized(req);
    return this.jobsService.drainPendingJobs(10);
  }

  @Post('drain')
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'drainJobsPost',
    summary: 'Drain pending pg-boss jobs (POST trigger)',
  })
  drainPost(@Req() req: Request): Promise<DrainJobsResult> {
    this.assertAuthorized(req);
    return this.jobsService.drainPendingJobs(10);
  }
}
