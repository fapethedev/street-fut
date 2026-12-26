import { ApiProperty } from '@nestjs/swagger';
import {
  LOCALES,
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  SCORING_MODES,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
  type AppLocale,
  type MatchEventType,
  type MatchStatus,
  type ScoringMode,
  type SportCategory,
  type SportRulesConfig,
  type SportVariant,
  type TournamentFormat,
  type TournamentStatus,
} from '@street-fut/shared';

export class DisciplinaryRulesDto {
  @ApiProperty({ nullable: true, type: Number, example: 3 })
  yellowCardsForSuspension: number | null;

  @ApiProperty({ example: 1 })
  directRedSuspensionMatches: number;

  @ApiProperty({ nullable: true, type: Number, example: null })
  blueCardSuspensionMatches: number | null;

  @ApiProperty({ nullable: true, type: Number, example: null })
  twoMinuteExclusionsForRed: number | null;

  @ApiProperty({ nullable: true, type: Number, example: null })
  personalFoulsLimit: number | null;
}

export class SportRulesConfigDto implements SportRulesConfig {
  @ApiProperty({ enum: SCORING_MODES, example: 'GOALS' })
  scoringMode: ScoringMode;

  @ApiProperty({ example: 2 })
  periodsCount: number;

  @ApiProperty({ nullable: true, type: Number, example: 15 })
  periodDurationMinutes: number | null;

  @ApiProperty({ nullable: true, type: Number, example: null })
  targetScore: number | null;

  @ApiProperty({ nullable: true, type: Number, example: null })
  setsToWin: number | null;

  @ApiProperty({ example: false })
  winByTwo: boolean;

  @ApiProperty({ nullable: true, type: Number, example: null })
  tieBreakTargetScore: number | null;

  @ApiProperty({ example: true })
  allowDraw: boolean;

  @ApiProperty({ example: false })
  hasOvertime: boolean;

  @ApiProperty({ example: true })
  hasShootout: boolean;

  @ApiProperty({ example: 5 })
  startersCount: number;

  @ApiProperty({ example: 3 })
  maxSubstitutes: number;

  @ApiProperty({ example: 3 })
  pointsWin: number;

  @ApiProperty({ example: 1 })
  pointsDraw: number;

  @ApiProperty({ example: 0 })
  pointsLoss: number;

  @ApiProperty({ enum: MATCH_EVENT_TYPES, isArray: true })
  allowedEvents: MatchEventType[];

  @ApiProperty({ type: () => DisciplinaryRulesDto })
  disciplinary: DisciplinaryRulesDto;
}

export class SportPresetDto {
  @ApiProperty({ enum: SPORT_CATEGORIES })
  category: SportCategory;

  @ApiProperty({ enum: SPORT_VARIANTS })
  variant: SportVariant;

  @ApiProperty()
  labelFr: string;

  @ApiProperty()
  labelEn: string;

  @ApiProperty()
  descriptionFr: string;

  @ApiProperty()
  descriptionEn: string;

  @ApiProperty({ type: () => SportRulesConfigDto })
  rules: SportRulesConfigDto;
}

export class TournamentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  seasonId: string | null;

  @ApiProperty({ example: 'Street-Fut Summer Cup' })
  name: string;

  @ApiProperty({ example: 'street-fut-summer-cup' })
  slug: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ example: 'football' })
  sportOrGame: string;

  @ApiProperty({ enum: SPORT_CATEGORIES, example: 'FOOTBALL' })
  sportCategory: SportCategory;

  @ApiProperty({ enum: SPORT_VARIANTS, example: 'football_5v5' })
  sportVariant: SportVariant;

  @ApiProperty({ type: () => SportRulesConfigDto })
  rulesConfig: SportRulesConfigDto;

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
