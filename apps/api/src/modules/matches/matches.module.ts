import { Module } from '@nestjs/common';
import { MatchesController } from './matches.controller.js';
import { MatchesRepository } from './matches.repository.js';
import { MatchesService } from './matches.service.js';

@Module({
  controllers: [MatchesController],
  providers: [MatchesRepository, MatchesService],
  exports: [MatchesRepository, MatchesService],
})
export class MatchesModule {}
