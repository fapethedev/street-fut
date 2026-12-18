import { ApiProperty } from '@nestjs/swagger';
import {
  LOCALES,
  MATCH_STATUSES,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
  type AppLocale,
  type MatchStatus,
  type TournamentFormat,
  type TournamentStatus,
} from '@street-fut/shared';

export class TournamentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ example: 'Street-Fut Summer Cup' })
  name: string;

  @ApiProperty({ example: 'street-fut-summer-cup' })
  slug: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ example: 'football' })
  sportOrGame: string;

  @ApiProperty({ enum: TOURNAMENT_FORMATS, example: 'LEAGUE' })
  format: TournamentFormat;

  @ApiProperty({ enum: TOURNAMENT_STATUSES, example: 'DRAFT' })
  status: TournamentStatus;

  @ApiProperty({ enum: LOCALES, example: 'fr' })
  defaultLocale: AppLocale;

  @ApiProperty({ example: false })
  isDoubleRoundRobin: boolean;

  @ApiProperty({ example: 3 })
  pointsWin: number;

  @ApiProperty({ example: 1 })
  pointsDraw: number;

  @ApiProperty({ example: 0 })
  pointsLoss: number;

  @ApiProperty({ example: 32 })
  eloKFactor: number;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  startsAt: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  endsAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class TournamentDetailDto extends TournamentDto {
  @ApiProperty({ example: 8 })
  teamsCount: number;

  @ApiProperty({ example: 28 })
  matchesCount: number;
}

export class PaginatedTournamentsDto {
  @ApiProperty({ type: () => [TournamentDto] })
  items: TournamentDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 1 })
  total: number;
}

export class GeneratedMatchSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ example: 1 })
  leg: number;

  @ApiProperty({ nullable: true, type: Number })
  bracketSlot: number | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  homeTeamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  awayTeamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  nextMatchId: string | null;

  @ApiProperty({ nullable: true, enum: ['HOME', 'AWAY'], type: String })
  nextMatchSlot: 'HOME' | 'AWAY' | null;

  @ApiProperty({ enum: MATCH_STATUSES, example: 'SCHEDULED' })
  status: MatchStatus;
}

export class GenerateScheduleResponseDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ enum: TOURNAMENT_FORMATS })
  format: TournamentFormat;

  @ApiProperty({ example: 12 })
  matchesCreated: number;

  @ApiProperty({ type: () => [GeneratedMatchSummaryDto] })
  matches: GeneratedMatchSummaryDto[];
}
