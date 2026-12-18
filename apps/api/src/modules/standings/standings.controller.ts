import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { uuidParamSchema } from '@street-fut/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { API_PREFIX } from '../../common/constants.js';
import {
  TournamentBracketDto,
  TournamentEloRankingsDto,
  TournamentStandingsDto,
  TournamentTopScorersDto,
} from './dto/standings.dto.js';
import { StandingsService } from './standings.service.js';

const topScorersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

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

  @Get(':tournamentId/top-scorers')
  @ApiOperation({
    operationId: 'getTournamentTopScorers',
    summary:
      'Rank top goal scorers and assist leaders via PostgreSQL DENSE_RANK()',
  })
  @ApiOkResponse({ type: TournamentTopScorersDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  getTopScorers(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Query({ schema: topScorersQuerySchema })
    query: z.infer<typeof topScorersQuerySchema>,
  ): Promise<TournamentTopScorersDto> {
    return this.standingsService.getTopScorers(tournamentId, query.limit);
  }

  @Get(':tournamentId/elo')
  @ApiOperation({
    operationId: 'getTournamentEloRankings',
    summary:
      'Compute tournament ELO rankings and cumulative deltas via PostgreSQL Window Functions',
  })
  @ApiOkResponse({ type: TournamentEloRankingsDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  getEloRankings(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TournamentEloRankingsDto> {
    return this.standingsService.getEloRankings(tournamentId);
  }

  @Get(':tournamentId/bracket')
  @ApiOperation({
    operationId: 'getTournamentBracket',
    summary: 'Retrieve knockout bracket rounds, team seeds and match wiring',
  })
  @ApiOkResponse({ type: TournamentBracketDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  getBracket(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TournamentBracketDto> {
    return this.standingsService.getBracket(tournamentId);
  }
}
