import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreatePlayerInput, UpdatePlayerInput } from '@street-fut/shared';
import type { MyPlayerProfileDto, PlayerDto } from './dto/player.dto.js';
import {
  PlayersRepository,
  type PlayerRow,
  type TeamAccessContext,
} from './players.repository.js';

function toPlayerDto(row: PlayerRow): PlayerDto {
  return {
    id: row.id,
    teamId: row.teamId,
    userId: row.userId,
    displayName: row.displayName,
    jerseyNumber: row.jerseyNumber,
    licenseCode: row.licenseCode,
    availabilityStatus: row.availabilityStatus,
    availabilityNote: row.availabilityNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

@Injectable()
export class PlayersService {
  constructor(private readonly repository: PlayersRepository) {}

  async listByTeam(teamId: string): Promise<PlayerDto[]> {
    const exists = await this.repository.teamExists(teamId);
    if (!exists) {
      throw new NotFoundException('Team not found');
    }

    const rows = await this.repository.listByTeam(teamId);
    return rows.map(toPlayerDto);
  }

  async listMyProfiles(userId: string): Promise<MyPlayerProfileDto[]> {
    const rows = await this.repository.listByUserId(userId);
    return rows.map((row) => ({
      id: row.player.id,
      teamId: row.player.teamId,
      userId: row.player.userId,
      displayName: row.player.displayName,
      jerseyNumber: row.player.jerseyNumber,
      licenseCode: row.player.licenseCode,
      availabilityStatus: row.player.availabilityStatus,
      availabilityNote: row.player.availabilityNote,
      createdAt: row.player.createdAt.toISOString(),
      updatedAt: row.player.updatedAt.toISOString(),
      teamName: row.teamName,
      teamShortName: row.teamShortName,
      tournamentId: row.tournamentId,
      tournamentName: row.tournamentName,
      tournamentSlug: row.tournamentSlug,
      sportCategory: row.sportCategory,
      sportVariant: row.sportVariant,
      goalsOrPoints: row.goalsOrPoints,
      assists: row.assists,
      yellowCards: row.yellowCards,
      redCards: row.redCards,
      activeSuspensionMatchesRemaining: row.activeSuspensionMatchesRemaining,
      upcomingMatches: row.upcomingMatches.map((m) => ({
        matchId: m.matchId,
        round: m.round,
        leg: m.leg,
        opponentName: m.opponentName,
        scheduledAt: m.scheduledAt ? m.scheduledAt.toISOString() : null,
        rsvpStatus: m.rsvpStatus,
        rsvpNote: m.rsvpNote,
      })),
    }));
  }

  private async assertCanManageTeamRoster(
    context: TeamAccessContext,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    if (context.organizationId !== organizationId) {
      throw new NotFoundException('Team not found');
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );

    if (hasRole(memberRole, 'organizer')) {
      return;
    }

    if (hasRole(memberRole, 'captain') && context.captainUserId === userId) {
      return;
    }

    throw new ForbiddenException(
      'Only organizers or the assigned team captain can manage this roster',
    );
  }

  async create(
    teamId: string,
    organizationId: string,
    userId: string,
    input: CreatePlayerInput,
  ): Promise<PlayerDto> {
    const context = await this.repository.findTeamContext(teamId);
    if (!context) {
      throw new NotFoundException('Team not found');
    }

    await this.assertCanManageTeamRoster(context, organizationId, userId);

    const created = await this.repository.create(teamId, input);
    return toPlayerDto(created);
  }

  async update(
    playerId: string,
    organizationId: string,
    userId: string,
    input: UpdatePlayerInput,
  ): Promise<PlayerDto> {
    const context = await this.repository.findPlayerContext(playerId);
    if (!context) {
      throw new NotFoundException('Player not found');
    }

    await this.assertCanManageTeamRoster(context, organizationId, userId);

    const updated = await this.repository.update(playerId, input);
    if (!updated) {
      throw new NotFoundException('Player not found');
    }

    return toPlayerDto(updated);
  }

  async remove(
    playerId: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const context = await this.repository.findPlayerContext(playerId);
    if (!context) {
      throw new NotFoundException('Player not found');
    }

    await this.assertCanManageTeamRoster(context, organizationId, userId);

    const deleted = await this.repository.delete(playerId);
    if (!deleted) {
      throw new NotFoundException('Player not found');
    }
  }
}
