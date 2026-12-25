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
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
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
  OptionalAuth,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { ApiKeysService } from '../auth/api-keys.service.js';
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
  constructor(
    private readonly tournamentsService: TournamentsService,
    private readonly apiKeysService: ApiKeysService,
  ) {}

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
  @OptionalAuth()
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('better-auth.session_token')
  @ApiHeader({
    name: 'x-api-key',
    required: false,
    description: 'Organizer-scoped Better Auth API key (read keys are rejected)',
  })
  @ApiOperation({
    operationId: 'generateTournamentSchedule',
    summary: 'Generate Round-Robin or Knockout match schedule atomically',
  })
  @ApiOkResponse({ type: GenerateScheduleResponseDto })
  @ApiBadRequestResponse({ description: 'At least 2 teams required' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  @ApiConflictResponse({ description: 'Schedule already exists or matches locked' })
  async generateSchedule(
    @Session() session: UserSession | undefined,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: generateScheduleSchema }) body: GenerateScheduleInput,
    @Req() req: Request,
  ): Promise<GenerateScheduleResponseDto> {
    const xApiKey =
      typeof req.headers['x-api-key'] === 'string'
        ? req.headers['x-api-key']
        : undefined;
    const authorization =
      typeof req.headers.authorization === 'string'
        ? req.headers.authorization
        : undefined;
    const access = await this.apiKeysService.resolveOrgAccess({
      session,
      xApiKey,
      authorization,
      allowedRoles: ['organizer'],
      requiredScope: 'organizer',
    });
    return this.tournamentsService.generateSchedule(
      id,
      access.organizationId,
      body,
    );
  }
}
