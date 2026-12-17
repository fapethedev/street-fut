import { Global, Module } from '@nestjs/common';
import { JobsService } from './jobs.service.js';
import { EmailWorker } from './workers/email.worker.js';

@Global()
@Module({
  providers: [EmailWorker, JobsService],
  exports: [JobsService],
})
export class JobsModule {}
