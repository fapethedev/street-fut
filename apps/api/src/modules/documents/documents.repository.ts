import { Inject, Injectable } from '@nestjs/common';
import type {
  AppLocale,
  DocumentType,
  ListDocumentsQuery,
} from '@street-fut/shared';
import { and, asc, desc, eq, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  auditLogs,
  documents,
  matchEvents,
  matches,
  matchLineups,
  matchSignatures,
  member,
  organization,
  players,
  playerSuspensions,
  sponsors,
  teams,
  tournaments,
  user,
} from '../../database/schema/index.js';
import { MediaService } from '../storage/media.service.js';
import type {
  BracketRoundMatchPdfItem,
  MatchSheetPdfData,
  PdfSponsorItem,
  PlayerLicensePdfData,
  TournamentBracketPdfData,
} from './templates/pdf-types.js';

export interface DocumentMetadataRow {
  id: string;
  organizationId: string;
  tournamentId: string | null;
  matchId: string | null;
  playerId: string | null;
  type: DocumentType;
  locale: AppLocale;
  status: 'PENDING' | 'READY' | 'FAILED';
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
  errorMessage: string | null;
  requestedByUserId: string | null;
  generatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentBinaryRow extends DocumentMetadataRow {
  content: Buffer | null;
}

const METADATA_COLUMNS = {
  id: documents.id,
  organizationId: documents.organizationId,
  tournamentId: documents.tournamentId,
  matchId: documents.matchId,
  playerId: documents.playerId,
  type: documents.type,
  locale: documents.locale,
  status: documents.status,
  fileName: documents.fileName,
  mimeType: documents.mimeType,
  sizeBytes: documents.sizeBytes,
  errorMessage: documents.errorMessage,
  requestedByUserId: documents.requestedByUserId,
  generatedAt: documents.generatedAt,
  createdAt: documents.createdAt,
  updatedAt: documents.updatedAt,
};

@Injectable()
export class DocumentsRepository {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly mediaService: MediaService,
  ) {}

  private async loadSponsorsForPdf(
    organizationId: string,
    tournamentId: string,
  ): Promise<PdfSponsorItem[]> {
    const rows = await this.db
      .select()
      .from(sponsors)
      .where(
        and(
          eq(sponsors.organizationId, organizationId),
          eq(sponsors.isActive, true),
          or(
            isNull(sponsors.tournamentId),
            eq(sponsors.tournamentId, tournamentId),
          ),
        ),
      )
      .orderBy(asc(sponsors.displayOrder), asc(sponsors.name));

    const tierWeight: Record<PdfSponsorItem['tier'], number> = {
      TITLE: 0,
      GOLD: 1,
      SILVER: 2,
      PARTNER: 3,
    };
    const sorted = [...rows].sort(
      (a, b) =>
        tierWeight[a.tier] - tierWeight[b.tier] ||
        a.displayOrder - b.displayOrder,
    );

    const items: PdfSponsorItem[] = [];
    for (const row of sorted.slice(0, 8)) {
      let logoBuffer: Buffer | null = null;
      let logoFormat: 'png' | 'jpg' | null = null;
      if (row.logoMediaId) {
        try {
          const asset = await this.mediaService.getBinary(row.logoMediaId);
          if (asset.mimeType === 'image/png') {
            logoBuffer = asset.buffer;
            logoFormat = 'png';
          } else if (asset.mimeType === 'image/jpeg') {
            logoBuffer = asset.buffer;
            logoFormat = 'jpg';
          }
        } catch {
          logoBuffer = null;
          logoFormat = null;
        }
      }
      items.push({
        name: row.name,
        tier: row.tier,
        logoBuffer,
        logoFormat,
      });
    }
    return items;
  }

  async createPending(input: {
    organizationId: string;
    tournamentId?: string | null;
    matchId?: string | null;
    playerId?: string | null;
    type: DocumentType;
    locale: AppLocale;
    fileName: string;
    requestedByUserId: string | null;
  }): Promise<DocumentMetadataRow> {
    const [created] = await this.db
      .insert(documents)
      .values({
        organizationId: input.organizationId,
        tournamentId: input.tournamentId ?? null,
        matchId: input.matchId ?? null,
        playerId: input.playerId ?? null,
        type: input.type,
        locale: input.locale,
        status: 'PENDING',
        fileName: input.fileName,
        mimeType: 'application/pdf',
        requestedByUserId: input.requestedByUserId,
      })
      .returning(METADATA_COLUMNS);

    return created!;
  }

  async findById(id: string): Promise<DocumentMetadataRow | null> {
    const [row] = await this.db
      .select(METADATA_COLUMNS)
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);
    return row ?? null;
  }

  async findBinaryById(id: string): Promise<DocumentBinaryRow | null> {
    const [row] = await this.db
      .select({
        ...METADATA_COLUMNS,
        content: documents.content,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);
    return row ?? null;
  }

  async listByOrganization(
    organizationId: string,
    query: ListDocumentsQuery,
  ): Promise<DocumentMetadataRow[]> {
    const conditions: SQL[] = [eq(documents.organizationId, organizationId)];
    if (query.tournamentId) {
      conditions.push(eq(documents.tournamentId, query.tournamentId));
    }
    if (query.matchId) {
      conditions.push(eq(documents.matchId, query.matchId));
    }
    if (query.playerId) {
      conditions.push(eq(documents.playerId, query.playerId));
    }
    if (query.type) {
      conditions.push(eq(documents.type, query.type));
    }
    if (query.status) {
      conditions.push(eq(documents.status, query.status));
    }

    return this.db
      .select(METADATA_COLUMNS)
      .from(documents)
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt));
  }

  async markReady(
    id: string,
    content: Buffer,
    generatedAt: Date,
  ): Promise<DocumentMetadataRow | null> {
    const [updated] = await this.db
      .update(documents)
      .set({
        status: 'READY',
        content,
        sizeBytes: content.byteLength,
        errorMessage: null,
        generatedAt,
        updatedAt: generatedAt,
      })
      .where(eq(documents.id, id))
      .returning(METADATA_COLUMNS);
    return updated ?? null;
  }

  async markFailed(
    id: string,
    errorMessage: string,
  ): Promise<DocumentMetadataRow | null> {
    const [updated] = await this.db
      .update(documents)
      .set({
        status: 'FAILED',
        errorMessage: errorMessage.slice(0, 1000),
        updatedAt: new Date(),
      })
      .where(eq(documents.id, id))
      .returning(METADATA_COLUMNS);
    return updated ?? null;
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

  async findMatchContext(matchId: string): Promise<{
    matchId: string;
    tournamentId: string;
    organizationId: string;
    tournamentSlug: string;
    refereeUserId: string | null;
  } | null> {
    const [row] = await this.db
      .select({
        matchId: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
        tournamentSlug: tournaments.slug,
        refereeUserId: matches.refereeUserId,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);
    return row ?? null;
  }

  async findTournamentContext(tournamentId: string): Promise<{
    tournamentId: string;
    organizationId: string;
    slug: string;
  } | null> {
    const [row] = await this.db
      .select({
        tournamentId: tournaments.id,
        organizationId: tournaments.organizationId,
        slug: tournaments.slug,
      })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async findPlayerContext(playerId: string): Promise<{
    playerId: string;
    teamId: string;
    tournamentId: string;
    organizationId: string;
    captainUserId: string | null;
  } | null> {
    const [row] = await this.db
      .select({
        playerId: players.id,
        teamId: teams.id,
        tournamentId: tournaments.id,
        organizationId: tournaments.organizationId,
        captainUserId: teams.captainUserId,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(players.id, playerId))
      .limit(1);
    return row ?? null;
  }

  async loadMatchSheetData(
    documentId: string,
    matchId: string,
    locale: AppLocale,
    generatedAt: Date,
  ): Promise<MatchSheetPdfData | null> {
    const [base] = await this.db
      .select({
        match: matches,
        tournamentId: tournaments.id,
        organizationId: tournaments.organizationId,
        tournamentName: tournaments.name,
        sportOrGame: tournaments.sportOrGame,
        organizationName: organization.name,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .innerJoin(organization, eq(tournaments.organizationId, organization.id))
      .where(eq(matches.id, matchId))
      .limit(1);

    if (!base) {
      return null;
    }

    const teamIds = [base.match.homeTeamId, base.match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );

    const [
      teamRows,
      playerRows,
      eventRows,
      auditRows,
      refereeRows,
      lineupRows,
      signatureRows,
      pdfSponsors,
    ] = await Promise.all([
      teamIds.length > 0
        ? this.db
            .select({ id: teams.id, name: teams.name })
            .from(teams)
            .where(inArray(teams.id, teamIds))
        : Promise.resolve([]),
      teamIds.length > 0
        ? this.db
            .select({
              id: players.id,
              teamId: players.teamId,
              displayName: players.displayName,
              jerseyNumber: players.jerseyNumber,
              availabilityStatus: players.availabilityStatus,
              availabilityNote: players.availabilityNote,
            })
            .from(players)
            .where(inArray(players.teamId, teamIds))
            .orderBy(asc(players.jerseyNumber), asc(players.displayName))
        : Promise.resolve([]),
      this.db
        .select()
        .from(matchEvents)
        .where(
          and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt)),
        )
        .orderBy(asc(matchEvents.occurredAt), asc(matchEvents.createdAt)),
      this.db
        .select({
          action: auditLogs.action,
          reason: auditLogs.reason,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.entityType, 'match'),
            eq(auditLogs.entityId, matchId),
          ),
        )
        .orderBy(asc(auditLogs.createdAt)),
      base.match.refereeUserId
        ? this.db
            .select({ name: user.name })
            .from(user)
            .where(eq(user.id, base.match.refereeUserId))
            .limit(1)
        : Promise.resolve([]),
      this.db
        .select()
        .from(matchLineups)
        .where(eq(matchLineups.matchId, matchId)),
      this.db
        .select()
        .from(matchSignatures)
        .where(eq(matchSignatures.matchId, matchId)),
      this.loadSponsorsForPdf(base.organizationId, base.tournamentId),
    ]);

    const playerIds = playerRows.map((p) => p.id);
    const activeSuspensionRows =
      playerIds.length > 0
        ? await this.db
            .select({
              playerId: playerSuspensions.playerId,
              reason: playerSuspensions.reason,
            })
            .from(playerSuspensions)
            .where(
              and(
                inArray(playerSuspensions.playerId, playerIds),
                eq(playerSuspensions.active, true),
              ),
            )
        : [];
    const activeSuspensionMap = new Map(
      activeSuspensionRows.map((s) => [s.playerId, s.reason]),
    );

    const teamNameMap = new Map(teamRows.map((t) => [t.id, t.name]));
    const playerNameMap = new Map(playerRows.map((p) => [p.id, p.displayName]));
    const lineupMap = new Map(lineupRows.map((l) => [l.playerId, l.role]));

    const absences = playerRows
      .filter(
        (p) =>
          p.availabilityStatus !== 'AVAILABLE' ||
          activeSuspensionMap.has(p.id),
      )
      .map((p) => ({
        displayName: p.displayName,
        jerseyNumber: p.jerseyNumber,
        teamName: teamNameMap.get(p.teamId) ?? '-',
        status: activeSuspensionMap.has(p.id)
          ? ('SUSPENDED' as const)
          : p.availabilityStatus,
        reason:
          activeSuspensionMap.get(p.id) ?? p.availabilityNote ?? null,
      }));

    return {
      documentId,
      locale,
      generatedAt,
      organizationName: base.organizationName,
      tournamentName: base.tournamentName,
      sportOrGame: base.sportOrGame,
      matchId: base.match.id,
      round: base.match.round,
      leg: base.match.leg,
      status: base.match.status,
      homeTeamName: base.match.homeTeamId
        ? (teamNameMap.get(base.match.homeTeamId) ?? null)
        : null,
      awayTeamName: base.match.awayTeamId
        ? (teamNameMap.get(base.match.awayTeamId) ?? null)
        : null,
      homeScore: base.match.homeScore,
      awayScore: base.match.awayScore,
      winnerTeamName: base.match.winnerTeamId
        ? (teamNameMap.get(base.match.winnerTeamId) ?? null)
        : null,
      refereeName: refereeRows[0]?.name ?? null,
      refereeUserId: base.match.refereeUserId,
      scheduledAt: base.match.scheduledAt,
      finishedAt: base.match.finishedAt,
      homePlayers: playerRows
        .filter((p) => p.teamId === base.match.homeTeamId)
        .map(({ id, displayName, jerseyNumber }) => ({
          id,
          displayName,
          jerseyNumber,
          lineupRole: lineupMap.get(id) ?? null,
        })),
      awayPlayers: playerRows
        .filter((p) => p.teamId === base.match.awayTeamId)
        .map(({ id, displayName, jerseyNumber }) => ({
          id,
          displayName,
          jerseyNumber,
          lineupRole: lineupMap.get(id) ?? null,
        })),
      events: eventRows.map((ev) => ({
        id: ev.id,
        type: ev.type,
        minute: ev.minute,
        teamName: ev.teamId ? (teamNameMap.get(ev.teamId) ?? null) : null,
        playerName: ev.playerId
          ? (playerNameMap.get(ev.playerId) ?? null)
          : null,
        assistPlayerName: ev.assistPlayerId
          ? (playerNameMap.get(ev.assistPlayerId) ?? null)
          : null,
        occurredAt: ev.occurredAt,
      })),
      auditEntries: auditRows,
      absences,
      signatures: signatureRows.map((sig) => ({
        signerRole: sig.signerRole,
        signerName: sig.signerName,
        signaturePng: sig.signaturePng,
        scoreSha256: sig.scoreSha256,
        signedAt: sig.signedAt,
      })),
      sponsors: pdfSponsors,
    };
  }

  async loadPlayerLicenseData(
    documentId: string,
    playerId: string,
    locale: AppLocale,
    generatedAt: Date,
  ): Promise<PlayerLicensePdfData | null> {
    const [row] = await this.db
      .select({
        playerId: players.id,
        displayName: players.displayName,
        jerseyNumber: players.jerseyNumber,
        licenseCode: players.licenseCode,
        teamName: teams.name,
        tournamentId: tournaments.id,
        organizationId: tournaments.organizationId,
        tournamentName: tournaments.name,
        sportOrGame: tournaments.sportOrGame,
        organizationName: organization.name,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .innerJoin(organization, eq(tournaments.organizationId, organization.id))
      .where(eq(players.id, playerId))
      .limit(1);

    if (!row) {
      return null;
    }

    const pdfSponsors = await this.loadSponsorsForPdf(
      row.organizationId,
      row.tournamentId,
    );

    return {
      documentId,
      locale,
      generatedAt,
      organizationName: row.organizationName,
      tournamentName: row.tournamentName,
      sportOrGame: row.sportOrGame,
      teamName: row.teamName,
      playerId: row.playerId,
      displayName: row.displayName,
      jerseyNumber: row.jerseyNumber,
      licenseCode: row.licenseCode,
      sponsors: pdfSponsors,
    };
  }

  async loadTournamentBracketData(
    documentId: string,
    tournamentId: string,
    locale: AppLocale,
    generatedAt: Date,
  ): Promise<TournamentBracketPdfData | null> {
    const [tour] = await this.db
      .select({
        id: tournaments.id,
        organizationId: tournaments.organizationId,
        name: tournaments.name,
        sportOrGame: tournaments.sportOrGame,
        organizationName: organization.name,
      })
      .from(tournaments)
      .innerJoin(organization, eq(tournaments.organizationId, organization.id))
      .where(eq(tournaments.id, tournamentId))
      .limit(1);

    if (!tour) {
      return null;
    }

    const [teamRows, matchRows, pdfSponsors] = await Promise.all([
      this.db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(eq(teams.tournamentId, tournamentId)),
      this.db
        .select()
        .from(matches)
        .where(eq(matches.tournamentId, tournamentId))
        .orderBy(asc(matches.round), asc(matches.bracketSlot), asc(matches.createdAt)),
      this.loadSponsorsForPdf(tour.organizationId, tour.id),
    ]);

    const teamNameMap = new Map(teamRows.map((t) => [t.id, t.name]));
    const roundMap = new Map<number, BracketRoundMatchPdfItem[]>();

    for (const m of matchRows) {
      const list = roundMap.get(m.round) ?? [];
      list.push({
        id: m.id,
        bracketSlot: m.bracketSlot,
        homeTeamName: m.homeTeamId ? (teamNameMap.get(m.homeTeamId) ?? null) : null,
        awayTeamName: m.awayTeamId ? (teamNameMap.get(m.awayTeamId) ?? null) : null,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        winnerTeamName: m.winnerTeamId
          ? (teamNameMap.get(m.winnerTeamId) ?? null)
          : null,
        status: m.status,
      });
      roundMap.set(m.round, list);
    }

    const rounds = Array.from(roundMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([round, roundMatches]) => ({ round, matches: roundMatches }));

    return {
      documentId,
      locale,
      generatedAt,
      organizationName: tour.organizationName,
      tournamentName: tour.name,
      sportOrGame: tour.sportOrGame,
      rounds,
      sponsors: pdfSponsors,
    };
  }
}
