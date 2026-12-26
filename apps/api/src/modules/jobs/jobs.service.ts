import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JOB_QUEUES, type JobQueueName } from '@street-fut/shared';
import { PgBoss } from 'pg-boss';
import type { AppEnv } from '../../config/env.schema.js';
import { EmailWorker, type EmailJobPayload } from './workers/email.worker.js';

export type JobWorkerHandler<T = unknown> = (payload: T) => Promise<void>;

@Injectable()
export class JobsService
  implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(JobsService.name);
  private readonly workers = new Map<JobQueueName, JobWorkerHandler>();
  private readonly boundQueues = new Set<JobQueueName>();
  private boss: PgBoss | null = null;
  private status: 'up' | 'disabled' | 'down' = 'disabled';

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly emailWorker: EmailWorker,
  ) {}

  registerWorker<T>(queue: JobQueueName, handler: JobWorkerHandler<T>): void {
    const wrapped: JobWorkerHandler = (payload) => handler(payload as T);
    this.workers.set(queue, wrapped);

    if (this.boss && !this.boundQueues.has(queue)) {
      void this.bindWorker(queue, wrapped);
    }
  }

  async onModuleInit(): Promise<void> {
    this.registerWorker<EmailJobPayload>(JOB_QUEUES.SEND_EMAIL, (payload) =>
      this.emailWorker.process(payload),
    );

    const enabled = this.config.get('PGBOSS_ENABLED', { infer: true });
    if (!enabled) {
      this.status = 'disabled';
      this.logger.warn('pg-boss disabled via PGBOSS_ENABLED=false');
      return;
    }

    const isTest = this.config.get('NODE_ENV', { infer: true }) === 'test';
    const boss = new PgBoss({
      connectionString: this.config.get('DATABASE_URL', { infer: true }),
      schema: 'pgboss',
    });

    boss.on('error', (error) => {
      this.status = 'down';
      this.logger.error('pg-boss runtime error', error);
    });

    await boss.start();
    this.boss = boss;

    const queues: JobQueueName[] = [
      JOB_QUEUES.SEND_EMAIL,
      JOB_QUEUES.GENERATE_PDF,
      JOB_QUEUES.RECOMPUTE_ELO,
      JOB_QUEUES.REVALIDATE_CACHE,
      JOB_QUEUES.EVALUATE_DISCIPLINE,
      JOB_QUEUES.DISPATCH_NOTIFICATION,
      JOB_QUEUES.GENERATE_MATCH_RECAP,
      JOB_QUEUES.BUILD_ARCHIVE,
    ];

    for (const queue of queues) {
      await boss.createQueue(queue, {
        retryLimit: 3,
        retryDelay: isTest ? 1 : 10,
        retryBackoff: true,
      });
    }

    this.status = 'up';
    this.logger.log('pg-boss started on dedicated schema "pgboss"', { queues });
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.boss) {
      return;
    }

    for (const [queue, handler] of this.workers.entries()) {
      if (!this.boundQueues.has(queue)) {
        await this.bindWorker(queue, handler);
      }
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.boss) {
      this.logger.log('Stopping pg-boss gracefully');
      await this.boss.stop();
      this.boss = null;
      this.boundQueues.clear();
    }
  }

  getStatus(): 'up' | 'disabled' | 'down' {
    return this.status;
  }

  async enqueueEmail(
    payload: EmailJobPayload,
    singletonKey?: string,
  ): Promise<string | null> {
    if (!this.boss) {
      this.logger.warn(
        'pg-boss is not running; email job skipped in offline/test mode',
        { template: payload.template, locale: payload.locale },
      );
      return null;
    }

    return this.boss.send(JOB_QUEUES.SEND_EMAIL, payload, {
      singletonKey,
      retryLimit: 3,
      retryDelay: 10,
      retryBackoff: true,
    });
  }

  async send<T extends object>(
    queue: JobQueueName,
    payload: T,
    options?: { singletonKey?: string },
  ): Promise<string | null> {
    if (!this.boss) {
      return null;
    }

    return this.boss.send(queue, payload, {
      singletonKey: options?.singletonKey,
      retryLimit: 3,
      retryDelay: 10,
      retryBackoff: true,
    });
  }

  private async bindWorker(
    queue: JobQueueName,
    handler: JobWorkerHandler,
  ): Promise<void> {
    if (!this.boss) {
      return;
    }

    const isTest = this.config.get('NODE_ENV', { infer: true }) === 'test';
    this.boundQueues.add(queue);

    await this.boss.work(
      queue,
      { pollingIntervalSeconds: isTest ? 0.5 : 2 },
      async (jobs) => {
        for (const job of jobs) {
          await handler(job.data);
        }
      },
    );

    this.logger.log(`pg-boss worker attached to queue "${queue}"`);
  }
}
