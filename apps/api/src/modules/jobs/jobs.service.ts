import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JOB_QUEUES, type JobQueueName } from '@street-fut/shared';
import { waitUntil } from '@vercel/functions';
import { PgBoss } from 'pg-boss';
import type { AppEnv } from '../../config/env.schema.js';
import {
  getDirectDatabaseUrl,
  resolvePgSslOptions,
} from '../../database/pg-connection.util.js';
import { EmailWorker, type EmailJobPayload } from './workers/email.worker.js';

export type JobWorkerHandler<T = unknown> = (payload: T) => Promise<void>;

export interface DrainJobsResult {
  mode: 'worker' | 'serverless' | 'disabled';
  processed: number;
  failed: number;
  queues: Record<string, { processed: number; failed: number }>;
}

const ALL_QUEUES: readonly JobQueueName[] = [
  JOB_QUEUES.SEND_EMAIL,
  JOB_QUEUES.GENERATE_PDF,
  JOB_QUEUES.RECOMPUTE_ELO,
  JOB_QUEUES.REVALIDATE_CACHE,
  JOB_QUEUES.EVALUATE_DISCIPLINE,
  JOB_QUEUES.DISPATCH_NOTIFICATION,
  JOB_QUEUES.GENERATE_MATCH_RECAP,
  JOB_QUEUES.BUILD_ARCHIVE,
];

@Injectable()
export class JobsService
  implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(JobsService.name);
  private readonly workers = new Map<JobQueueName, JobWorkerHandler>();
  private readonly boundQueues = new Set<JobQueueName>();
  private boss: PgBoss | null = null;
  private status: 'up' | 'disabled' | 'down' = 'disabled';
  private activeMode: 'worker' | 'serverless' | 'disabled' = 'disabled';

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly emailWorker: EmailWorker,
  ) {}

  registerWorker<T>(queue: JobQueueName, handler: JobWorkerHandler<T>): void {
    const wrapped: JobWorkerHandler = (payload) => handler(payload as T);
    this.workers.set(queue, wrapped);

    if (
      this.boss &&
      this.activeMode === 'worker' &&
      !this.boundQueues.has(queue)
    ) {
      void this.bindWorker(queue, wrapped);
    }
  }

  private resolveMode(): 'worker' | 'serverless' {
    const configured = this.config.get('PGBOSS_MODE', { infer: true });
    if (configured === 'worker' || configured === 'serverless') {
      return configured;
    }
    return process.env.VERCEL === '1' ? 'serverless' : 'worker';
  }

  async onModuleInit(): Promise<void> {
    this.registerWorker<EmailJobPayload>(JOB_QUEUES.SEND_EMAIL, (payload) =>
      this.emailWorker.process(payload),
    );

    const enabled = this.config.get('PGBOSS_ENABLED', { infer: true });
    if (!enabled) {
      this.status = 'disabled';
      this.activeMode = 'disabled';
      this.logger.warn('pg-boss disabled via PGBOSS_ENABLED=false');
      return;
    }

    const mode = this.resolveMode();
    this.activeMode = mode;
    const isTest = this.config.get('NODE_ENV', { infer: true }) === 'test';
    const directUrl = getDirectDatabaseUrl({
      DATABASE_URL: this.config.get('DATABASE_URL', { infer: true }),
      DATABASE_DIRECT_URL: this.config.get('DATABASE_DIRECT_URL', {
        infer: true,
      }),
    });
    const ssl = resolvePgSslOptions(directUrl, {
      sslMode: this.config.get('PG_SSL', { infer: true }),
      rejectUnauthorized: this.config.get('PG_SSL_REJECT_UNAUTHORIZED', {
        infer: true,
      }),
    });

    const boss = new PgBoss({
      connectionString: directUrl,
      schema: 'pgboss',
      ...(ssl ? { ssl } : {}),
      // Disable background maintenance timers on serverless runtimes (Vercel Cron drains explicitly)
      supervise: mode === 'worker',
    });

    boss.on('error', (error) => {
      this.status = 'down';
      this.logger.error('pg-boss runtime error', error);
    });

    await boss.start();
    this.boss = boss;

    for (const queue of ALL_QUEUES) {
      await boss.createQueue(queue, {
        retryLimit: 3,
        retryDelay: isTest ? 1 : 10,
        retryBackoff: true,
      });
    }

    this.status = 'up';
    this.logger.log(`pg-boss started on dedicated schema "pgboss" (${mode})`, {
      queues: ALL_QUEUES,
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.boss || this.activeMode !== 'worker') {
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

  getMode(): 'worker' | 'serverless' | 'disabled' {
    return this.activeMode;
  }

  async enqueueEmail(
    payload: EmailJobPayload,
    singletonKey?: string,
  ): Promise<string | null> {
    return this.send(JOB_QUEUES.SEND_EMAIL, payload, { singletonKey });
  }

  async send<T extends object>(
    queue: JobQueueName,
    payload: T,
    options?: { singletonKey?: string },
  ): Promise<string | null> {
    if (!this.boss) {
      this.logger.warn(
        'pg-boss is not running; job skipped in offline/disabled mode',
        { queue },
      );
      return null;
    }

    const jobId = await this.boss.send(queue, payload, {
      singletonKey: options?.singletonKey,
      retryLimit: 3,
      retryDelay: 10,
      retryBackoff: true,
    });

    // In serverless mode (Vercel Fluid Compute), flush queued jobs right after the HTTP response
    if (this.activeMode === 'serverless' && jobId) {
      try {
        waitUntil(
          this.drainPendingJobs(5).catch((err) => {
            this.logger.warn('Serverless waitUntil drain failed', {
              queue,
              error: err instanceof Error ? err.message : 'unknown',
            });
          }),
        );
      } catch {
        // Outside Vercel runtime context; Cron endpoint will drain pending jobs
      }
    }

    return jobId;
  }

  async drainPendingJobs(batchSize = 10): Promise<DrainJobsResult> {
    if (!this.boss) {
      return {
        mode: this.activeMode,
        processed: 0,
        failed: 0,
        queues: {},
      };
    }

    let totalProcessed = 0;
    let totalFailed = 0;
    const perQueue: Record<string, { processed: number; failed: number }> = {};

    for (const [queue, handler] of this.workers.entries()) {
      const jobs = await this.boss.fetch<unknown>(queue, { batchSize });
      if (jobs.length === 0) continue;

      let queueProcessed = 0;
      let queueFailed = 0;

      for (const job of jobs) {
        try {
          await handler(job.data);
          await this.boss.complete(queue, job.id);
          queueProcessed += 1;
          totalProcessed += 1;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Worker execution failed';
          await this.boss.fail(queue, job.id, { message });
          queueFailed += 1;
          totalFailed += 1;
          this.logger.warn('Serverless pg-boss job failed', {
            queue,
            jobId: job.id,
            error: message,
          });
        }
      }

      perQueue[queue] = {
        processed: queueProcessed,
        failed: queueFailed,
      };
    }

    return {
      mode: this.activeMode,
      processed: totalProcessed,
      failed: totalFailed,
      queues: perQueue,
    };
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
