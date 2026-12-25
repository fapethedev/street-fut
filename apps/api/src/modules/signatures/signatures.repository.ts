import { Inject, Injectable } from '@nestjs/common';
import type { SignatureRole } from '@street-fut/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  matches,
  matchEvents,
  matchSignatures,
  member,
  teams,
  tournaments,
} from '../../database/schema/index.js';

export interface SignatureMatchContext {
  matchId: string;
  tournamentId: string;
  organizationId: string;
  status: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number;
  awayScore: number;
  activeEventsCount: number;
}

@Injectable()
export class SignaturesRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchContext(
    matchId: string,
  ): Promise<SignatureMatchContext | null> {
    const [row] = await this.db
      .select({
        matchId: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
        status: matches.status,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
        homeScore: matches.homeScore,
        awayScore: matches.awayScore,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);

    if (!row) return null;

    const [eventsCountRow] = await this.db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(matchEvents)
      .where(and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt)));

    return {
      ...row,
      activeEventsCount: Number(eventsCountRow?.count ?? 0),
    };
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

  async getTeamCaptain(teamId: string | null): Promise<string | null> {
    if (!teamId) return null;
    const [row] = await this.db
      .select({ captainUserId: teams.captainUserId })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    return row?.captainUserId ?? null;
  }

  async listByMatch(matchId: string) {
    return this.db
      .select()
      .from(matchSignatures)
      .where(eq(matchSignatures.matchId, matchId))
      .orderBy(asc(matchSignatures.signedAt));
  }

  async upsertSignature(input: {
    matchId: string;
    signerRole: SignatureRole;
    signerUserId: string;
    signerName: string;
    signaturePng: Buffer;
    scoreSha256: string;
  }) {
    const now = new Date();
    const [row] = await this.db
      .insert(matchSignatures)
      .values({
        matchId: input.matchId,
        signerRole: input.signerRole,
        signerUserId: input.signerUserId,
        signerName: input.signerName,
        signaturePng: input.signaturePng,
        scoreSha256: input.scoreSha256,
        signedAt: now,
      })
      .onConflictDoUpdate({
        target: [matchSignatures.matchId, matchSignatures.signerRole],
        set: {
          signerUserId: input.signerUserId,
          signerName: input.signerName,
          signaturePng: input.signaturePng,
          scoreSha256: input.scoreSha256,
          signedAt: now,
        },
      })
      .returning();

    return row!;
  }
}
