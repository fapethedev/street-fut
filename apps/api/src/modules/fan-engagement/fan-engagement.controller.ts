import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  castMvpVoteSchema,
  upsertPredictionSchema,
  uuidParamSchema,
  type CastMvpVoteInput,
  type UpsertPredictionInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import {
  MatchMvpResultsDto,
  MatchPredictionDto,
  MvpVoteResponseDto,
  TournamentPickemLeaderboardDto,
} from './dto/fan-engagement.dto.js';
import { FanEngagementService } from './fan-engagement.service.js';

@ApiTags('fan-engagement')
@Controller(API_PREFIX)
export class FanEngagementController {
  constructor(private readonly fanService: FanEngagementService) {}

  @Put('matches/:id/prediction')
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'upsertMatchPrediction',
    summary:
      'Submit or update a Pick’em score prediction before kick-off (locked once LIVE)',
  })
  @ApiOkResponse({ type: MatchPredictionDto })
  @ApiConflictResponse({ description: 'Match already started or finished' })
  @ApiNotFoundResponse({ description: 'Match not found' })
  async upsertPrediction(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) matchId: string,
    @Body({ schema: upsertPredictionSchema }) body: UpsertPredictionInput,
  ): Promise<MatchPredictionDto> {
    return this.fanService.upsertPrediction(matchId, session.user.id, body);
  }

  @Get('tournaments/:tournamentId/predictions/me')
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listMyTournamentPredictions',
    summary: 'List authenticated user Pick’em predictions for a tournament',
  })
  @ApiOkResponse({ type: MatchPredictionDto, isArray: true })
  async listMyPredictions(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<MatchPredictionDto[]> {
    return this.fanService.listMyPredictions(tournamentId, session.user.id);
  }

  @Get('tournaments/:tournamentId/pickem-leaderboard')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getPickemLeaderboard',
    summary:
      'Compute tournament Pick’em leaderboard using PostgreSQL Window Functions (RANK/DENSE_RANK)',
  })
  @ApiOkResponse({ type: TournamentPickemLeaderboardDto })
  async getPickemLeaderboard(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TournamentPickemLeaderboardDto> {
    return this.fanService.getPickemLeaderboard(tournamentId);
  }

  @Post('matches/:id/mvp-vote')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'castMatchMvpVote',
    summary:
      'Cast a single Man of the Match (MVP) vote during the final 10 minutes or 15 min post-match window',
  })
  @ApiCreatedResponse({ type: MvpVoteResponseDto })
  @ApiConflictResponse({ description: 'Voting window closed or duplicate vote' })
  @ApiBadRequestResponse({ description: 'Player not participating in match' })
  async castMvpVote(
    @Session() session: UserSession | undefined,
    @Ip() ip: string,
    @Param('id', { schema: uuidParamSchema }) matchId: string,
    @Body({ schema: castMvpVoteSchema }) body: CastMvpVoteInput,
  ): Promise<MvpVoteResponseDto> {
    return this.fanService.castMvpVote(
      matchId,
      session?.user?.id ?? null,
      ip ?? null,
      body,
    );
  }

  @Get('matches/:id/mvp-results')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchMvpResults',
    summary: 'Get live MVP voting window status and ranked player votes',
  })
  @ApiOkResponse({ type: MatchMvpResultsDto })
  async getMvpResults(
    @Param('id', { schema: uuidParamSchema }) matchId: string,
  ): Promise<MatchMvpResultsDto> {
    return this.fanService.getMvpResults(matchId);
  }
}
