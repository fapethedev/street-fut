import { ApiProperty } from '@nestjs/swagger';

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status: 'ok';

  @ApiProperty({ example: 'street-fut-api' })
  service: string;

  @ApiProperty({ example: '2026-12-16T16:30:00.000Z' })
  timestamp: string;
}

export class ReadyResponseDto {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status: 'ok' | 'degraded';

  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  database: 'up' | 'down';

  @ApiProperty({ enum: ['up', 'disabled', 'down'], example: 'up' })
  pgBoss: 'up' | 'disabled' | 'down';

  @ApiProperty({ example: '2026-12-16T16:30:00.000Z' })
  timestamp: string;
}
