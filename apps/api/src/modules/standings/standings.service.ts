import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  StandingEntryDto,
  TournamentStandingsDto,
} from './dto/standings.dto.js';
import {
  StandingsRepository,
  type StandingSqlRow,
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
}
