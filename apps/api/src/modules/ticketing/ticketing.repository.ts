import { Inject, Injectable } from '@nestjs/common';
import type {
  CheckinResult,
  CreateTicketTierInput,
  TicketPaymentStatus,
  UpdateTicketTierInput,
} from '@street-fut/shared';
import {
  and,
  asc,
  desc,
  eq,
  isNull,
  lt,
  or,
  sql,
} from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  member,
  organization,
  sponsors,
  ticketCheckins,
  tickets,
  ticketTiers,
  tournaments,
} from '../../database/schema/index.js';
import type { PdfSponsorItem } from '../documents/templates/pdf-types.js';
import { MediaService } from '../storage/media.service.js';

export type TicketTierRow = typeof ticketTiers.$inferSelect;
export type TicketRow = typeof tickets.$inferSelect;

export interface TicketWithTierRow {
  ticket: TicketRow;
  tierName: string;
  priceCents: number;
  currency: string;
  tournamentName: string;
  organizationName: string;
}

@Injectable()
export class TicketingRepository {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly mediaService: MediaService,
  ) {}

  async findTournament(tournamentId: string): Promise<{
    id: string;
    organizationId: string;
    name: string;
    slug: string;
    organizationName: string;
  } | null> {
    const [row] = await this.db
      .select({
        id: tournaments.id,
        organizationId: tournaments.organizationId,
        name: tournaments.name,
        slug: tournaments.slug,
        organizationName: organization.name,
      })
      .from(tournaments)
      .innerJoin(organization, eq(tournaments.organizationId, organization.id))
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async getMemberRole(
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

  async listTiers(
    tournamentId: string,
    publicOnly: boolean,
  ): Promise<TicketTierRow[]> {
    const conditions = [eq(ticketTiers.tournamentId, tournamentId)];
    if (publicOnly) {
      conditions.push(eq(ticketTiers.isActive, true));
      conditions.push(eq(ticketTiers.isPublic, true));
    }
    return this.db
      .select()
      .from(ticketTiers)
      .where(and(...conditions))
      .orderBy(asc(ticketTiers.priceCents), asc(ticketTiers.createdAt));
  }

  async findTierById(tierId: string): Promise<TicketTierRow | null> {
    const [row] = await this.db
      .select()
      .from(ticketTiers)
      .where(eq(ticketTiers.id, tierId))
      .limit(1);
    return row ?? null;
  }

  async createTier(
    organizationId: string,
    tournamentId: string,
    input: CreateTicketTierInput,
  ): Promise<TicketTierRow> {
    const [created] = await this.db
      .insert(ticketTiers)
      .values({
        organizationId,
        tournamentId,
        name: input.name,
        description: input.description ?? null,
        priceCents: input.priceCents,
        currency: input.currency,
        capacity: input.capacity ?? null,
        isPublic: input.isPublic,
        isActive: input.isActive,
      })
      .returning();
    return created!;
  }

  async updateTier(
    tierId: string,
    input: UpdateTicketTierInput,
  ): Promise<TicketTierRow | null> {
    const patch: Partial<typeof ticketTiers.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.priceCents !== undefined) patch.priceCents = input.priceCents;
    if (input.capacity !== undefined) patch.capacity = input.capacity;
    if (input.isPublic !== undefined) patch.isPublic = input.isPublic;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const [updated] = await this.db
      .update(ticketTiers)
      .set(patch)
      .where(eq(ticketTiers.id, tierId))
      .returning();
    return updated ?? null;
  }

  async issueTicketTransactional(input: {
    id: string;
    organizationId: string;
    tournamentId: string;
    tierId: string;
    ticketCode: string;
    holderName: string;
    holderEmail: string | null;
    paymentStatus: Exclude<TicketPaymentStatus, 'CANCELLED'>;
    paymentProvider: string;
    paymentReference: string | null;
    qrToken: string;
    qrTokenHash: string;
    issuedByUserId: string | null;
  }): Promise<TicketRow | null> {
    return this.db.transaction(async (tx) => {
      const [reserved] = await tx
        .update(ticketTiers)
        .set({
          soldCount: sql`${ticketTiers.soldCount} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(ticketTiers.id, input.tierId),
            eq(ticketTiers.tournamentId, input.tournamentId),
            or(
              isNull(ticketTiers.capacity),
              lt(ticketTiers.soldCount, ticketTiers.capacity),
            ),
          ),
        )
        .returning({ id: ticketTiers.id });

      if (!reserved) {
        return null;
      }

      const [created] = await tx
        .insert(tickets)
        .values({
          id: input.id,
          organizationId: input.organizationId,
          tournamentId: input.tournamentId,
          tierId: input.tierId,
          ticketCode: input.ticketCode,
          holderName: input.holderName,
          holderEmail: input.holderEmail,
          paymentStatus: input.paymentStatus,
          paymentProvider: input.paymentProvider,
          paymentReference: input.paymentReference,
          status: 'VALID',
          qrToken: input.qrToken,
          qrTokenHash: input.qrTokenHash,
          issuedByUserId: input.issuedByUserId,
        })
        .returning();

      return created ?? null;
    });
  }

  async listTicketsForTournament(
    tournamentId: string,
  ): Promise<Array<{ ticket: TicketRow; tierName: string }>> {
    return this.db
      .select({
        ticket: tickets,
        tierName: ticketTiers.name,
      })
      .from(tickets)
      .innerJoin(ticketTiers, eq(tickets.tierId, ticketTiers.id))
      .where(eq(tickets.tournamentId, tournamentId))
      .orderBy(desc(tickets.createdAt));
  }

  async findTicketWithDetails(
    ticketId: string,
  ): Promise<TicketWithTierRow | null> {
    const [row] = await this.db
      .select({
        ticket: tickets,
        tierName: ticketTiers.name,
        priceCents: ticketTiers.priceCents,
        currency: ticketTiers.currency,
        tournamentName: tournaments.name,
        organizationName: organization.name,
      })
      .from(tickets)
      .innerJoin(ticketTiers, eq(tickets.tierId, ticketTiers.id))
      .innerJoin(tournaments, eq(tickets.tournamentId, tournaments.id))
      .innerJoin(organization, eq(tickets.organizationId, organization.id))
      .where(eq(tickets.id, ticketId))
      .limit(1);
    return row ?? null;
  }

  async revokeTicket(
    ticketId: string,
    organizationId: string,
  ): Promise<TicketRow | null> {
    const [updated] = await this.db
      .update(tickets)
      .set({ status: 'REVOKED' })
      .where(
        and(
          eq(tickets.id, ticketId),
          eq(tickets.organizationId, organizationId),
        ),
      )
      .returning();
    return updated ?? null;
  }

  async processCheckinScan(input: {
    tournamentId: string;
    clientScanId: string;
    tokenHash: string;
    signatureValid: boolean;
    tokenMatchesTournament: boolean;
    scannedByUserId: string;
    gateLabel: string | null;
    scannedAt: Date;
  }): Promise<{
    result: CheckinResult;
    ticketId: string | null;
    ticketCode: string | null;
    holderName: string | null;
    deduplicated: boolean;
  }> {
    return this.db.transaction(async (tx) => {
      const [existingScan] = await tx
        .select({
          result: ticketCheckins.result,
          ticketId: ticketCheckins.ticketId,
        })
        .from(ticketCheckins)
        .where(eq(ticketCheckins.clientScanId, input.clientScanId))
        .limit(1);

      if (existingScan) {
        let ticketCode: string | null = null;
        let holderName: string | null = null;
        if (existingScan.ticketId) {
          const [t] = await tx
            .select({
              ticketCode: tickets.ticketCode,
              holderName: tickets.holderName,
            })
            .from(tickets)
            .where(eq(tickets.id, existingScan.ticketId))
            .limit(1);
          ticketCode = t?.ticketCode ?? null;
          holderName = t?.holderName ?? null;
        }
        return {
          result: existingScan.result,
          ticketId: existingScan.ticketId,
          ticketCode,
          holderName,
          deduplicated: true,
        };
      }

      if (!input.signatureValid || !input.tokenMatchesTournament) {
        await tx.insert(ticketCheckins).values({
          tournamentId: input.tournamentId,
          ticketId: null,
          clientScanId: input.clientScanId,
          scannedTokenHash: input.tokenHash,
          result: 'INVALID_SIGNATURE',
          scannedByUserId: input.scannedByUserId,
          gateLabel: input.gateLabel,
          scannedAt: input.scannedAt,
        });
        return {
          result: 'INVALID_SIGNATURE',
          ticketId: null,
          ticketCode: null,
          holderName: null,
          deduplicated: false,
        };
      }

      const [ticketRow] = await tx
        .select()
        .from(tickets)
        .where(
          and(
            eq(tickets.tournamentId, input.tournamentId),
            eq(tickets.qrTokenHash, input.tokenHash),
          ),
        )
        .for('update')
        .limit(1);

      if (!ticketRow) {
        await tx.insert(ticketCheckins).values({
          tournamentId: input.tournamentId,
          ticketId: null,
          clientScanId: input.clientScanId,
          scannedTokenHash: input.tokenHash,
          result: 'UNKNOWN_TICKET',
          scannedByUserId: input.scannedByUserId,
          gateLabel: input.gateLabel,
          scannedAt: input.scannedAt,
        });
        return {
          result: 'UNKNOWN_TICKET',
          ticketId: null,
          ticketCode: null,
          holderName: null,
          deduplicated: false,
        };
      }

      let result: CheckinResult;
      if (ticketRow.status === 'REVOKED') {
        result = 'REVOKED';
      } else if (ticketRow.status === 'CHECKED_IN') {
        result = 'ALREADY_CHECKED_IN';
      } else {
        result = 'ACCEPTED';
        await tx
          .update(tickets)
          .set({
            status: 'CHECKED_IN',
            checkedInAt: input.scannedAt,
          })
          .where(eq(tickets.id, ticketRow.id));
      }

      await tx.insert(ticketCheckins).values({
        tournamentId: input.tournamentId,
        ticketId: ticketRow.id,
        clientScanId: input.clientScanId,
        scannedTokenHash: input.tokenHash,
        result,
        scannedByUserId: input.scannedByUserId,
        gateLabel: input.gateLabel,
        scannedAt: input.scannedAt,
      });

      return {
        result,
        ticketId: ticketRow.id,
        ticketCode: ticketRow.ticketCode,
        holderName: ticketRow.holderName,
        deduplicated: false,
      };
    });
  }

  async loadSponsorsForTicketPdf(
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

    const items: PdfSponsorItem[] = [];
    for (const row of rows.slice(0, 6)) {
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
      items.push({ name: row.name, tier: row.tier, logoBuffer, logoFormat });
    }
    return items;
  }
}
