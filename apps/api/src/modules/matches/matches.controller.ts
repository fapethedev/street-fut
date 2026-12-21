import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  assignRefereeSchema,
  correctMatchSchema,
  createMatchEventSchema,
  disputeMatchSchema,
  finishMatchSchema,
  listMatchesQuerySchema,
  uuidParamSchema,
  voidEventQuerySchema,
  type AssignRefereeInput,
  type CorrectMatchInput,
  type CreateMatchEventInput,
  type DisputeMatchInput,
  type FinishMatchInput,
  type ListMatchesQuery,
  type VoidEventQuery,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  AssignedMatchSummaryDto,
  AuditLogDto,
  FinishMatchResponseDto,
  MatchDetailDto,
  MatchDto,
  RecordEventResponseDto,
} from './dto/match.dto.js';
import { MatchesService } from './matches.service.js';

@ApiTags('matches')
@Controller(API_PREFIX)
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get('tournaments/:tournamentId/matches')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listTournamentMatches',
    summary: 'List matches in a tournament with optional status and round filters',
  })
  @ApiOkResponse({ type: [MatchDto] })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  listByTournament(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Query({ schema: listMatchesQuerySchema }) query: ListMatchesQuery,
  ): Promise<MatchDto[]> {
    return this.matchesService.listByTournament(tournamentId, query);
  }

  @Get('matches/assigned-to-me')
  @OrgRoles(['referee', 'organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listMyAssignedMatches',
    summary:
      'List matches assigned to the current referee (or all organization matches for organizers)',
  })
  @ApiOkResponse({ type: [AssignedMatchSummaryDto] })
  listAssignedToMe(
    @Session() session: UserSession,
  ): Promise<AssignedMatchSummaryDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.listAssignedToMe(organizationId, session.user.id);
  }

  @Get('matches/:id')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchDetail',
    summary: 'Retrieve match details along with its active event timeline',
  })
  @ApiOkResponse({ type: MatchDetailDto })
  @ApiNotFoundResponse({ description: 'Match not found' })
  getDetail(
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchDetailDto> {
    return this.matchesService.getDetail(id);
  }

  @Patch('matches/:id/assign-referee')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'assignMatchReferee',
    summary: 'Assign or unassign a referee to a match',
  })
  @ApiOkResponse({ type: MatchDto })
  @ApiNotFoundResponse({ description: 'Match not found' })
  @ApiConflictResponse({ description: 'Match is already finished' })
  assignReferee(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: assignRefereeSchema }) body: AssignRefereeInput,
  ): Promise<MatchDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.assignReferee(
      id,
      organizationId,
      body.refereeUserId,
    );
  }

  @Post('matches/:id/start')
  @OrgRoles(['organizer', 'referee'])
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'startMatch',
    summary: 'Transition a scheduled match to LIVE and record MATCH_START',
  })
  @ApiOkResponse({ type: MatchDto })
  @ApiBadRequestResponse({ description: 'Teams are not assigned yet' })
  @ApiForbiddenResponse({ description: 'Referee not assigned to this match' })
  @ApiConflictResponse({ description: 'Invalid status transition' })
  startMatch(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.startMatch(id, organizationId, session.user.id);
  }

  @Post('matches/:id/events')
  @OrgRoles(['organizer', 'referee'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'recordMatchEvent',
    summary:
      'Idempotently record a match event and recompute official scores atomically',
  })
  @ApiCreatedResponse({ type: RecordEventResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid event payload or teamId' })
  @ApiForbiddenResponse({ description: 'Referee not assigned to this match' })
  @ApiConflictResponse({ description: 'Match is not LIVE' })
  recordEvent(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: createMatchEventSchema }) body: CreateMatchEventInput,
  ): Promise<RecordEventResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.recordEvent(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Delete('matches/:id/events/:eventId')
  @OrgRoles(['organizer', 'referee'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'voidMatchEvent',
    summary:
      'Logically void a match event, recompute scores, and audit if post-closure',
  })
  @ApiOkResponse({ type: MatchDto })
  @ApiBadRequestResponse({
    description: 'Post-closure voiding requires a reason',
  })
  @ApiNotFoundResponse({ description: 'Active match event not found' })
  @ApiConflictResponse({ description: 'Invalid match status' })
  voidEvent(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Param('eventId', { schema: uuidParamSchema }) eventId: string,
    @Query({ schema: voidEventQuerySchema }) query: VoidEventQuery,
  ): Promise<MatchDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.voidEvent(
      id,
      eventId,
      organizationId,
      session.user.id,
      query.reason,
    );
  }

  @Post('matches/:id/finish')
  @OrgRoles(['organizer', 'referee'])
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'finishMatch',
    summary:
      'Close a live match, promote knockout winner, update ELO and trigger revalidation',
  })
  @ApiOkResponse({ type: FinishMatchResponseDto })
  @ApiBadRequestResponse({
    description: 'Knockout draw requires an explicit winnerTeamId',
  })
  @ApiConflictResponse({ description: 'Match is not LIVE' })
  finishMatch(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: finishMatchSchema }) body: FinishMatchInput,
  ): Promise<FinishMatchResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.finishMatch(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Post('matches/:id/dispute')
  @OrgRoles(['organizer', 'captain'])
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'disputeMatch',
    summary: 'Flag a finished match as DISPUTED with an audit log entry',
  })
  @ApiOkResponse({ type: MatchDto })
  @ApiForbiddenResponse({
    description: 'Only organizers or participating team captains may dispute',
  })
  @ApiConflictResponse({ description: 'Match is not FINISHED' })
  disputeMatch(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: disputeMatchSchema }) body: DisputeMatchInput,
  ): Promise<MatchDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.disputeMatch(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Post('matches/:id/correct')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'correctMatchPostClosure',
    summary:
      'Apply an audited post-closure correction on a FINISHED or DISPUTED match',
  })
  @ApiOkResponse({ type: MatchDto })
  @ApiBadRequestResponse({ description: 'Invalid correction payload' })
  @ApiConflictResponse({
    description: 'Correction allowed only on FINISHED or DISPUTED matches',
  })
  correctMatch(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: correctMatchSchema }) body: CorrectMatchInput,
  ): Promise<MatchDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.correctMatch(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Get('matches/:id/audit-logs')
  @OrgRoles(['organizer', 'referee'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listMatchAuditLogs',
    summary: 'List immutable post-closure audit logs for a match',
  })
  @ApiOkResponse({ type: [AuditLogDto] })
  @ApiNotFoundResponse({ description: 'Match not found' })
  listAuditLogs(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<AuditLogDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.matchesService.listAuditLogs(id, organizationId);
  }
}
