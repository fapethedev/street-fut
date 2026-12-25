import { ApiProperty } from '@nestjs/swagger';
import {
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
  TOURNAMENT_FORMATS,
  type MatchEventType,
  type MatchStatus,
  type PeriodScore,
  type SportCategory,
  type SportVariant,
  type TournamentFormat,
} from '@street-fut/shared';
import { SportRulesConfigDto } from '../../tournaments/dto/tournament.dto.js';

export class PeriodScoreDto implements PeriodScore {
  @ApiProperty({ example: 1 })
  period: number;

  @ApiProperty({ example: 21 })
  home: number;

  @ApiProperty({ example: 18 })
  away: number;

  @ApiProperty({ example: true })
  completed: boolean;
}

export class MatchDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  homeTeamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  awayTeamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  winnerTeamId: string | null;

  @ApiProperty({ nullable: true, type: String })
  refereeUserId: string | null;

  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ example: 1 })
  leg: number;

  @ApiProperty({ nullable: true, type: Number })
  bracketSlot: number | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  nextMatchId: string | null;

  @ApiProperty({ nullable: true, enum: ['HOME', 'AWAY'], type: String })
  nextMatchSlot: 'HOME' | 'AWAY' | null;

  @ApiProperty({ enum: MATCH_STATUSES, example: 'SCHEDULED' })
  status: MatchStatus;

  @ApiProperty({ example: 0 })
  homeScore: number;

  @ApiProperty({ example: 0 })
  awayScore: number;

  @ApiProperty({ type: () => [PeriodScoreDto] })
  periodScores: PeriodScoreDto[];

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  scheduledAt: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  startedAt: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  finishedAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class MatchEventDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ format: 'uuid' })
  clientEventId: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  teamId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  playerId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  assistPlayerId: string | null;

  @ApiProperty()
  refereeUserId: string;

  @ApiProperty({ enum: MATCH_EVENT_TYPES, example: 'GOAL' })
  type: MatchEventType;

  @ApiProperty({ nullable: true, type: Number, example: 23 })
  minute: number | null;

  @ApiProperty({ type: Object })
  payload: Record<string, unknown>;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  voidedAt: string | null;

  @ApiProperty({ format: 'date-time' })
  occurredAt: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class MatchPlayerSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true, type: Number })
  jerseyNumber: number | null;
}

export class MatchTeamSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true, type: String })
  shortName: string | null;

  @ApiProperty({ type: () => [MatchPlayerSummaryDto] })
  players: MatchPlayerSummaryDto[];
}

export class MatchDetailDto extends MatchDto {
  @ApiProperty()
  tournamentName: string;

  @ApiProperty()
  tournamentSlug: string;

  @ApiProperty({ enum: TOURNAMENT_FORMATS, example: 'LEAGUE' })
  tournamentFormat: TournamentFormat;

  @ApiProperty({ enum: SPORT_CATEGORIES, example: 'FOOTBALL' })
  sportCategory: SportCategory;

  @ApiProperty({ enum: SPORT_VARIANTS, example: 'football_5v5' })
  sportVariant: SportVariant;

  @ApiProperty({ type: () => SportRulesConfigDto })
  rulesConfig: SportRulesConfigDto;

  @ApiProperty({ nullable: true, type: String })
  refereeName: string | null;

  @ApiProperty({ nullable: true, type: () => MatchTeamSummaryDto })
  homeTeam: MatchTeamSummaryDto | null;

  @ApiProperty({ nullable: true, type: () => MatchTeamSummaryDto })
  awayTeam: MatchTeamSummaryDto | null;

  @ApiProperty({ type: () => [MatchEventDto] })
  events: MatchEventDto[];
}

export class RecordEventResponseDto {
  @ApiProperty({ type: () => MatchEventDto })
  event: MatchEventDto;

  @ApiProperty({ type: () => MatchDto })
  match: MatchDto;

  @ApiProperty({ example: false })
  deduplicated: boolean;
}

export class FinishMatchResponseDto {
  @ApiProperty({ type: () => MatchDto })
  match: MatchDto;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  promotedToMatchId: string | null;

  @ApiProperty({ nullable: true, type: Number })
  homeEloDelta: number | null;

  @ApiProperty({ nullable: true, type: Number })
  awayEloDelta: number | null;
}

export class AuditLogDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ nullable: true, type: String })
  organizationId: string | null;

  @ApiProperty({ nullable: true, type: String })
  actorUserId: string | null;

  @ApiProperty({ example: 'match' })
  entityType: string;

  @ApiProperty({ format: 'uuid' })
  entityId: string;

  @ApiProperty({ example: 'MATCH_POST_CLOSURE_CORRECTION' })
  action: string;

  @ApiProperty({ nullable: true, type: Object })
  beforeState: Record<string, unknown> | null;

  @ApiProperty({ nullable: true, type: Object })
  afterState: Record<string, unknown> | null;

  @ApiProperty({ nullable: true, type: String })
  reason: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class AssignedMatchSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ example: 'Street Cup 2026' })
  tournamentName: string;

  @ApiProperty({ example: 'street-cup-2026' })
  tournamentSlug: string;

  @ApiProperty({ enum: SPORT_CATEGORIES, example: 'FOOTBALL' })
  sportCategory: SportCategory;

  @ApiProperty({ enum: SPORT_VARIANTS, example: 'football_5v5' })
  sportVariant: SportVariant;

  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ example: 1 })
  leg: number;

  @ApiProperty({ enum: MATCH_STATUSES, example: 'SCHEDULED' })
  status: MatchStatus;

  @ApiProperty({ nullable: true, type: String })
  homeTeamName: string | null;

  @ApiProperty({ nullable: true, type: String })
  homeTeamShortName: string | null;

  @ApiProperty({ nullable: true, type: String })
  awayTeamName: string | null;

  @ApiProperty({ nullable: true, type: String })
  awayTeamShortName: string | null;

  @ApiProperty({ example: 0 })
  homeScore: number;

  @ApiProperty({ example: 0 })
  awayScore: number;

  @ApiProperty({ nullable: true, type: String })
  refereeUserId: string | null;

  @ApiProperty({ example: true })
  assignedDirectly: boolean;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  scheduledAt: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  startedAt: string | null;
}
