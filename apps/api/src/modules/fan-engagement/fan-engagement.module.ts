import { Global, Module } from '@nestjs/common';
import { FanEngagementController } from './fan-engagement.controller.js';
import { FanEngagementRepository } from './fan-engagement.repository.js';
import { FanEngagementService } from './fan-engagement.service.js';

@Global()
@Module({
  controllers: [FanEngagementController],
  providers: [FanEngagementRepository, FanEngagementService],
  exports: [FanEngagementService, FanEngagementRepository],
})
export class FanEngagementModule {}
