import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SPONSOR_TIERS, type SponsorTier } from '@street-fut/shared';

export class SponsorDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  organizationId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  tournamentId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: SPONSOR_TIERS })
  tier!: SponsorTier;

  @ApiPropertyOptional({ type: String, nullable: true })
  websiteUrl!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  logoMediaId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  logoUrl!: string | null;

  @ApiProperty()
  displayOrder!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}
