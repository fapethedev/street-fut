import { Module } from '@nestjs/common';
import { TeamsController } from './teams.controller.js';
import { TeamsRepository } from './teams.repository.js';
import { TeamsService } from './teams.service.js';
import { TournamentsController } from './tournaments.controller.js';
import { TournamentsRepository } from './tournaments.repository.js';
import { TournamentsService } from './tournaments.service.js';

@Module({
  controllers: [TournamentsController, TeamsController],
  providers: [
    TournamentsRepository,
    TournamentsService,
    TeamsRepository,
    TeamsService,
  ],
  exports: [
    TournamentsRepository,
    TournamentsService,
    TeamsRepository,
    TeamsService,
  ],
})
export class TournamentsModule {}
