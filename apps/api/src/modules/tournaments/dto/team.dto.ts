import { ApiProperty } from '@nestjs/swagger';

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
