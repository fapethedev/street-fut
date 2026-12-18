import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  BracketMatchNodeDto,
  BracketRoundDto,
  EloRankingEntryDto,
  StandingEntryDto,
  TopScorerEntryDto,
  TournamentBracketDto,
  TournamentEloRankingsDto,
  TournamentStandingsDto,
  TournamentTopScorersDto,
} from './dto/standings.dto.js';
import {
  StandingsRepository,
  type BracketMatchSqlRow,
  type EloRankingSqlRow,
  type StandingSqlRow,
  type TopScorerSqlRow,
} from './standings.repository.js';

function mapRecentForm(values: string[] | null): Array<'W' | 'D' | 'L'> {
  if (!Array.isArray(values)) return [];
  return values.filter(
    (v): v is 'W' | 'D' | 'L' => v === 'W' || v === 'D' || v === 'L',
  );
}

function toStandingEntryDto(row: StandingSqlRow): StandingEntryDto {
  return {
    position: Number(row.position),
    denseRank: Number(row.dense_rank),
    teamId: row.team_id,
    teamName: row.team_name,
    shortName: row.short_name,
    played: Number(row.played),
    won: Number(row.won),
    drawn: Number(row.drawn),
    lost: Number(row.lost),
    goalsFor: Number(row.goals_for),
    goalsAgainst: Number(row.goals_against),
    goalDifference: Number(row.goal_difference),
    points: Number(row.points),
    h2hPoints: Number(row.h2h_points),
    h2hGoalDifference: Number(row.h2h_goal_difference),
    eloRating: Number(row.elo_rating),
    recentForm: mapRecentForm(row.recent_form),
  };
}

function toTopScorerDto(row: TopScorerSqlRow): TopScorerEntryDto {
  return {
    rank: Number(row.rank),
    playerId: row.player_id,
    displayName: row.display_name,
    jerseyNumber: row.jersey_number !== null ? Number(row.jersey_number) : null,
    teamId: row.team_id,
    teamName: row.team_name,
    goals: Number(row.goals),
    assists: Number(row.assists),
    yellowCards: Number(row.yellow_cards),
    redCards: Number(row.red_cards),
  };
}

function toEloRankingDto(row: EloRankingSqlRow): EloRankingEntryDto {
  return {
    rank: Number(row.rank),
    teamId: row.team_id,
    teamName: row.team_name,
    shortName: row.short_name,
    currentElo: Number(row.current_elo),
    cumulativeDelta: Number(row.cumulative_delta),
    lastDelta: Number(row.last_delta),
    peakElo: Number(row.peak_elo),
    matchesRated: Number(row.matches_rated),
  };
}

function toBracketNodeDto(row: BracketMatchSqlRow): BracketMatchNodeDto {
  return {
    id: row.id,
    round: Number(row.round),
    bracketSlot: row.bracket_slot !== null ? Number(row.bracket_slot) : null,
    status: row.status,
    homeScore: Number(row.home_score),
    awayScore: Number(row.away_score),
    homeTeam: row.home_team_id
      ? {
          id: row.home_team_id,
          name: row.home_team_name ?? '',
          shortName: row.home_team_short_name,
          seed:
            row.home_team_seed !== null ? Number(row.home_team_seed) : null,
        }
      : null,
    awayTeam: row.away_team_id
      ? {
          id: row.away_team_id,
          name: row.away_team_name ?? '',
          shortName: row.away_team_short_name,
          seed:
            row.away_team_seed !== null ? Number(row.away_team_seed) : null,
        }
      : null,
    winnerTeamId: row.winner_team_id,
    nextMatchId: row.next_match_id,
    nextMatchSlot:
      row.next_match_slot === 'HOME' || row.next_match_slot === 'AWAY'
        ? row.next_match_slot
        : null,
  };
}

@Injectable()
export class StandingsService {
  constructor(private readonly repository: StandingsRepository) {}

  async getTournamentStandings(
    tournamentId: string,
  ): Promise<TournamentStandingsDto> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.getTournamentStandings(tournamentId);
    return {
      tournamentId,
      standings: rows.map(toStandingEntryDto),
    };
  }

  async getTopScorers(
    tournamentId: string,
    limit = 20,
  ): Promise<TournamentTopScorersDto> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.getTopScorers(tournamentId, limit);
    return {
      tournamentId,
      scorers: rows.map(toTopScorerDto),
    };
  }

  async getEloRankings(
    tournamentId: string,
  ): Promise<TournamentEloRankingsDto> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.getEloRankings(tournamentId);
    return {
      tournamentId,
      rankings: rows.map(toEloRankingDto),
    };
  }

  async getBracket(tournamentId: string): Promise<TournamentBracketDto> {
    const header = await this.repository.findTournamentHeader(tournamentId);
    if (!header) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.getBracketMatches(tournamentId);
    const byRound = new Map<number, BracketMatchNodeDto[]>();

    for (const row of rows) {
      const node = toBracketNodeDto(row);
      const list = byRound.get(node.round) ?? [];
      list.push(node);
      byRound.set(node.round, list);
    }

    const rounds: BracketRoundDto[] = Array.from(byRound.entries())
      .sort(([a], [b]) => a - b)
      .map(([round, matches]) => ({ round, matches }));

    return {
      tournamentId,
      format: header.format,
      rounds,
    };
  }
}
