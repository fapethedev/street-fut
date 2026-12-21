import { ApiProperty } from '@nestjs/swagger';
import {
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
  type SportCategory,
  type SportVariant,
} from '@street-fut/shared';

export class TeamDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  tournamentId: string;

  @ApiProperty({ nullable: true, type: String })
  captainUserId: string | null;

  @ApiProperty({ example: 'FC Street Paris' })
  name: string;

  @ApiProperty({ nullable: true, type: String, example: 'FSP' })
  shortName: string | null;

  @ApiProperty({ nullable: true, type: Number, example: 1 })
  seed: number | null;

  @ApiProperty({ example: 1000 })
  eloRating: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

export class MyTeamSummaryDto extends TeamDto {
  @ApiProperty({ example: 'Street Cup 2026' })
  tournamentName: string;

  @ApiProperty({ example: 'street-cup-2026' })
  tournamentSlug: string;

  @ApiProperty({ enum: SPORT_CATEGORIES, example: 'FOOTBALL' })
  sportCategory: SportCategory;

  @ApiProperty({ enum: SPORT_VARIANTS, example: 'football_5v5' })
  sportVariant: SportVariant;

  @ApiProperty({ example: 8 })
  playersCount: number;
}
