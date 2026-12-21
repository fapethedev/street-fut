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
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createPlayerSchema,
  updatePlayerSchema,
  uuidParamSchema,
  type CreatePlayerInput,
  type UpdatePlayerInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { MyPlayerProfileDto, PlayerDto } from './dto/player.dto.js';
import { PlayersService } from './players.service.js';

@ApiTags('tournaments')
@Controller(API_PREFIX)
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Get('players/me')
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listMyPlayerProfiles',
    summary:
      'List all tournament player cards linked to the authenticated user',
  })
  @ApiOkResponse({ type: [MyPlayerProfileDto] })
  listMyProfiles(@Session() session: UserSession): Promise<MyPlayerProfileDto[]> {
    return this.playersService.listMyProfiles(session.user.id);
  }

  @Get('teams/:teamId/players')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listTeamPlayers',
    summary: 'List players registered in a team roster',
  })
  @ApiOkResponse({ type: [PlayerDto] })
  @ApiNotFoundResponse({ description: 'Team not found' })
  listByTeam(
    @Param('teamId', { schema: uuidParamSchema }) teamId: string,
  ): Promise<PlayerDto[]> {
    return this.playersService.listByTeam(teamId);
  }

  @Post('teams/:teamId/players')
  @OrgRoles(['organizer', 'captain'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createTeamPlayer',
    summary: 'Add a player to a team roster (organizer or assigned captain)',
  })
  @ApiCreatedResponse({ type: PlayerDto })
  @ApiBadRequestResponse({ description: 'Invalid player payload' })
  @ApiForbiddenResponse({ description: 'Not authorized to manage this team' })
  @ApiNotFoundResponse({ description: 'Team not found' })
  @ApiConflictResponse({ description: 'Jersey number already taken in team' })
  create(
    @Session() session: UserSession,
    @Param('teamId', { schema: uuidParamSchema }) teamId: string,
    @Body({ schema: createPlayerSchema }) body: CreatePlayerInput,
  ): Promise<PlayerDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.playersService.create(
      teamId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Patch('players/:id')
  @OrgRoles(['organizer', 'captain'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updatePlayer',
    summary: 'Update a player in a team roster (organizer or assigned captain)',
  })
  @ApiOkResponse({ type: PlayerDto })
  @ApiForbiddenResponse({ description: 'Not authorized to manage this team' })
  @ApiNotFoundResponse({ description: 'Player not found' })
  @ApiConflictResponse({ description: 'Jersey number already taken in team' })
  update(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updatePlayerSchema }) body: UpdatePlayerInput,
  ): Promise<PlayerDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.playersService.update(id, organizationId, session.user.id, body);
  }

  @Delete('players/:id')
  @OrgRoles(['organizer', 'captain'])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deletePlayer',
    summary: 'Remove a player from a team roster (organizer or assigned captain)',
  })
  @ApiNoContentResponse({ description: 'Player deleted' })
  @ApiForbiddenResponse({ description: 'Not authorized to manage this team' })
  @ApiNotFoundResponse({ description: 'Player not found' })
  remove(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<void> {
    const organizationId = requireActiveOrganizationId(session);
    return this.playersService.remove(id, organizationId, session.user.id);
  }
}
