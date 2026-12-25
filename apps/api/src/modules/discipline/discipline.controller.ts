import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createSuspensionOverrideSchema,
  liftSuspensionSchema,
  uuidParamSchema,
  type CreateSuspensionOverrideInput,
  type LiftSuspensionInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { DisciplineService } from './discipline.service.js';
import {
  EvaluateDisciplineResponseDto,
  MatchAbsencesResponseDto,
  SuspensionDto,
} from './dto/discipline.dto.js';

@ApiTags('discipline')
@Controller(API_PREFIX)
export class DisciplineController {
  constructor(private readonly disciplineService: DisciplineService) {}

  @Get('tournaments/:tournamentId/suspensions')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listTournamentSuspensions',
    summary: 'List active and historical player suspensions for a tournament',
  })
  @ApiOkResponse({ type: [SuspensionDto] })
  listSuspensions(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<SuspensionDto[]> {
    return this.disciplineService.listSuspensions(tournamentId);
  }

  @Get('matches/:id/absences')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchAbsences',
    summary:
      'List injured, unavailable and suspended players for both teams of a match',
  })
  @ApiOkResponse({ type: MatchAbsencesResponseDto })
  @ApiNotFoundResponse({ description: 'Match not found' })
  getMatchAbsences(
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchAbsencesResponseDto> {
    return this.disciplineService.getMatchAbsences(id);
  }

  @Post('matches/:id/evaluate-discipline')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'evaluateMatchDiscipline',
    summary:
      'Idempotently trigger disciplinary evaluation for a finished match',
  })
  @ApiOkResponse({ type: EvaluateDisciplineResponseDto })
  evaluateMatch(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<EvaluateDisciplineResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.disciplineService.evaluateMatch(id, organizationId);
  }

  @Post('tournaments/:tournamentId/suspensions')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createManualSuspension',
    summary: 'Manually record a player suspension (audited in audit_logs)',
  })
  @ApiCreatedResponse({ description: 'Suspension created' })
  createManual(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: createSuspensionOverrideSchema })
    body: CreateSuspensionOverrideInput,
  ): Promise<{ id: string }> {
    const organizationId = requireActiveOrganizationId(session);
    return this.disciplineService.createManualSuspension(
      tournamentId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Patch('suspensions/:id/lift')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'liftSuspension',
    summary: 'Manually lift an active suspension (audited in audit_logs)',
  })
  @ApiOkResponse({ description: 'Suspension lifted' })
  liftSuspension(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: liftSuspensionSchema }) body: LiftSuspensionInput,
  ): Promise<{ lifted: boolean }> {
    const organizationId = requireActiveOrganizationId(session);
    return this.disciplineService.liftSuspension(
      id,
      organizationId,
      session.user.id,
      body.reason,
    );
  }
}
