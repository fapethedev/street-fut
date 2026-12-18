import { Module } from '@nestjs/common';
import { PlayersController } from './players.controller.js';
import { PlayersRepository } from './players.repository.js';
import { PlayersService } from './players.service.js';
import { TeamsController } from './teams.controller.js';
import { TeamsRepository } from './teams.repository.js';
import { TeamsService } from './teams.service.js';
import { TournamentsController } from './tournaments.controller.js';
import { TournamentsRepository } from './tournaments.repository.js';
import { TournamentsService } from './tournaments.service.js';

@Module({
  controllers: [TournamentsController, TeamsController, PlayersController],
  providers: [
    TournamentsRepository,
    TournamentsService,
    TeamsRepository,
    TeamsService,
    PlayersRepository,
    PlayersService,
  ],
  exports: [
    TournamentsRepository,
    TournamentsService,
    TeamsRepository,
    TeamsService,
    PlayersRepository,
    PlayersService,
  ],
})
export class TournamentsModule {}
