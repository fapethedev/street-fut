import { Inject, Injectable } from '@nestjs/common';
import {
  DEFAULT_BRAND_PALETTE,
  type UpdateBrandingInput,
} from '@street-fut/shared';
import { eq } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  organization,
  organizationBranding,
} from '../../database/schema/index.js';

export type OrganizationBrandingRow = typeof organizationBranding.$inferSelect;

@Injectable()
export class BrandingRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async organizationExists(organizationId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1);
    return Boolean(row);
  }

  async findByOrganizationId(
    organizationId: string,
  ): Promise<OrganizationBrandingRow | null> {
    const [row] = await this.db
      .select()
      .from(organizationBranding)
      .where(eq(organizationBranding.organizationId, organizationId))
      .limit(1);
    return row ?? null;
  }

  async upsert(
    organizationId: string,
    input: UpdateBrandingInput,
  ): Promise<OrganizationBrandingRow> {
    const existing = await this.findByOrganizationId(organizationId);
    const nextPrimary =
      input.primaryColor ??
      existing?.primaryColor ??
      DEFAULT_BRAND_PALETTE.primaryColor;
    const nextSecondary =
      input.secondaryColor ??
      existing?.secondaryColor ??
      DEFAULT_BRAND_PALETTE.secondaryColor;
    const nextAccent =
      input.accentColor ??
      existing?.accentColor ??
      DEFAULT_BRAND_PALETTE.accentColor;
    const nextLogoMediaId =
      input.logoMediaId !== undefined
        ? input.logoMediaId
        : (existing?.logoMediaId ?? null);
    const nextTagline =
      input.tagline !== undefined ? input.tagline : (existing?.tagline ?? null);

    const now = new Date();
    const [saved] = await this.db
      .insert(organizationBranding)
      .values({
        organizationId,
        primaryColor: nextPrimary,
        secondaryColor: nextSecondary,
        accentColor: nextAccent,
        logoMediaId: nextLogoMediaId,
        tagline: nextTagline,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: organizationBranding.organizationId,
        set: {
          primaryColor: nextPrimary,
          secondaryColor: nextSecondary,
          accentColor: nextAccent,
          logoMediaId: nextLogoMediaId,
          tagline: nextTagline,
          updatedAt: now,
        },
      })
      .returning();

    return saved!;
  }
}
