import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JOB_QUEUES } from '@street-fut/shared';
import { z } from 'zod';
import type { AppEnv } from '../../../config/env.schema.js';
import { JobsService } from '../jobs.service.js';

export const revalidateCacheJobPayloadSchema = z.object({
  tournamentSlug: z.string().min(1),
  tournamentId: z.uuid(),
  matchId: z.uuid().optional(),
});

export type RevalidateCacheJobPayload = z.infer<
  typeof revalidateCacheJobPayloadSchema
>;

export function buildRevalidationTags(
  payload: RevalidateCacheJobPayload,
): string[] {
  const tags = [
    'tournaments',
    `tournament:${payload.tournamentSlug}`,
    `tournament-id:${payload.tournamentId}`,
  ];
  if (payload.matchId) {
    tags.push(`match:${payload.matchId}`);
  }
  return tags;
}

@Injectable()
export class RevalidateWorker implements OnModuleInit {
  private readonly logger = new Logger(RevalidateWorker.name);

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly jobsService: JobsService,
  ) {}

  onModuleInit(): void {
    this.jobsService.registerWorker<RevalidateCacheJobPayload>(
      JOB_QUEUES.REVALIDATE_CACHE,
      (payload) => this.process(payload),
    );
  }

  async process(rawPayload: unknown): Promise<void> {
    const payload = revalidateCacheJobPayloadSchema.parse(rawPayload);
    const tags = buildRevalidationTags(payload);
    const webAppUrl = this.config
      .get('WEB_APP_URL', { infer: true })
      .replace(/\/$/, '');
    const secret = this.config.get('REVALIDATE_SECRET', { infer: true });

    const response = await fetch(`${webAppUrl}/internal/revalidate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': secret,
      },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Next.js cache revalidation failed (${response.status}): ${errorBody.slice(0, 200)}`,
      );
    }

    this.logger.log('Next.js cache tags revalidated', {
      tags,
      tournamentSlug: payload.tournamentSlug,
    });
  }
}
