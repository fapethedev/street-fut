import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  JOB_QUEUES,
  type CreateSponsorInput,
  type UpdateSponsorInput,
} from '@street-fut/shared';
import { JobsService } from '../jobs/jobs.service.js';
import { MediaService } from '../storage/media.service.js';
import type { SponsorDto } from './dto/sponsor.dto.js';
import { SponsorsRepository, type SponsorRow } from './sponsors.repository.js';

export function toSponsorDto(row: SponsorRow): SponsorDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    tournamentId: row.tournamentId,
    name: row.name,
    tier: row.tier,
    websiteUrl: row.websiteUrl,
    logoMediaId: row.logoMediaId,
    logoUrl: row.logoMediaId ? `/api/media/${row.logoMediaId}` : null,
    displayOrder: row.displayOrder,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SponsorsService {
  constructor(
    private readonly repository: SponsorsRepository,
    private readonly mediaService: MediaService,
    private readonly jobsService: JobsService,
  ) {}

  async listForTournament(
    tournamentId: string,
    includeInactive = false,
  ): Promise<SponsorDto[]> {
    const tour = await this.repository.findTournamentById(tournamentId);
    if (!tour) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listForTournament(
      tour.id,
      tour.organizationId,
      includeInactive,
    );
    return rows.map(toSponsorDto);
  }

  async listForOrganization(
    organizationId: string,
    includeInactive = false,
  ): Promise<SponsorDto[]> {
    const rows = await this.repository.listForOrganization(
      organizationId,
      includeInactive,
    );
    return rows.map(toSponsorDto);
  }

  async create(
    organizationId: string,
    input: CreateSponsorInput,
  ): Promise<SponsorDto> {
    let tournamentSlug: string | null = null;
    if (input.tournamentId) {
      const tour = await this.repository.findTournamentById(input.tournamentId);
      if (!tour || tour.organizationId !== organizationId) {
        throw new BadRequestException(
          'Referenced tournamentId does not belong to the active organization',
        );
      }
      tournamentSlug = tour.slug;
    }

    if (input.logoMediaId) {
      await this.mediaService.assertOwnedByOrganization(
        input.logoMediaId,
        organizationId,
      );
    }

    const created = await this.repository.create(organizationId, input);
    await this.triggerRevalidation(
      organizationId,
      created.tournamentId,
      tournamentSlug,
    );
    return toSponsorDto(created);
  }

  async update(
    id: string,
    organizationId: string,
    input: UpdateSponsorInput,
  ): Promise<SponsorDto> {
    const existing = await this.repository.findById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Sponsor not found');
    }

    let tournamentSlug: string | null = null;
    if (input.tournamentId) {
      const tour = await this.repository.findTournamentById(input.tournamentId);
      if (!tour || tour.organizationId !== organizationId) {
        throw new BadRequestException(
          'Referenced tournamentId does not belong to the active organization',
        );
      }
      tournamentSlug = tour.slug;
    } else if (existing.tournamentId) {
      const tour = await this.repository.findTournamentById(
        existing.tournamentId,
      );
      tournamentSlug = tour?.slug ?? null;
    }

    if (input.logoMediaId) {
      await this.mediaService.assertOwnedByOrganization(
        input.logoMediaId,
        organizationId,
      );
    }

    const updated = await this.repository.update(id, input);
    if (!updated) {
      throw new NotFoundException('Sponsor not found');
    }
    await this.triggerRevalidation(
      organizationId,
      updated.tournamentId ?? existing.tournamentId,
      tournamentSlug,
    );
    return toSponsorDto(updated);
  }

  async delete(id: string, organizationId: string): Promise<{ deleted: true }> {
    const existing = await this.repository.findById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Sponsor not found');
    }

    let tournamentSlug: string | null = null;
    if (existing.tournamentId) {
      const tour = await this.repository.findTournamentById(
        existing.tournamentId,
      );
      tournamentSlug = tour?.slug ?? null;
    }

    await this.repository.delete(id);
    await this.triggerRevalidation(
      organizationId,
      existing.tournamentId,
      tournamentSlug,
    );
    return { deleted: true };
  }

  private async triggerRevalidation(
    organizationId: string,
    tournamentId: string | null,
    tournamentSlug: string | null,
  ): Promise<void> {
    if (tournamentSlug && tournamentId) {
      await this.jobsService.send(
        JOB_QUEUES.REVALIDATE_CACHE,
        {
          tournamentSlug,
          tournamentId,
        },
        { singletonKey: `revalidate:tournament:${tournamentSlug}` },
      );
      return;
    }
    const orgTournaments =
      await this.repository.listTournamentSlugsForOrganization(organizationId);
    await Promise.all(
      orgTournaments.map((t) =>
        this.jobsService.send(
          JOB_QUEUES.REVALIDATE_CACHE,
          {
            tournamentSlug: t.slug,
            tournamentId: t.id,
          },
          { singletonKey: `revalidate:tournament:${t.slug}` },
        ),
      ),
    );
  }
}
