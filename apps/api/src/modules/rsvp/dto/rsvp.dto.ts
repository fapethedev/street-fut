import { ApiProperty } from '@nestjs/swagger';
import {
  LINEUP_ROLES,
  PLAYER_AVAILABILITY_STATUSES,
  RSVP_STATUSES,
  type LineupRole,
  type PlayerAvailabilityStatus,
  type RsvpStatus,
} from '@street-fut/shared';

export class MatchRsvpDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ enum: RSVP_STATUSES, example: 'CONFIRMED' })
  status: RsvpStatus;

  @ApiProperty({ nullable: true, type: String })
  note: string | null;

  @ApiProperty({ format: 'date-time' })
  respondedAt: string;
}

export class LineupPlayerDto {
  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'Karim Benali' })
  displayName: string;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  jerseyNumber: number | null;

  @ApiProperty({ enum: PLAYER_AVAILABILITY_STATUSES, example: 'AVAILABLE' })
  availabilityStatus: PlayerAvailabilityStatus;

  @ApiProperty({ nullable: true, type: String })
  availabilityNote: string | null;

  @ApiProperty({ enum: RSVP_STATUSES, example: 'CONFIRMED' })
  rsvpStatus: RsvpStatus;

  @ApiProperty({ nullable: true, enum: LINEUP_ROLES, type: String })
  lineupRole: LineupRole | null;

  @ApiProperty({ example: false })
  isSuspended: boolean;

  @ApiProperty({ example: 0 })
  suspensionMatchesRemaining: number;
}

export class TeamLineupDto {
  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ example: 'FC Belleville' })
  teamName: string;

  @ApiProperty({ type: () => [LineupPlayerDto] })
  players: LineupPlayerDto[];
}

export class MatchLineupsResponseDto {
  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ example: 5 })
  startersCount: number;

  @ApiProperty({ example: 3 })
  maxSubstitutes: number;

  @ApiProperty({ nullable: true, type: () => TeamLineupDto })
  homeTeam: TeamLineupDto | null;

  @ApiProperty({ nullable: true, type: () => TeamLineupDto })
  awayTeam: TeamLineupDto | null;
}

export class PlayerAvailabilityResponseDto {
  @ApiProperty({ format: 'uuid' })
  playerId: string;

  @ApiProperty({ enum: PLAYER_AVAILABILITY_STATUSES, example: 'INJURED' })
  availabilityStatus: PlayerAvailabilityStatus;

  @ApiProperty({ nullable: true, type: String })
  availabilityNote: string | null;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
