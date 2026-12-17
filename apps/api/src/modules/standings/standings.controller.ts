import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { uuidParamSchema } from '@street-fut/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { TournamentStandingsDto } from './dto/standings.dto.js';
import { StandingsService } from './standings.service.js';

@ApiTags('standings')
@AllowAnonymous()
@Controller(`${API_PREFIX}/tournaments`)
export class StandingsController {
  constructor(private readonly standingsService: StandingsService) {}

  @Get(':tournamentId/standings')
  @ApiOperation({
    operationId: 'getTournamentStandings',
    summary:
      'Compute tournament standings via PostgreSQL Window Functions including head-to-head tie-breakers',
  })
  @ApiOkResponse({ type: TournamentStandingsDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  getStandings(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TournamentStandingsDto> {
    return this.standingsService.getTournamentStandings(tournamentId);
  }
}
