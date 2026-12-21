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
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createTeamSchema,
  updateTeamSchema,
  uuidParamSchema,
  type CreateTeamInput,
  type UpdateTeamInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { MyTeamSummaryDto, TeamDto } from './dto/team.dto.js';
import { TeamsService } from './teams.service.js';

@ApiTags('tournaments')
@Controller(API_PREFIX)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get('teams/my-teams')
  @OrgRoles(['captain', 'organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listMyTeams',
    summary:
      'List teams captained by the current user (or all organization teams for organizers)',
  })
  @ApiOkResponse({ type: [MyTeamSummaryDto] })
  listMyTeams(@Session() session: UserSession): Promise<MyTeamSummaryDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.teamsService.listMyTeams(organizationId, session.user.id);
  }

  @Get('tournaments/:tournamentId/teams')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listTournamentTeams',
    summary: 'List teams registered in a tournament',
  })
  @ApiOkResponse({ type: [TeamDto] })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  listByTournament(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TeamDto[]> {
    return this.teamsService.listByTournament(tournamentId);
  }

  @Post('tournaments/:tournamentId/teams')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createTournamentTeam',
    summary: 'Register a team in a tournament owned by the active organization',
  })
  @ApiCreatedResponse({ type: TeamDto })
  @ApiBadRequestResponse({ description: 'Invalid team payload' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  @ApiConflictResponse({ description: 'Team name already exists in tournament' })
  create(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: createTeamSchema }) body: CreateTeamInput,
  ): Promise<TeamDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.teamsService.create(tournamentId, organizationId, body);
  }

  @Patch('teams/:id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateTeam',
    summary: 'Update team details within the active organization',
  })
  @ApiOkResponse({ type: TeamDto })
  @ApiNotFoundResponse({ description: 'Team not found' })
  @ApiConflictResponse({ description: 'Team name already exists in tournament' })
  update(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updateTeamSchema }) body: UpdateTeamInput,
  ): Promise<TeamDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.teamsService.update(id, organizationId, body);
  }

  @Delete('teams/:id')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deleteTeam',
    summary: 'Remove a team from a tournament within the active organization',
  })
  @ApiNoContentResponse({ description: 'Team deleted' })
  @ApiNotFoundResponse({ description: 'Team not found' })
  remove(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<void> {
    const organizationId = requireActiveOrganizationId(session);
    return this.teamsService.remove(id, organizationId);
  }
}
