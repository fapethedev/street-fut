import { ApiProperty } from '@nestjs/swagger';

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
