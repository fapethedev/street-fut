import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createSponsorSchema,
  listSponsorsQuerySchema,
  updateSponsorSchema,
  uuidParamSchema,
  type CreateSponsorInput,
  type ListSponsorsQuery,
  type UpdateSponsorInput,
} from '@street-fut/shared';
import {
  OptionalAuth,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import { API_PREFIX } from '../../common/constants.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { member } from '../../database/schema/index.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { SponsorDto } from './dto/sponsor.dto.js';
import { SponsorsRepository } from './sponsors.repository.js';
import { SponsorsService } from './sponsors.service.js';

@ApiTags('sponsors')
@Controller(API_PREFIX)
export class SponsorsController {
  constructor(
    private readonly sponsorsService: SponsorsService,
    private readonly repository: SponsorsRepository,
    @Inject(DRIZZLE_DB) private readonly db: Database,
  ) {}

  private async canSeeInactive(
    session: UserSession | undefined,
    organizationId: string,
  ): Promise<boolean> {
    if (!session?.user?.id) return false;
    const [row] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, session.user.id),
        ),
      )
      .limit(1);
    return (row?.role ?? '')
      .split(',')
      .map((r) => r.trim())
      .includes('organizer');
  }

  @Get('tournaments/:tournamentId/sponsors')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'listTournamentSponsors',
    summary:
      'List active sponsors (tournament-scoped and organization-wide) ordered by tier',
  })
  @ApiOkResponse({ type: SponsorDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  async listByTournament(
    @Session() session: UserSession | undefined,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Query({ schema: listSponsorsQuerySchema }) query: ListSponsorsQuery,
  ): Promise<SponsorDto[]> {
    let includeInactive = false;
    if (query.includeInactive) {
      const tour = await this.repository.findTournamentById(tournamentId);
      if (tour) {
        includeInactive = await this.canSeeInactive(
          session,
          tour.organizationId,
        );
      }
    }
    return this.sponsorsService.listForTournament(tournamentId, includeInactive);
  }

  @Get('organizations/:organizationId/sponsors')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'listOrganizationSponsors',
    summary: 'List active sponsors and partners for an organization',
  })
  @ApiOkResponse({ type: SponsorDto, isArray: true })
  async listByOrganization(
    @Session() session: UserSession | undefined,
    @Param('organizationId') organizationId: string,
    @Query({ schema: listSponsorsQuerySchema }) query: ListSponsorsQuery,
  ): Promise<SponsorDto[]> {
    const includeInactive = query.includeInactive
      ? await this.canSeeInactive(session, organizationId)
      : false;
    return this.sponsorsService.listForOrganization(
      organizationId,
      includeInactive,
    );
  }

  @Post('sponsors')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createSponsor',
    summary: 'Create an organization-wide or tournament sponsor',
  })
  @ApiCreatedResponse({ type: SponsorDto })
  @ApiBadRequestResponse({ description: 'Invalid sponsor payload' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  async create(
    @Session() session: UserSession,
    @Body({ schema: createSponsorSchema }) body: CreateSponsorInput,
  ): Promise<SponsorDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.sponsorsService.create(organizationId, body);
  }

  @Patch('sponsors/:id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateSponsor',
    summary: 'Update a sponsor',
  })
  @ApiOkResponse({ type: SponsorDto })
  @ApiNotFoundResponse({ description: 'Sponsor not found' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  async update(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updateSponsorSchema }) body: UpdateSponsorInput,
  ): Promise<SponsorDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.sponsorsService.update(id, organizationId, body);
  }

  @Delete('sponsors/:id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deleteSponsor',
    summary: 'Delete a sponsor',
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { deleted: { type: 'boolean', example: true } },
    },
  })
  @ApiNotFoundResponse({ description: 'Sponsor not found' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  async remove(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<{ deleted: true }> {
    const organizationId = requireActiveOrganizationId(session);
    return this.sponsorsService.delete(id, organizationId);
  }
}
