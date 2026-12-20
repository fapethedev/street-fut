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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  SPORT_PRESETS,
  createTournamentSchema,
  generateScheduleSchema,
  listTournamentsQuerySchema,
  tournamentSlugSchema,
  updateTournamentSchema,
  uuidParamSchema,
  type CreateTournamentInput,
  type GenerateScheduleInput,
  type ListTournamentsQuery,
  type UpdateTournamentInput,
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
  GenerateScheduleResponseDto,
  PaginatedTournamentsDto,
  SportPresetDto,
  TournamentDetailDto,
  TournamentDto,
} from './dto/tournament.dto.js';
import { TournamentsService } from './tournaments.service.js';

@ApiTags('tournaments')
@Controller(`${API_PREFIX}/tournaments`)
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @Get()
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listTournaments',
    summary: 'List public tournaments with filtering and pagination',
  })
  @ApiOkResponse({ type: PaginatedTournamentsDto })
  list(
    @Query({ schema: listTournamentsQuerySchema }) query: ListTournamentsQuery,
  ): Promise<PaginatedTournamentsDto> {
    return this.tournamentsService.list(query);
  }

  @Get('sports/presets')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listSportPresets',
    summary:
      'List all configurable multi-sport disciplines and their 15 JSONB rule presets',
  })
  @ApiOkResponse({ type: [SportPresetDto] })
  listSportPresets(): SportPresetDto[] {
    return SPORT_PRESETS.map((preset) => ({
      ...preset,
      rules: {
        ...preset.rules,
        allowedEvents: [...preset.rules.allowedEvents],
        disciplinary: { ...preset.rules.disciplinary },
      },
    }));
  }

  @Get(':slug')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getTournamentBySlug',
    summary: 'Retrieve public tournament details by slug',
  })
  @ApiOkResponse({ type: TournamentDetailDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  getBySlug(
    @Param('slug', { schema: tournamentSlugSchema }) slug: string,
  ): Promise<TournamentDetailDto> {
    return this.tournamentsService.getBySlug(slug);
  }

  @Post()
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createTournament',
    summary: 'Create a tournament within the active organization',
  })
  @ApiCreatedResponse({ type: TournamentDto })
  @ApiBadRequestResponse({ description: 'Invalid tournament payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  @ApiConflictResponse({ description: 'Tournament slug already exists' })
  create(
    @Session() session: UserSession,
    @Body({ schema: createTournamentSchema }) body: CreateTournamentInput,
  ): Promise<TournamentDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.tournamentsService.create(organizationId, body);
  }

  @Patch(':id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateTournament',
    summary: 'Update a tournament owned by the active organization',
  })
  @ApiOkResponse({ type: TournamentDto })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  @ApiConflictResponse({ description: 'Tournament slug already exists' })
  update(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updateTournamentSchema }) body: UpdateTournamentInput,
  ): Promise<TournamentDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.tournamentsService.update(id, organizationId, body);
  }

  @Delete(':id')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deleteTournament',
    summary: 'Delete a tournament owned by the active organization',
  })
  @ApiNoContentResponse({ description: 'Tournament deleted' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  remove(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<void> {
    const organizationId = requireActiveOrganizationId(session);
    return this.tournamentsService.remove(id, organizationId);
  }

  @Post(':id/generate-schedule')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'generateTournamentSchedule',
    summary: 'Generate Round-Robin or Knockout match schedule atomically',
  })
  @ApiOkResponse({ type: GenerateScheduleResponseDto })
  @ApiBadRequestResponse({ description: 'At least 2 teams required' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  @ApiConflictResponse({ description: 'Schedule already exists or matches locked' })
  generateSchedule(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: generateScheduleSchema }) body: GenerateScheduleInput,
  ): Promise<GenerateScheduleResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.tournamentsService.generateSchedule(id, organizationId, body);
  }
}
