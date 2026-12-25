import { ApiProperty } from '@nestjs/swagger';
import {
  PLAYER_AVAILABILITY_STATUSES,
  RSVP_STATUSES,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
  type PlayerAvailabilityStatus,
  type RsvpStatus,
  type SportCategory,
  type SportVariant,
} from '@street-fut/shared';

export class PlayerDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  teamId: string;

  @ApiProperty({ nullable: true, type: String })
  userId: string | null;

  @ApiProperty({ example: 'Kylian Dupont' })
  displayName: string;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  jerseyNumber: number | null;

  @ApiProperty({ nullable: true, type: String, example: 'LIC-2026-0042' })
  licenseCode: string | null;

  @ApiProperty({ enum: PLAYER_AVAILABILITY_STATUSES, example: 'AVAILABLE' })
  availabilityStatus: PlayerAvailabilityStatus;

  @ApiProperty({ nullable: true, type: String })
  availabilityNote: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class PlayerUpcomingMatchDto {
  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ example: 1 })
  round: number;

  @ApiProperty({ example: 1 })
  leg: number;

  @ApiProperty({ example: 'AS Bastille' })
  opponentName: string;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  scheduledAt: string | null;

  @ApiProperty({ enum: RSVP_STATUSES, example: 'PENDING' })
  rsvpStatus: RsvpStatus;

  @ApiProperty({ nullable: true, type: String })
  rsvpNote: string | null;
}

export class MyPlayerProfileDto extends PlayerDto {
  @ApiProperty({ example: 'FC Belleville' })
  teamName: string;

  @ApiProperty({ nullable: true, type: String, example: 'BEL' })
  teamShortName: string | null;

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

  @ApiProperty({ example: 4 })
  goalsOrPoints: number;

  @ApiProperty({ example: 2 })
  assists: number;

  @ApiProperty({ example: 1 })
  yellowCards: number;

  @ApiProperty({ example: 0 })
  redCards: number;

  @ApiProperty({ example: 0 })
  activeSuspensionMatchesRemaining: number;

  @ApiProperty({ type: () => [PlayerUpcomingMatchDto] })
  upcomingMatches: PlayerUpcomingMatchDto[];
}
