import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { JOB_QUEUES } from '@street-fut/shared';
import { z } from 'zod';
import { JobsService } from '../jobs/jobs.service.js';
import { DisciplineRepository } from './discipline.repository.js';

export const evaluateDisciplineJobPayloadSchema = z.object({
  matchId: z.uuid(),
});
export type EvaluateDisciplineJobPayload = z.infer<
  typeof evaluateDisciplineJobPayloadSchema
>;

@Injectable()
export class EvaluateDisciplineWorker implements OnModuleInit {
  private readonly logger = new Logger(EvaluateDisciplineWorker.name);

  constructor(
    private readonly jobsService: JobsService,
    private readonly repository: DisciplineRepository,
  ) {}

  onModuleInit(): void {
    this.jobsService.registerWorker<EvaluateDisciplineJobPayload>(
      JOB_QUEUES.EVALUATE_DISCIPLINE,
      (payload) => this.process(payload),
    );
  }

  async process(rawPayload: unknown): Promise<void> {
    const payload = evaluateDisciplineJobPayloadSchema.parse(rawPayload);
    const result = await this.repository.evaluateMatchTransactionally(
      payload.matchId,
    );
    this.logger.log('Disciplinary evaluation completed for match', {
      matchId: payload.matchId,
      ...result,
    });
  }
}
