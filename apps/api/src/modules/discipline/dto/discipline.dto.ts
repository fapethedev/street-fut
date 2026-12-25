import { ApiProperty } from '@nestjs/swagger';
import {
  PLAYER_AVAILABILITY_STATUSES,
  type PlayerAvailabilityStatus,
} from '@street-fut/shared';

export class SuspensionDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ example: 'Karim Benali' })
  playerName: string;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  jerseyNumber: number | null;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Belleville' })
  teamName: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  sourceMatchId: string | null;

  @ApiProperty({ example: 'DIRECT_RED_CARD' })
  reason: string;

  @ApiProperty({ example: 1 })
  matchesTotal: number;

  @ApiProperty({ example: 0 })
  matchesServed: number;

  @ApiProperty({ example: true })
  active: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  resolvedAt: string | null;
}

export class MatchAbsencePlayerDto {
  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Belleville' })
  teamName: string;

  @ApiProperty({ example: 'Karim Benali' })
  displayName: string;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  jerseyNumber: number | null;

  @ApiProperty({ enum: PLAYER_AVAILABILITY_STATUSES, example: 'SUSPENDED' })
  status: PlayerAvailabilityStatus;

  @ApiProperty({ nullable: true, type: String })
  reason: string | null;

  @ApiProperty({ example: 1 })
  suspensionMatchesRemaining: number;
}

export class MatchAbsencesResponseDto {
  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ type: () => [MatchAbsencePlayerDto] })
  homeAbsences: MatchAbsencePlayerDto[];

  @ApiProperty({ type: () => [MatchAbsencePlayerDto] })
  awayAbsences: MatchAbsencePlayerDto[];
}

export class EvaluateDisciplineResponseDto {
  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ example: 1 })
  createdSuspensions: number;

  @ApiProperty({ example: 0 })
  advancedSuspensions: number;

  @ApiProperty({ example: false })
  alreadyEvaluated: boolean;
}
