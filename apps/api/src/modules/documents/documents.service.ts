import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  JOB_QUEUES,
  type AppLocale,
  type ListDocumentsQuery,
} from '@street-fut/shared';
import { JobsService } from '../jobs/jobs.service.js';
import {
  DocumentsRepository,
  type DocumentMetadataRow,
} from './documents.repository.js';
import type { DocumentDto } from './dto/document.dto.js';

function toDocumentDto(row: DocumentMetadataRow): DocumentDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    tournamentId: row.tournamentId,
    matchId: row.matchId,
    playerId: row.playerId,
    type: row.type,
    locale: row.locale,
    status: row.status,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    errorMessage: row.errorMessage,
    requestedByUserId: row.requestedByUserId,
    generatedAt: row.generatedAt ? row.generatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

function sanitizeFileName(raw: string): string {
  return raw.replaceAll(/[^a-zA-Z0-9._-]/g, '-').slice(0, 120);
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly repository: DocumentsRepository,
    private readonly jobsService: JobsService,
  ) {}

  async requestMatchSheet(
    matchId: string,
    organizationId: string,
    userId: string,
    locale: AppLocale,
  ): Promise<DocumentDto> {
    const context = await this.repository.findMatchContext(matchId);
    if (!context || context.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const canGenerate =
      hasRole(memberRole, 'organizer') ||
      (hasRole(memberRole, 'referee') &&
        (!context.refereeUserId || context.refereeUserId === userId));

    if (!canGenerate) {
      throw new ForbiddenException(
        'Only organizers or the assigned referee can generate this match sheet',
      );
    }

    const fileName = sanitizeFileName(
      `match-sheet-${matchId.slice(0, 8)}-${locale}.pdf`,
    );
    const created = await this.repository.createPending({
      organizationId,
      tournamentId: context.tournamentId,
      matchId: context.matchId,
      type: 'MATCH_SHEET',
      locale,
      fileName,
      requestedByUserId: userId,
    });

    await this.jobsService.send(
      JOB_QUEUES.GENERATE_PDF,
      {
        documentId: created.id,
        type: 'MATCH_SHEET',
        locale,
      },
      { singletonKey: `pdf:doc:${created.id}` },
    );

    return toDocumentDto(created);
  }

  async requestTournamentBracket(
    tournamentId: string,
    organizationId: string,
    userId: string,
    locale: AppLocale,
  ): Promise<DocumentDto> {
    const context = await this.repository.findTournamentContext(tournamentId);
    if (!context || context.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }

    const fileName = sanitizeFileName(`bracket-${context.slug}-${locale}.pdf`);
    const created = await this.repository.createPending({
      organizationId,
      tournamentId: context.tournamentId,
      type: 'TOURNAMENT_BRACKET',
      locale,
      fileName,
      requestedByUserId: userId,
    });

    await this.jobsService.send(
      JOB_QUEUES.GENERATE_PDF,
      {
        documentId: created.id,
        type: 'TOURNAMENT_BRACKET',
        locale,
      },
      { singletonKey: `pdf:doc:${created.id}` },
    );

    return toDocumentDto(created);
  }

  async requestPlayerLicense(
    playerId: string,
    organizationId: string,
    userId: string,
    locale: AppLocale,
  ): Promise<DocumentDto> {
    const context = await this.repository.findPlayerContext(playerId);
    if (!context || context.organizationId !== organizationId) {
      throw new NotFoundException('Player not found');
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const canGenerate =
      hasRole(memberRole, 'organizer') ||
      (hasRole(memberRole, 'captain') && context.captainUserId === userId);

    if (!canGenerate) {
      throw new ForbiddenException(
        'Only organizers or the player team captain can generate this license',
      );
    }

    const fileName = sanitizeFileName(
      `player-license-${playerId.slice(0, 8)}-${locale}.pdf`,
    );
    const created = await this.repository.createPending({
      organizationId,
      tournamentId: context.tournamentId,
      playerId: context.playerId,
      type: 'PLAYER_LICENSE',
      locale,
      fileName,
      requestedByUserId: userId,
    });

    await this.jobsService.send(
      JOB_QUEUES.GENERATE_PDF,
      {
        documentId: created.id,
        type: 'PLAYER_LICENSE',
        locale,
      },
      { singletonKey: `pdf:doc:${created.id}` },
    );

    return toDocumentDto(created);
  }

  async list(
    organizationId: string,
    query: ListDocumentsQuery,
  ): Promise<DocumentDto[]> {
    const rows = await this.repository.listByOrganization(
      organizationId,
      query,
    );
    return rows.map(toDocumentDto);
  }

  async getById(id: string, organizationId: string): Promise<DocumentDto> {
    const row = await this.repository.findById(id);
    if (!row || row.organizationId !== organizationId) {
      throw new NotFoundException('Document not found');
    }
    return toDocumentDto(row);
  }

  async getDownloadPayload(
    id: string,
    organizationId: string,
  ): Promise<{ fileName: string; mimeType: string; content: Buffer }> {
    const row = await this.repository.findBinaryById(id);
    if (!row || row.organizationId !== organizationId) {
      throw new NotFoundException('Document not found');
    }

    if (row.status !== 'READY' || !row.content) {
      throw new ConflictException(
        `Document is not ready for download (current status: "${row.status}")`,
      );
    }

    return {
      fileName: sanitizeFileName(row.fileName),
      mimeType: row.mimeType,
      content: row.content,
    };
  }
}
