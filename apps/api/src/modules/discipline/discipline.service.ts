import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateSuspensionOverrideInput } from '@street-fut/shared';
import type {
  EvaluateDisciplineResponseDto,
  MatchAbsencesResponseDto,
  SuspensionDto,
} from './dto/discipline.dto.js';
import { DisciplineRepository } from './discipline.repository.js';

@Injectable()
export class DisciplineService {
  constructor(private readonly repository: DisciplineRepository) {}

  async listSuspensions(tournamentId: string): Promise<SuspensionDto[]> {
    const rows =
      await this.repository.listSuspensionsByTournament(tournamentId);
    return rows.map((row) => ({
      id: row.id,
      tournamentId: row.tournamentId,
      playerId: row.playerId,
      playerName: row.playerName,
      jerseyNumber: row.jerseyNumber,
      teamId: row.teamId,
      teamName: row.teamName,
      sourceMatchId: row.sourceMatchId,
      reason: row.reason,
      matchesTotal: row.matchesTotal,
      matchesServed: row.matchesServed,
      active: row.active,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    }));
  }

  async getMatchAbsences(matchId: string): Promise<MatchAbsencesResponseDto> {
    const result = await this.repository.getMatchAbsences(matchId);
    if (!result) {
      throw new NotFoundException('Match not found');
    }
    return {
      matchId,
      homeAbsences: result.homeAbsences,
      awayAbsences: result.awayAbsences,
    };
  }

  async evaluateMatch(
    matchId: string,
    organizationId?: string,
  ): Promise<EvaluateDisciplineResponseDto> {
    const ctx = await this.repository.findMatchContext(matchId);
    if (!ctx || (organizationId && ctx.organizationId !== organizationId)) {
      throw new NotFoundException('Match not found');
    }
    const result = await this.repository.evaluateMatchTransactionally(matchId);
    return {
      matchId,
      ...result,
    };
  }

  async createManualSuspension(
    tournamentId: string,
    organizationId: string,
    actorUserId: string,
    input: CreateSuspensionOverrideInput,
  ): Promise<{ id: string }> {
    const owns = await this.repository.tournamentBelongsToOrg(
      tournamentId,
      organizationId,
    );
    if (!owns) {
      throw new NotFoundException('Tournament not found');
    }

    const id = await this.repository.createManualSuspension({
      tournamentId,
      organizationId,
      actorUserId,
      playerId: input.playerId,
      matchesTotal: input.matchesTotal,
      reason: input.reason,
      sourceMatchId: input.sourceMatchId ?? null,
    });
    if (!id) {
      throw new NotFoundException('Player not found in this tournament');
    }
    return { id };
  }

  async liftSuspension(
    suspensionId: string,
    organizationId: string,
    actorUserId: string,
    reason: string,
  ): Promise<{ lifted: boolean }> {
    const ok = await this.repository.liftSuspension(
      suspensionId,
      organizationId,
      actorUserId,
      reason,
    );
    if (!ok) {
      throw new NotFoundException('Suspension not found');
    }
    return { lifted: true };
  }
}
