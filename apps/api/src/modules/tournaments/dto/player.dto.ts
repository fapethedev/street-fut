import { ApiProperty } from '@nestjs/swagger';
import {
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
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

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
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
}
