import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  listDocumentsQuerySchema,
  requestDocumentSchema,
  uuidParamSchema,
  type ListDocumentsQuery,
  type RequestDocumentInput,
} from '@street-fut/shared';
import {
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { API_PREFIX } from '../../common/constants.js';
import { resolveRequestLocale } from '../../common/locale.util.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { DocumentsService } from './documents.service.js';
import { DocumentDto } from './dto/document.dto.js';

@ApiTags('documents')
@ApiCookieAuth()
@Controller(`${API_PREFIX}/documents`)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('matches/:matchId/sheet')
  @HttpCode(HttpStatus.ACCEPTED)
  @OrgRoles(['organizer', 'referee'])
  @ApiOperation({
    summary:
      'Enqueue generation of an official signed match sheet PDF via pg-boss',
  })
  @ApiAcceptedResponse({ type: DocumentDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Organizer or assigned referee required' })
  @ApiNotFoundResponse({ description: 'Match not found' })
  requestMatchSheet(
    @Param('matchId', { schema: uuidParamSchema }) matchId: string,
    @Body({ schema: requestDocumentSchema }) body: RequestDocumentInput,
    @Session() session: UserSession,
    @Req() req: Request,
  ): Promise<DocumentDto> {
    const organizationId = requireActiveOrganizationId(session);
    const locale =
      body.locale ?? resolveRequestLocale(req.headers['accept-language']);
    return this.documentsService.requestMatchSheet(
      matchId,
      organizationId,
      session.user.id,
      locale,
    );
  }

  @Post('tournaments/:tournamentId/bracket')
  @HttpCode(HttpStatus.ACCEPTED)
  @OrgRoles(['organizer'])
  @ApiOperation({
    summary: 'Enqueue generation of a printable tournament bracket PDF',
  })
  @ApiAcceptedResponse({ type: DocumentDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  requestTournamentBracket(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: requestDocumentSchema }) body: RequestDocumentInput,
    @Session() session: UserSession,
    @Req() req: Request,
  ): Promise<DocumentDto> {
    const organizationId = requireActiveOrganizationId(session);
    const locale =
      body.locale ?? resolveRequestLocale(req.headers['accept-language']);
    return this.documentsService.requestTournamentBracket(
      tournamentId,
      organizationId,
      session.user.id,
      locale,
    );
  }

  @Post('players/:playerId/license')
  @HttpCode(HttpStatus.ACCEPTED)
  @OrgRoles(['organizer', 'captain'])
  @ApiOperation({
    summary: 'Enqueue generation of an official player license PDF',
  })
  @ApiAcceptedResponse({ type: DocumentDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Organizer or team captain required' })
  @ApiNotFoundResponse({ description: 'Player not found' })
  requestPlayerLicense(
    @Param('playerId', { schema: uuidParamSchema }) playerId: string,
    @Body({ schema: requestDocumentSchema }) body: RequestDocumentInput,
    @Session() session: UserSession,
    @Req() req: Request,
  ): Promise<DocumentDto> {
    const organizationId = requireActiveOrganizationId(session);
    const locale =
      body.locale ?? resolveRequestLocale(req.headers['accept-language']);
    return this.documentsService.requestPlayerLicense(
      playerId,
      organizationId,
      session.user.id,
      locale,
    );
  }

  @Get()
  @OrgRoles(['organizer', 'referee', 'captain'])
  @ApiOperation({
    summary: 'List generated and pending PDF documents for the active organization',
  })
  @ApiOkResponse({ type: [DocumentDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  list(
    @Query({ schema: listDocumentsQuerySchema }) query: ListDocumentsQuery,
    @Session() session: UserSession,
  ): Promise<DocumentDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.documentsService.list(organizationId, query);
  }

  @Get(':id')
  @OrgRoles(['organizer', 'referee', 'captain'])
  @ApiOperation({ summary: 'Get PDF document metadata and generation status' })
  @ApiOkResponse({ type: DocumentDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiNotFoundResponse({ description: 'Document not found' })
  getById(
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Session() session: UserSession,
  ): Promise<DocumentDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.documentsService.getById(id, organizationId);
  }

  @Get(':id/download')
  @OrgRoles(['organizer', 'referee', 'captain'])
  @ApiOperation({ summary: 'Download a READY official PDF document' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'Official PDF binary payload',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiNotFoundResponse({ description: 'Document not found' })
  @ApiConflictResponse({ description: 'Document is not READY yet' })
  async download(
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Session() session: UserSession,
  ): Promise<StreamableFile> {
    const organizationId = requireActiveOrganizationId(session);
    const payload = await this.documentsService.getDownloadPayload(
      id,
      organizationId,
    );
    return new StreamableFile(payload.content, {
      type: payload.mimeType,
      disposition: `attachment; filename="${payload.fileName}"`,
    });
  }
}
