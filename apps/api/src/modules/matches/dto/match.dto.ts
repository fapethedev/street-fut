import { ApiProperty } from '@nestjs/swagger';
import {
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  type MatchEventType,
  type MatchStatus,
} from '@street-fut/shared';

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

export class MatchDetailDto extends MatchDto {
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
