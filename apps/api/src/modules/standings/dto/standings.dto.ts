import { ApiProperty } from '@nestjs/swagger';
import {
  MATCH_STATUSES,
  TOURNAMENT_FORMATS,
  type MatchStatus,
  type TournamentFormat,
} from '@street-fut/shared';

export class StandingEntryDto {
  @ApiProperty({ example: 1 })
  position: number;

  @ApiProperty({ example: 1 })
  denseRank: number;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Street Paris' })
  teamName: string;

  @ApiProperty({ nullable: true, type: String, example: 'FSP' })
  shortName: string | null;

  @ApiProperty({ example: 5 })
  played: number;

  @ApiProperty({ example: 4 })
  won: number;

  @ApiProperty({ example: 1 })
  drawn: number;

  @ApiProperty({ example: 0 })
  lost: number;

  @ApiProperty({ example: 12 })
  goalsFor: number;

  @ApiProperty({ example: 4 })
  goalsAgainst: number;

  @ApiProperty({ example: 8 })
  goalDifference: number;

  @ApiProperty({ example: 13 })
  points: number;

  @ApiProperty({
    example: 3,
    description: 'Head-to-head points against teams tied on total points',
  })
  h2hPoints: number;

  @ApiProperty({
    example: 2,
    description:
      'Head-to-head goal difference against teams tied on total points',
  })
  h2hGoalDifference: number;

  @ApiProperty({ example: 1048 })
  eloRating: number;

  @ApiProperty({
    type: [String],
    enum: ['W', 'D', 'L'],
    example: ['W', 'W', 'D', 'W', 'W'],
    description: 'Up to 5 most recent finished match outcomes (newest first)',
  })
  recentForm: Array<'W' | 'D' | 'L'>;
}

export class TournamentStandingsDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ type: () => [StandingEntryDto] })
  standings: StandingEntryDto[];
}

export class TopScorerEntryDto {
  @ApiProperty({ example: 1 })
  rank: number;

  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ example: 'Kylian Dupont' })
  displayName: string;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  jerseyNumber: number | null;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Street Paris' })
  teamName: string;

  @ApiProperty({ example: 7 })
  goals: number;

  @ApiProperty({ example: 3 })
  assists: number;

  @ApiProperty({ example: 1 })
  yellowCards: number;

  @ApiProperty({ example: 0 })
  redCards: number;
}

export class TournamentTopScorersDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ type: () => [TopScorerEntryDto] })
  scorers: TopScorerEntryDto[];
}

export class EloRankingEntryDto {
  @ApiProperty({ example: 1 })
  rank: number;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Street Paris' })
  teamName: string;

  @ApiProperty({ nullable: true, type: String })
  shortName: string | null;

  @ApiProperty({ example: 1048 })
  currentElo: number;

  @ApiProperty({ example: 48 })
  cumulativeDelta: number;

  @ApiProperty({ example: 16 })
  lastDelta: number;

  @ApiProperty({ example: 1048 })
  peakElo: number;

  @ApiProperty({ example: 3 })
  matchesRated: number;
}

export class TournamentEloRankingsDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ type: () => [EloRankingEntryDto] })
  rankings: EloRankingEntryDto[];
}

export class BracketTeamSlotDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'FC Street Paris' })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  shortName: string | null;

  @ApiProperty({ nullable: true, type: Number })
  seed: number | null;
}

export class BracketMatchNodeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ nullable: true, type: Number, example: 1 })
  bracketSlot: number | null;

  @ApiProperty({ enum: MATCH_STATUSES })
  status: MatchStatus;

  @ApiProperty({ example: 2 })
  homeScore: number;

  @ApiProperty({ example: 1 })
  awayScore: number;

  @ApiProperty({ nullable: true, type: () => BracketTeamSlotDto })
  homeTeam: BracketTeamSlotDto | null;

  @ApiProperty({ nullable: true, type: () => BracketTeamSlotDto })
  awayTeam: BracketTeamSlotDto | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  winnerTeamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  nextMatchId: string | null;

  @ApiProperty({ nullable: true, enum: ['HOME', 'AWAY'], type: String })
  nextMatchSlot: 'HOME' | 'AWAY' | null;
}

export class BracketRoundDto {
  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ type: () => [BracketMatchNodeDto] })
  matches: BracketMatchNodeDto[];
}

export class TournamentBracketDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ enum: TOURNAMENT_FORMATS })
  format: TournamentFormat;

  @ApiProperty({ type: () => [BracketRoundDto] })
  rounds: BracketRoundDto[];
}
