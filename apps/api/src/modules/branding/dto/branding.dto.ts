import { ApiProperty } from '@nestjs/swagger';

export class OrganizationBrandingDto {
  @ApiProperty()
  organizationId: string;

  @ApiProperty({ example: '#4ab18b' })
  primaryColor: string;

  @ApiProperty({ example: '#16201c' })
  primaryForeground: string;

  @ApiProperty({ example: '#f6f2e8' })
  secondaryColor: string;

  @ApiProperty({ example: '#c43d25' })
  accentColor: string;

  @ApiProperty({ example: '#f6f2e8' })
  accentForeground: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  logoMediaId: string | null;

  @ApiProperty({ nullable: true, type: String, example: '/api/media/...' })
  logoUrl: string | null;

  @ApiProperty({ nullable: true, type: String })
  tagline: string | null;

  @ApiProperty({ example: false })
  isCustom: boolean;

  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  updatedAt: string | null;
}
