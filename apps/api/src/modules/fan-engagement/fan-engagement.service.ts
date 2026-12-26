import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CastMvpVoteInput,
  UpsertPredictionInput,
} from '@street-fut/shared';
import { extractPgError } from '../../database/pg-error.util.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type {
  MatchMvpResultsDto,
  MatchPredictionDto,
  MvpVoteResponseDto,
  TournamentPickemLeaderboardDto,
} from './dto/fan-engagement.dto.js';
import {
  FanEngagementRepository,
  type MatchPredictionRow,
} from './fan-engagement.repository.js';
import { evaluateMvpVotingWindow } from './mvp-window.util.js';

function toPredictionDto(row: MatchPredictionRow): MatchPredictionDto {
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    matchId: row.matchId,
    userId: row.userId,
    predictedHomeScore: row.predictedHomeScore,
    predictedAwayScore: row.predictedAwayScore,
    pointsAwarded: row.pointsAwarded,
    scoredAt: row.scoredAt ? row.scoredAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class FanEngagementService {
  constructor(
    private readonly repository: FanEngagementRepository,
    private readonly realtimeService: RealtimeService,
  ) {}

  async upsertPrediction(
    matchId: string,
    userId: string,
    input: UpsertPredictionInput,
  ): Promise<MatchPredictionDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.status !== 'SCHEDULED') {
      throw new ConflictException(
        `Predictions are locked once match status is "${match.status}"`,
      );
    }

    const row = await this.repository.upsertPrediction({
      tournamentId: match.tournamentId,
      matchId: match.id,
      userId,
      predictedHomeScore: input.predictedHomeScore,
      predictedAwayScore: input.predictedAwayScore,
    });
    return toPredictionDto(row);
  }

  async listMyPredictions(
    tournamentId: string,
    userId: string,
  ): Promise<MatchPredictionDto[]> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listUserPredictions(
      tournamentId,
      userId,
    );
    return rows.map(toPredictionDto);
  }

  async scoreMatchPredictions(
    matchId: string,
    actualHomeScore: number,
    actualAwayScore: number,
  ): Promise<void> {
    await this.repository.scorePredictionsForMatch(
      matchId,
      actualHomeScore,
      actualAwayScore,
    );
  }

  async getPickemLeaderboard(
    tournamentId: string,
  ): Promise<TournamentPickemLeaderboardDto> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.getPickemLeaderboard(tournamentId);
    return {
      tournamentId,
      leaderboard: rows.map((r) => ({
        rank: r.rank,
        denseRank: r.dense_rank,
        userId: r.user_id,
        userName: r.user_name,
        totalPoints: r.total_points,
        exactHits: r.exact_hits,
        outcomeHits: r.outcome_hits,
        totalPredictions: r.total_predictions,
        scoredPredictions: r.scored_predictions,
      })),
    };
  }

  async castMvpVote(
    matchId: string,
    userId: string | null,
    fallbackClientIp: string | null,
    input: CastMvpVoteInput,
  ): Promise<MvpVoteResponseDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match) {
      throw new NotFoundException('Match not found');
    }

    const windowState = evaluateMvpVotingWindow({
      status: match.status,
      startedAt: match.startedAt,
      finishedAt: match.finishedAt,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      periodScores: match.periodScores,
      rulesConfig: match.rulesConfig,
    });

    if (!windowState.open) {
      throw new ConflictException(
        `MVP voting is currently closed (${windowState.reason})`,
      );
    }

    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );
    const belongs = await this.repository.isPlayerInMatchTeams(
      input.playerId,
      teamIds,
    );
    if (!belongs) {
      throw new BadRequestException(
        'Selected MVP player does not belong to either team in this match',
      );
    }

    const fingerprint = userId
      ? null
      : createHash('sha256')
          .update(
            `mvp:${match.id}:${input.voterFingerprint ?? fallbackClientIp ?? 'anon'}`,
          )
          .digest('hex');

    try {
      await this.repository.insertMvpVote({
        tournamentId: match.tournamentId,
        matchId: match.id,
        playerId: input.playerId,
        voterUserId: userId,
        voterFingerprint: fingerprint,
      });
    } catch (error) {
      if (extractPgError(error)?.code === '23505') {
        throw new ConflictException(
          'You have already voted for MVP on this match',
        );
      }
      throw error;
    }

    await this.realtimeService.publish({
      type: 'match.mvp_voted',
      tournamentId: match.tournamentId,
      matchId: match.id,
      updatedAt: new Date().toISOString(),
    });

    return {
      recorded: true,
      matchId: match.id,
      playerId: input.playerId,
    };
  }

  async getMvpResults(matchId: string): Promise<MatchMvpResultsDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match) {
      throw new NotFoundException('Match not found');
    }

    const windowState = evaluateMvpVotingWindow({
      status: match.status,
      startedAt: match.startedAt,
      finishedAt: match.finishedAt,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      periodScores: match.periodScores,
      rulesConfig: match.rulesConfig,
    });

    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );
    const rows = await this.repository.getMvpCandidates(match.id, teamIds);
    const totalVotes = rows.reduce((sum, r) => sum + r.votes, 0);

    const candidates = rows.map((r) => ({
      rank: r.rank,
      playerId: r.player_id,
      displayName: r.display_name,
      jerseyNumber: r.jersey_number,
      teamId: r.team_id,
      teamName: r.team_name,
      votes: r.votes,
      percentage:
        totalVotes > 0 ? Math.round((r.votes / totalVotes) * 1000) / 10 : 0,
    }));

    const top = candidates[0] ?? null;
    const winner = top && top.votes > 0 ? top : null;

    return {
      matchId: match.id,
      votingOpen: windowState.open,
      windowReason: windowState.reason,
      opensInMinutes: windowState.opensInMinutes,
      totalVotes,
      candidates,
      winner,
    };
  }
}
