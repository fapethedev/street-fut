import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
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
  claimPublicTicketSchema,
  createTicketTierSchema,
  issueTicketSchema,
  listTicketTiersQuerySchema,
  parseAcceptLanguage,
  syncCheckinsSchema,
  ticketPassQuerySchema,
  updateTicketTierSchema,
  uuidParamSchema,
  type ClaimPublicTicketInput,
  type CreateTicketTierInput,
  type IssueTicketInput,
  type ListTicketTiersQuery,
  type SyncCheckinsInput,
  type TicketPassQuery,
  type UpdateTicketTierInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OptionalAuth,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import { API_PREFIX } from '../../common/constants.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { member } from '../../database/schema/index.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  CheckinManifestDto,
  CheckinSyncResponseDto,
  TicketDto,
  TicketTierDto,
} from './dto/ticketing.dto.js';
import { TicketingRepository } from './ticketing.repository.js';
import { TicketingService } from './ticketing.service.js';

@ApiTags('ticketing')
@Controller(API_PREFIX)
export class TicketingController {
  constructor(
    private readonly ticketingService: TicketingService,
    private readonly repository: TicketingRepository,
    @Inject(DRIZZLE_DB) private readonly db: Database,
  ) {}

  @Get('tournaments/:tournamentId/ticket-tiers')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'listTicketTiers',
    summary: 'List public ticket tiers (or all tiers for organizers)',
  })
  @ApiOkResponse({ type: TicketTierDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  async listTiers(
    @Session() session: UserSession | undefined,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Query({ schema: listTicketTiersQuerySchema }) query: ListTicketTiersQuery,
  ): Promise<TicketTierDto[]> {
    let publicOnly = true;
    if (query.includeAll && session?.user?.id) {
      const tour = await this.repository.findTournament(tournamentId);
      if (tour) {
        const [m] = await this.db
          .select({ role: member.role })
          .from(member)
          .where(
            and(
              eq(member.organizationId, tour.organizationId),
              eq(member.userId, session.user.id),
            ),
          )
          .limit(1);
        const isOrganizer = (m?.role ?? '')
          .split(',')
          .map((r) => r.trim())
          .includes('organizer');
        if (isOrganizer) {
          publicOnly = false;
        }
      }
    }
    return this.ticketingService.listTiers(tournamentId, publicOnly);
  }

  @Post('tournaments/:tournamentId/ticket-tiers')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createTicketTier',
    summary: 'Create a ticket tier for a tournament',
  })
  @ApiCreatedResponse({ type: TicketTierDto })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  async createTier(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: createTicketTierSchema }) body: CreateTicketTierInput,
  ): Promise<TicketTierDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.createTier(tournamentId, organizationId, body);
  }

  @Patch('ticket-tiers/:tierId')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateTicketTier',
    summary: 'Update a ticket tier',
  })
  @ApiOkResponse({ type: TicketTierDto })
  @ApiConflictResponse({ description: 'Capacity lower than issued tickets' })
  async updateTier(
    @Session() session: UserSession,
    @Param('tierId', { schema: uuidParamSchema }) tierId: string,
    @Body({ schema: updateTicketTierSchema }) body: UpdateTicketTierInput,
  ): Promise<TicketTierDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.updateTier(tierId, organizationId, body);
  }

  @Post('tournaments/:tournamentId/tickets/claim')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'claimPublicTicket',
    summary:
      'Claim a free public ticket anonymously and receive a signed Ed25519 QR token',
  })
  @ApiCreatedResponse({ type: TicketDto })
  @ApiBadRequestResponse({ description: 'Tier is not free' })
  @ApiConflictResponse({ description: 'Tier sold out' })
  async claimPublic(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: claimPublicTicketSchema }) body: ClaimPublicTicketInput,
  ): Promise<TicketDto> {
    return this.ticketingService.claimPublicTicket(tournamentId, body);
  }

  @Post('tournaments/:tournamentId/tickets/issue')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'issueTicket',
    summary: 'Issue a ticket (FREE, PAY_AT_GATE, or PAID) as an organizer',
  })
  @ApiCreatedResponse({ type: TicketDto })
  @ApiConflictResponse({ description: 'Tier sold out' })
  async issue(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: issueTicketSchema }) body: IssueTicketInput,
  ): Promise<TicketDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.issueTicket(
      tournamentId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Get('tournaments/:tournamentId/tickets')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listTournamentTickets',
    summary: 'List all tickets issued for a tournament',
  })
  @ApiOkResponse({ type: TicketDto, isArray: true })
  async listTickets(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<TicketDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.listTickets(tournamentId, organizationId);
  }

  @Patch('tickets/:ticketId/revoke')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'revokeTicket',
    summary: 'Revoke a ticket so it is rejected during gate check-in',
  })
  @ApiOkResponse({ type: TicketDto })
  async revoke(
    @Session() session: UserSession,
    @Param('ticketId', { schema: uuidParamSchema }) ticketId: string,
  ): Promise<TicketDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.revokeTicket(ticketId, organizationId);
  }

  @Get('tickets/:ticketId/pass.pdf')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'downloadTicketPassPdf',
    summary:
      'Download printable PDF event pass containing the signed Ed25519 QR code',
  })
  @ApiOkResponse({ description: 'Binary PDF stream (application/pdf)' })
  @ApiForbiddenResponse({ description: 'Valid token or organizer/referee required' })
  async downloadPassPdf(
    @Session() session: UserSession | undefined,
    @Param('ticketId', { schema: uuidParamSchema }) ticketId: string,
    @Query({ schema: ticketPassQuerySchema }) query: TicketPassQuery,
    @Headers('accept-language') acceptLanguage: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const locale = parseAcceptLanguage(acceptLanguage);
    const { buffer, fileName } = await this.ticketingService.buildTicketPassPdf(
      ticketId,
      locale,
      query.token,
      session?.user?.id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    return new StreamableFile(buffer);
  }

  @Get('tournaments/:tournamentId/checkin-manifest')
  @OrgRoles(['organizer', 'referee'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'getCheckinManifest',
    summary:
      'Download the offline QR check-in manifest (Ed25519 public key + SHA-256 token hashes)',
  })
  @ApiOkResponse({ type: CheckinManifestDto })
  async getManifest(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<CheckinManifestDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.getCheckinManifest(tournamentId, organizationId);
  }

  @Post('tickets/checkins/sync')
  @OrgRoles(['organizer', 'referee'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'syncTicketCheckins',
    summary:
      'Idempotently ingest offline QR check-in scans with anti-duplicate enforcement',
  })
  @ApiCreatedResponse({ type: CheckinSyncResponseDto })
  async syncCheckins(
    @Session() session: UserSession,
    @Body({ schema: syncCheckinsSchema }) body: SyncCheckinsInput,
  ): Promise<CheckinSyncResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.ticketingService.syncCheckins(
      organizationId,
      session.user.id,
      body,
    );
  }
}
