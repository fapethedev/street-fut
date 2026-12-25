import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateCommentaryInput } from '@street-fut/shared';
import { RealtimeService } from '../realtime/realtime.service.js';
import { MediaService } from '../storage/media.service.js';
import { CommentaryRepository } from './commentary.repository.js';
import type { MatchCommentaryDto } from './dto/commentary.dto.js';

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

@Injectable()
export class CommentaryService {
  constructor(
    private readonly repository: CommentaryRepository,
    private readonly mediaService: MediaService,
    private readonly realtimeService: RealtimeService,
  ) {}

  async listByMatch(matchId: string): Promise<MatchCommentaryDto[]> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match) {
      throw new NotFoundException('Match not found');
    }

    const rows = await this.repository.listByMatch(matchId);
    return rows.map((row) => ({
      id: row.id,
      matchId: row.matchId,
      authorUserId: row.authorUserId,
      authorName: row.authorName,
      kind: row.kind,
      content: row.content,
      minute: row.minute,
      mediaAssetId: row.mediaAssetId,
      photoUrl: row.mediaAssetId ? `/api/media/${row.mediaAssetId}` : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async postCommentary(
    matchId: string,
    organizationId: string,
    userId: string,
    input: CreateCommentaryInput,
  ): Promise<MatchCommentaryDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match || match.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    if (input.mediaAssetId) {
      await this.mediaService.assertOwnedByOrganization(
        input.mediaAssetId,
        organizationId,
      );
    }

    const created = await this.repository.create({
      matchId,
      authorUserId: userId,
      kind: input.kind,
      content: input.content,
      minute: input.minute ?? null,
      mediaAssetId: input.mediaAssetId ?? null,
    });

    await this.realtimeService.publish({
      type: 'match.commentary_posted',
      tournamentId: match.tournamentId,
      matchId: match.matchId,
      eventId: created.id,
      updatedAt: created.createdAt.toISOString(),
    });

    return {
      id: created.id,
      matchId: created.matchId,
      authorUserId: created.authorUserId,
      authorName: created.authorName,
      kind: created.kind,
      content: created.content,
      minute: created.minute,
      mediaAssetId: created.mediaAssetId,
      photoUrl: created.mediaAssetId ? `/api/media/${created.mediaAssetId}` : null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteCommentary(
    matchId: string,
    commentaryId: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match || match.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    const entry = await this.repository.findById(commentaryId);
    if (!entry || entry.matchId !== matchId) {
      throw new NotFoundException('Commentary entry not found');
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    if (!hasRole(memberRole, 'organizer') && entry.authorUserId !== userId) {
      throw new ForbiddenException(
        'Only organizers or the author can delete this commentary entry',
      );
    }

    await this.repository.delete(commentaryId);

    await this.realtimeService.publish({
      type: 'match.commentary_deleted',
      tournamentId: match.tournamentId,
      matchId: match.matchId,
      eventId: commentaryId,
      updatedAt: new Date().toISOString(),
    });
  }
}
