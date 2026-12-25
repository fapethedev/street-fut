import { Inject, Injectable } from '@nestjs/common';
import type { CommentaryKind } from '@street-fut/shared';
import { and, asc, eq } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  matchCommentary,
  matches,
  member,
  tournaments,
  user,
} from '../../database/schema/index.js';

@Injectable()
export class CommentaryRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchContext(matchId: string) {
    const [row] = await this.db
      .select({
        matchId: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);
    return row ?? null;
  }

  async getOrganizationMemberRole(
    organizationId: string,
    userId: string,
  ): Promise<string | null> {
    const [row] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      )
      .limit(1);
    return row?.role ?? null;
  }

  async listByMatch(matchId: string) {
    return this.db
      .select({
        id: matchCommentary.id,
        matchId: matchCommentary.matchId,
        authorUserId: matchCommentary.authorUserId,
        authorName: user.name,
        kind: matchCommentary.kind,
        content: matchCommentary.content,
        minute: matchCommentary.minute,
        mediaAssetId: matchCommentary.mediaAssetId,
        createdAt: matchCommentary.createdAt,
      })
      .from(matchCommentary)
      .innerJoin(user, eq(matchCommentary.authorUserId, user.id))
      .where(eq(matchCommentary.matchId, matchId))
      .orderBy(asc(matchCommentary.createdAt));
  }

  async create(input: {
    matchId: string;
    authorUserId: string;
    kind: CommentaryKind;
    content: string;
    minute: number | null;
    mediaAssetId: string | null;
  }) {
    const [inserted] = await this.db
      .insert(matchCommentary)
      .values(input)
      .returning();

    const [author] = await this.db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, input.authorUserId))
      .limit(1);

    return {
      ...inserted!,
      authorName: author?.name ?? 'Media',
    };
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(matchCommentary)
      .where(eq(matchCommentary.id, id))
      .limit(1);
    return row ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(matchCommentary)
      .where(eq(matchCommentary.id, id))
      .returning({ id: matchCommentary.id });
    return rows.length > 0;
  }
}
