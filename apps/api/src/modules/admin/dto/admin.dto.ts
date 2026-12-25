import { ApiProperty } from '@nestjs/swagger';

export class AdminQueueStatDto {
  @ApiProperty({ example: 'document.generate-pdf' })
  name: string;

  @ApiProperty({ example: 'completed' })
  state: string;

  @ApiProperty({ example: 12 })
  count: number;
}

export class AdminOverviewDto {
  @ApiProperty({ example: 4 })
  organizationsCount: number;

  @ApiProperty({ example: 28 })
  usersCount: number;

  @ApiProperty({ example: 9 })
  tournamentsCount: number;

  @ApiProperty({ example: 64 })
  matchesCount: number;

  @ApiProperty({ example: 2 })
  liveMatchesCount: number;

  @ApiProperty({ example: 15 })
  mediaAssetsCount: number;

  @ApiProperty({ type: () => [AdminQueueStatDto] })
  jobQueues: AdminQueueStatDto[];
}
