import { Module } from '@nestjs/common';
import { SponsorsController } from './sponsors.controller.js';
import { SponsorsRepository } from './sponsors.repository.js';
import { SponsorsService } from './sponsors.service.js';

@Module({
  controllers: [SponsorsController],
  providers: [SponsorsRepository, SponsorsService],
  exports: [SponsorsService, SponsorsRepository],
})
export class SponsorsModule {}
