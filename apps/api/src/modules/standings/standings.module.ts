import { Module } from '@nestjs/common';
import { StandingsController } from './standings.controller.js';
import { StandingsRepository } from './standings.repository.js';
import { StandingsService } from './standings.service.js';

@Module({
  controllers: [StandingsController],
  providers: [StandingsRepository, StandingsService],
  exports: [StandingsRepository, StandingsService],
})
export class StandingsModule {}
