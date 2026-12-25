import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  UpdatePlayerAvailabilityInput,
  UpsertMatchLineupInput,
  UpsertRsvpInput,
} from '@street-fut/shared';
import type {
  MatchLineupsResponseDto,
  MatchRsvpDto,
  PlayerAvailabilityResponseDto,
} from './dto/rsvp.dto.js';
import { RsvpRepository } from './rsvp.repository.js';

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

@Injectable()
export class RsvpService {
  constructor(private readonly repository: RsvpRepository) {}

  async getMatchLineups(matchId: string): Promise<MatchLineupsResponseDto> {
    const context = await this.repository.findMatchContext(matchId);
    if (!context) {
      throw new NotFoundException('Match not found');
    }

    const bundle = await this.repository.getMatchLineupsBundle(context);
    return {
      matchId: context.matchId,
      startersCount: context.rulesConfig.startersCount,
      maxSubstitutes: context.rulesConfig.maxSubstitutes,
      homeTeam: bundle.homeTeam,
      awayTeam: bundle.awayTeam,
    };
  }

  async upsertRsvp(
    matchId: string,
    organizationId: string,
    userId: string,
    input: UpsertRsvpInput,
  ): Promise<MatchRsvpDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match || match.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    if (match.status !== 'SCHEDULED') {
      throw new ConflictException(
        'RSVP can only be updated while the match is SCHEDULED',
      );
    }

    const participatingTeams = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );

    const player = input.playerId
      ? await this.repository.findPlayerContext(input.playerId)
      : await this.repository.findPlayerForUserInMatch(
          userId,
          participatingTeams,
        );

    if (!player || !participatingTeams.includes(player.teamId)) {
      throw new NotFoundException(
        'Player not found on either participating team for this match',
      );
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizer = hasRole(memberRole, 'organizer');
    const isCaptainOfTeam =
      hasRole(memberRole, 'captain') && player.captainUserId === userId;
    const isSelf = player.userId === userId;

    if (!isOrganizer && !isCaptainOfTeam && !isSelf) {
      throw new ForbiddenException(
        'Only the player, their team captain, or an organizer can update this RSVP',
      );
    }

    const saved = await this.repository.upsertRsvp(
      matchId,
      player.playerId,
      input.status,
      input.note ?? null,
    );

    return {
      id: saved.id,
      matchId: saved.matchId,
      playerId: saved.playerId,
      status: saved.status,
      note: saved.note,
      respondedAt: saved.respondedAt.toISOString(),
    };
  }

  async updatePlayerAvailability(
    playerId: string,
    organizationId: string,
    userId: string,
    input: UpdatePlayerAvailabilityInput,
  ): Promise<PlayerAvailabilityResponseDto> {
    const player = await this.repository.findPlayerContext(playerId);
    if (!player || player.organizationId !== organizationId) {
      throw new NotFoundException('Player not found');
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizer = hasRole(memberRole, 'organizer');
    const isCaptainOfTeam =
      hasRole(memberRole, 'captain') && player.captainUserId === userId;
    const isSelf = player.userId === userId;

    if (!isOrganizer && !isCaptainOfTeam && !isSelf) {
      throw new ForbiddenException(
        'Only the player, their team captain, or an organizer can update player availability',
      );
    }

    // Only the disciplinary engine or an organizer can set/clear SUSPENDED
    if (
      !isOrganizer &&
      (player.availabilityStatus === 'SUSPENDED' || input.status === 'SUSPENDED')
    ) {
      throw new ForbiddenException(
        'Only organizers or the automatic disciplinary engine can manage SUSPENDED status',
      );
    }

    const updated = await this.repository.updatePlayerAvailability(
      playerId,
      input.status,
      input.note ?? null,
    );
    if (!updated) {
      throw new NotFoundException('Player not found');
    }

    return {
      playerId: updated.playerId,
      availabilityStatus: updated.availabilityStatus,
      availabilityNote: updated.availabilityNote,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async upsertLineup(
    matchId: string,
    organizationId: string,
    userId: string,
    input: UpsertMatchLineupInput,
  ): Promise<MatchLineupsResponseDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match || match.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    if (match.status === 'FINISHED' || match.status === 'DISPUTED') {
      throw new ConflictException(
        'Lineup cannot be modified after match closure',
      );
    }

    if (input.teamId !== match.homeTeamId && input.teamId !== match.awayTeamId) {
      throw new BadRequestException(
        'teamId must belong to this match (homeTeamId or awayTeamId)',
      );
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizer = hasRole(memberRole, 'organizer');
    if (!isOrganizer) {
      const captainUserId = await this.repository.getTeamCaptain(input.teamId);
      if (!hasRole(memberRole, 'captain') || captainUserId !== userId) {
        throw new ForbiddenException(
          'Only organizers or the assigned team captain can save this lineup',
        );
      }
    }

    // Deduplicate player IDs
    const seen = new Set<string>();
    for (const entry of input.entries) {
      if (seen.has(entry.playerId)) {
        throw new BadRequestException(
          `Duplicate playerId "${entry.playerId}" in lineup submission`,
        );
      }
      seen.add(entry.playerId);
    }

    const starters = input.entries.filter((e) => e.role === 'STARTER').length;
    const subs = input.entries.filter((e) => e.role === 'SUBSTITUTE').length;

    if (starters > match.rulesConfig.startersCount) {
      throw new BadRequestException(
        `Too many starters (${starters}); maximum allowed for this sport is ${match.rulesConfig.startersCount}`,
      );
    }
    if (subs > match.rulesConfig.maxSubstitutes) {
      throw new BadRequestException(
        `Too many substitutes (${subs}); maximum allowed for this sport is ${match.rulesConfig.maxSubstitutes}`,
      );
    }

    const teamRoster = await this.repository.getTeamPlayersWithSuspensionState(
      input.teamId,
    );
    const rosterMap = new Map(teamRoster.map((p) => [p.id, p]));

    for (const entry of input.entries) {
      const player = rosterMap.get(entry.playerId);
      if (!player) {
        throw new BadRequestException(
          `Player "${entry.playerId}" does not belong to team "${input.teamId}"`,
        );
      }
      if (player.isSuspended) {
        throw new ConflictException(
          `Player "${player.displayName}" is currently SUSPENDED and cannot be selected on the match lineup`,
        );
      }
    }

    await this.repository.replaceTeamLineup(
      matchId,
      input.teamId,
      input.entries,
      userId,
    );

    return this.getMatchLineups(matchId);
  }
}
