import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { JOB_QUEUES } from '@street-fut/shared';
import { z } from 'zod';
import { JobsService } from '../../jobs/jobs.service.js';
import { AiRepository } from '../ai.repository.js';
import { AiService } from '../ai.service.js';

export const generateMatchRecapJobSchema = z.object({
  matchId: z.uuid(),
});

@Injectable()
export class GenerateMatchRecapWorker implements OnModuleInit {
  private readonly logger = new Logger(GenerateMatchRecapWorker.name);

  constructor(
    private readonly aiService: AiService,
    private readonly repository: AiRepository,
    private readonly jobsService: JobsService,
  ) {}

  onModuleInit(): void {
    this.jobsService.registerWorker(JOB_QUEUES.GENERATE_MATCH_RECAP, (payload) =>
      this.process(payload),
    );
  }

  async process(rawPayload: unknown): Promise<void> {
    const { matchId } = generateMatchRecapJobSchema.parse(rawPayload);
    const loaded = await this.repository.loadRecapSource(matchId);
    if (!loaded) {
      this.logger.warn('Match missing for AI recap generation', { matchId });
      return;
    }

    const recaps = await this.aiService.generateAndStoreBilingualRecap(matchId);
    await this.jobsService.send(
      JOB_QUEUES.REVALIDATE_CACHE,
      {
        tournamentSlug: loaded.tournamentSlug,
        tournamentId: loaded.tournamentId,
        matchId,
      },
      { singletonKey: `revalidate:tournament:${loaded.tournamentSlug}` },
    );

    this.logger.log('Bilingual AI match recaps generated and indexed', {
      matchId,
      locales: recaps.map((r) => r.locale),
    });
  }
}
