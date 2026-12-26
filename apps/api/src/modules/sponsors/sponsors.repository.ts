import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateSponsorInput,
  SponsorTier,
  UpdateSponsorInput,
} from '@street-fut/shared';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { sponsors, tournaments } from '../../database/schema/index.js';

export type SponsorRow = typeof sponsors.$inferSelect;

const TIER_WEIGHT: Record<SponsorTier, number> = {
  TITLE: 0,
  GOLD: 1,
  SILVER: 2,
  PARTNER: 3,
};

function sortSponsors(rows: SponsorRow[]): SponsorRow[] {
  return [...rows].sort(
    (a, b) =>
      TIER_WEIGHT[a.tier] - TIER_WEIGHT[b.tier] ||
      a.displayOrder - b.displayOrder ||
      a.name.localeCompare(b.name),
  );
}

@Injectable()
export class SponsorsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findTournamentById(
    tournamentId: string,
  ): Promise<{ id: string; organizationId: string; slug: string } | null> {
    const [row] = await this.db
      .select({
        id: tournaments.id,
        organizationId: tournaments.organizationId,
        slug: tournaments.slug,
      })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async findById(id: string): Promise<SponsorRow | null> {
    const [row] = await this.db
      .select()
      .from(sponsors)
      .where(eq(sponsors.id, id))
      .limit(1);
    return row ?? null;
  }

  async listForTournament(
    tournamentId: string,
    organizationId: string,
    includeInactive = false,
  ): Promise<SponsorRow[]> {
    const conditions = [
      eq(sponsors.organizationId, organizationId),
      or(isNull(sponsors.tournamentId), eq(sponsors.tournamentId, tournamentId)),
    ];
    if (!includeInactive) {
      conditions.push(eq(sponsors.isActive, true));
    }
    const rows = await this.db
      .select()
      .from(sponsors)
      .where(and(...conditions))
      .orderBy(asc(sponsors.displayOrder), asc(sponsors.name));
    return sortSponsors(rows);
  }

  async listForOrganization(
    organizationId: string,
    includeInactive = false,
  ): Promise<SponsorRow[]> {
    const conditions = [eq(sponsors.organizationId, organizationId)];
    if (!includeInactive) {
      conditions.push(eq(sponsors.isActive, true));
    }
    const rows = await this.db
      .select()
      .from(sponsors)
      .where(and(...conditions))
      .orderBy(asc(sponsors.displayOrder), asc(sponsors.name));
    return sortSponsors(rows);
  }

  async create(
    organizationId: string,
    input: CreateSponsorInput,
  ): Promise<SponsorRow> {
    const [created] = await this.db
      .insert(sponsors)
      .values({
        organizationId,
        tournamentId: input.tournamentId ?? null,
        name: input.name,
        tier: input.tier,
        websiteUrl: input.websiteUrl ?? null,
        logoMediaId: input.logoMediaId ?? null,
        displayOrder: input.displayOrder,
        isActive: input.isActive,
      })
      .returning();
    return created!;
  }

  async update(
    id: string,
    input: UpdateSponsorInput,
  ): Promise<SponsorRow | null> {
    const patch: Partial<typeof sponsors.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.tournamentId !== undefined) patch.tournamentId = input.tournamentId;
    if (input.name !== undefined) patch.name = input.name;
    if (input.tier !== undefined) patch.tier = input.tier;
    if (input.websiteUrl !== undefined) patch.websiteUrl = input.websiteUrl;
    if (input.logoMediaId !== undefined) patch.logoMediaId = input.logoMediaId;
    if (input.displayOrder !== undefined) patch.displayOrder = input.displayOrder;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const [updated] = await this.db
      .update(sponsors)
      .set(patch)
      .where(eq(sponsors.id, id))
      .returning();
    return updated ?? null;
  }

  async listTournamentSlugsForOrganization(
    organizationId: string,
  ): Promise<Array<{ id: string; slug: string }>> {
    return this.db
      .select({ id: tournaments.id, slug: tournaments.slug })
      .from(tournaments)
      .where(eq(tournaments.organizationId, organizationId));
  }

  async delete(id: string): Promise<SponsorRow | null> {
    const [deleted] = await this.db
      .delete(sponsors)
      .where(eq(sponsors.id, id))
      .returning();
    return deleted ?? null;
  }
}
