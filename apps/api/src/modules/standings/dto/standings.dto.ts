import { ApiProperty } from '@nestjs/swagger';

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
