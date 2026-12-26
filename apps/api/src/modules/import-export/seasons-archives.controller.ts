import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  cloneRostersSchema,
  createSeasonSchema,
  requestArchiveSchema,
  updateSeasonSchema,
  uuidParamSchema,
  type CloneRostersInput,
  type CreateSeasonInput,
  type RequestArchiveInput,
  type UpdateSeasonInput,
} from '@street-fut/shared';
import {
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  CloneRostersResponseDto,
  SeasonArchiveDto,
  SeasonDto,
} from './dto/import-export.dto.js';
import { SeasonsService } from './seasons.service.js';

@ApiTags('seasons-archives')
@ApiCookieAuth('better-auth.session_token')
@Controller(API_PREFIX)
export class SeasonsArchivesController {
  constructor(private readonly seasonsService: SeasonsService) {}

  @Get('seasons')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'listSeasons',
    summary: 'List seasons for the active organization with tournament counts',
  })
  @ApiOkResponse({ type: SeasonDto, isArray: true })
  listSeasons(@Session() session: UserSession): Promise<SeasonDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.listSeasons(organizationId);
  }

  @Post('seasons')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'createSeason',
    summary: 'Create an active season inside the active organization',
  })
  @ApiCreatedResponse({ type: SeasonDto })
  createSeason(
    @Session() session: UserSession,
    @Body({ schema: createSeasonSchema }) body: CreateSeasonInput,
  ): Promise<SeasonDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.createSeason(organizationId, body);
  }

  @Patch('seasons/:id')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'updateSeason',
    summary: 'Update or archive a season (optionally archiving linked tournaments)',
  })
  @ApiOkResponse({ type: SeasonDto })
  @ApiNotFoundResponse({ description: 'Season not found' })
  updateSeason(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) seasonId: string,
    @Body({ schema: updateSeasonSchema }) body: UpdateSeasonInput,
  ): Promise<SeasonDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.updateSeason(
      seasonId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Post('tournaments/:id/clone-rosters')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'cloneTournamentRosters',
    summary:
      'Clone teams and players from another tournament in the same organization (resets availability to AVAILABLE, optional ELO carry-over)',
  })
  @ApiOkResponse({ type: CloneRostersResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid source/target tournaments' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  cloneRosters(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) targetTournamentId: string,
    @Body({ schema: cloneRostersSchema }) body: CloneRostersInput,
  ): Promise<CloneRostersResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.cloneRosters(
      targetTournamentId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Get('archives')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'listSeasonArchives',
    summary: 'List generated and pending ZIP archives (metadata only)',
  })
  @ApiOkResponse({ type: SeasonArchiveDto, isArray: true })
  listArchives(@Session() session: UserSession): Promise<SeasonArchiveDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.listArchives(organizationId);
  }

  @Post('archives')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'requestSeasonArchive',
    summary:
      'Queue a pg-boss job building a complete ZIP archive (manifest, JSON snapshot, CSV, XLSX and official PDFs)',
  })
  @ApiCreatedResponse({ type: SeasonArchiveDto })
  requestArchive(
    @Session() session: UserSession,
    @Body({ schema: requestArchiveSchema }) body: RequestArchiveInput,
  ): Promise<SeasonArchiveDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.seasonsService.requestArchive(
      organizationId,
      session.user.id,
      body,
    );
  }

  @Get('archives/:id/download')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'downloadSeasonArchive',
    summary: 'Download a READY season or tournament ZIP archive bundle',
  })
  @ApiProduces('application/zip')
  @ApiOkResponse({
    description: 'ZIP archive stream',
    schema: { type: 'string', format: 'binary' },
  })
  async downloadArchive(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) archiveId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const organizationId = requireActiveOrganizationId(session);
    const file = await this.seasonsService.getArchiveForDownload(
      archiveId,
      organizationId,
    );
    if (file.sha256) {
      res.setHeader('X-Archive-SHA256', file.sha256);
    }
    return new StreamableFile(file.content, {
      type: file.mimeType,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
