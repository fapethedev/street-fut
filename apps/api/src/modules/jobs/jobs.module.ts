import { Global, Module } from '@nestjs/common';
import { JobsService } from './jobs.service.js';
import { EmailWorker } from './workers/email.worker.js';
import { RevalidateWorker } from './workers/revalidate.worker.js';

@Global()
@Module({
  providers: [EmailWorker, JobsService, RevalidateWorker],
  exports: [JobsService],
})
export class JobsModule {}
