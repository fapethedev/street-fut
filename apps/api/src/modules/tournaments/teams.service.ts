import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateTeamInput, UpdateTeamInput } from '@street-fut/shared';
import type { MyTeamSummaryDto, TeamDto } from './dto/team.dto.js';
import { TeamsRepository, type TeamRow } from './teams.repository.js';

function toTeamDto(row: TeamRow): TeamDto {
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    captainUserId: row.captainUserId,
    name: row.name,
    shortName: row.shortName,
    seed: row.seed,
    eloRating: row.eloRating,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class TeamsService {
  constructor(private readonly repository: TeamsRepository) {}

  async listByTournament(tournamentId: string): Promise<TeamDto[]> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.listByTournament(tournamentId);
    return rows.map(toTeamDto);
  }

  async listMyTeams(
    organizationId: string,
    userId: string,
  ): Promise<MyTeamSummaryDto[]> {
    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizer = (memberRole ?? '')
      .split(',')
      .map((r) => r.trim())
      .includes('organizer');

    const rows = await this.repository.listForCaptainOrOrg(
      organizationId,
      userId,
      isOrganizer,
    );
    return rows.map((row) => ({
      id: row.team.id,
      tournamentId: row.team.tournamentId,
      captainUserId: row.team.captainUserId,
      name: row.team.name,
      shortName: row.team.shortName,
      seed: row.team.seed,
      eloRating: row.team.eloRating,
      createdAt: row.team.createdAt.toISOString(),
      updatedAt: row.team.updatedAt.toISOString(),
      tournamentName: row.tournamentName,
      tournamentSlug: row.tournamentSlug,
      sportCategory: row.sportCategory,
      sportVariant: row.sportVariant,
      playersCount: row.playersCount,
    }));
  }

  async create(
    tournamentId: string,
    organizationId: string,
    input: CreateTeamInput,
  ): Promise<TeamDto> {
    const allowed = await this.repository.tournamentBelongsToOrg(
      tournamentId,
      organizationId,
    );
    if (!allowed) {
      throw new NotFoundException('Tournament not found');
    }

    const created = await this.repository.create(tournamentId, input);
    return toTeamDto(created);
  }

  async update(
    teamId: string,
    organizationId: string,
    input: UpdateTeamInput,
  ): Promise<TeamDto> {
    const found = await this.repository.findByIdWithOrg(teamId);
    if (!found || found.organizationId !== organizationId) {
      throw new NotFoundException('Team not found');
    }

    const updated = await this.repository.update(teamId, input);
    if (!updated) {
      throw new NotFoundException('Team not found');
    }

    return toTeamDto(updated);
  }

  async remove(teamId: string, organizationId: string): Promise<void> {
    const found = await this.repository.findByIdWithOrg(teamId);
    if (!found || found.organizationId !== organizationId) {
      throw new NotFoundException('Team not found');
    }

    const deleted = await this.repository.delete(teamId);
    if (!deleted) {
      throw new NotFoundException('Team not found');
    }
  }
}
