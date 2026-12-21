import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  DEFAULT_BRAND_PALETTE,
  JOB_QUEUES,
  pickAccessibleForeground,
  type UpdateBrandingInput,
} from '@street-fut/shared';
import { JobsService } from '../jobs/jobs.service.js';
import { MediaService } from '../storage/media.service.js';
import {
  BrandingRepository,
  type OrganizationBrandingRow,
} from './branding.repository.js';
import type { OrganizationBrandingDto } from './dto/branding.dto.js';

function toBrandingDto(
  organizationId: string,
  row: OrganizationBrandingRow | null,
): OrganizationBrandingDto {
  const primaryColor = row?.primaryColor ?? DEFAULT_BRAND_PALETTE.primaryColor;
  const secondaryColor =
    row?.secondaryColor ?? DEFAULT_BRAND_PALETTE.secondaryColor;
  const accentColor = row?.accentColor ?? DEFAULT_BRAND_PALETTE.accentColor;

  return {
    organizationId,
    primaryColor,
    primaryForeground: pickAccessibleForeground(primaryColor),
    secondaryColor,
    accentColor,
    accentForeground: pickAccessibleForeground(accentColor),
    logoMediaId: row?.logoMediaId ?? null,
    logoUrl: row?.logoMediaId ? `/api/media/${row.logoMediaId}` : null,
    tagline: row?.tagline ?? null,
    isCustom: Boolean(row),
    updatedAt: row ? row.updatedAt.toISOString() : null,
  };
}

@Injectable()
export class BrandingService {
  constructor(
    private readonly repository: BrandingRepository,
    private readonly mediaService: MediaService,
    @Optional() private readonly jobsService?: JobsService,
  ) {}

  async getForOrganization(
    organizationId: string,
  ): Promise<OrganizationBrandingDto> {
    const exists = await this.repository.organizationExists(organizationId);
    if (!exists) {
      throw new NotFoundException('Organization not found');
    }
    const row = await this.repository.findByOrganizationId(organizationId);
    return toBrandingDto(organizationId, row);
  }

  async updateForOrganization(
    organizationId: string,
    input: UpdateBrandingInput,
  ): Promise<OrganizationBrandingDto> {
    if (input.logoMediaId) {
      await this.mediaService.assertOwnedByOrganization(
        input.logoMediaId,
        organizationId,
      );
    }

    const saved = await this.repository.upsert(organizationId, input);

    if (this.jobsService) {
      await this.jobsService
        .send(
          JOB_QUEUES.REVALIDATE_CACHE,
          {
            tournamentId: '00000000-0000-7000-8000-000000000000',
            tournamentSlug: `branding-${organizationId}`,
          },
          { singletonKey: `revalidate:branding:${organizationId}` },
        )
        .catch(() => undefined);
    }

    return toBrandingDto(organizationId, saved);
  }
}
