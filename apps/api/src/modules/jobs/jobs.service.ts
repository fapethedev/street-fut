import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JOB_QUEUES, type JobQueueName } from '@street-fut/shared';
import { PgBoss } from 'pg-boss';
import type { AppEnv } from '../../config/env.schema.js';
import { EmailWorker, type EmailJobPayload } from './workers/email.worker.js';

@Injectable()
export class JobsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(JobsService.name);
  private boss: PgBoss | null = null;
  private status: 'up' | 'disabled' | 'down' = 'disabled';

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly emailWorker: EmailWorker,
  ) {}

  async onModuleInit(): Promise<void> {
    const enabled = this.config.get('PGBOSS_ENABLED', { infer: true });
    if (!enabled) {
      this.status = 'disabled';
      this.logger.warn('pg-boss disabled via PGBOSS_ENABLED=false');
      return;
    }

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
    ];

    for (const queue of queues) {
      await boss.createQueue(queue, {
        retryLimit: 3,
        retryDelay: 10,
        retryBackoff: true,
      });
    }

    await boss.work<EmailJobPayload>(JOB_QUEUES.SEND_EMAIL, async (jobs) => {
      for (const job of jobs) {
        await this.emailWorker.process(job.data);
      }
    });

    this.status = 'up';
    this.logger.log('pg-boss started on dedicated schema "pgboss"', { queues });
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.boss) {
      this.logger.log('Stopping pg-boss gracefully');
      await this.boss.stop();
      this.boss = null;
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
}
