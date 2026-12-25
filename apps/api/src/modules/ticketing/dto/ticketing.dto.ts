import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CHECKIN_RESULTS,
  TICKET_PAYMENT_STATUSES,
  TICKET_STATUSES,
  type CheckinResult,
  type TicketPaymentStatus,
  type TicketStatus,
} from '@street-fut/shared';

export class TicketTierDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  organizationId!: string;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty()
  priceCents!: number;

  @ApiProperty()
  currency!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  capacity!: number | null;

  @ApiProperty()
  soldCount!: number;

  @ApiProperty()
  isPublic!: boolean;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class TicketDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty()
  tierId!: string;

  @ApiProperty()
  tierName!: string;

  @ApiProperty()
  ticketCode!: string;

  @ApiProperty()
  holderName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  holderEmail!: string | null;

  @ApiProperty({ enum: TICKET_PAYMENT_STATUSES })
  paymentStatus!: TicketPaymentStatus;

  @ApiProperty()
  paymentProvider!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  paymentReference!: string | null;

  @ApiProperty({ enum: TICKET_STATUSES })
  status!: TicketStatus;

  @ApiProperty()
  qrToken!: string;

  @ApiProperty()
  qrTokenHash!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  checkedInAt!: string | null;

  @ApiProperty()
  passPdfUrl!: string;

  @ApiProperty()
  createdAt!: string;
}

export class ManifestTicketItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  ticketCode!: string;

  @ApiProperty()
  tierName!: string;

  @ApiProperty()
  holderName!: string;

  @ApiProperty({ enum: TICKET_STATUSES })
  status!: TicketStatus;

  @ApiProperty()
  tokenHash!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  checkedInAt!: string | null;
}

export class CheckinManifestDto {
  @ApiProperty()
  tournamentId!: string;

  @ApiProperty()
  tournamentName!: string;

  @ApiProperty()
  publicKeyPem!: string;

  @ApiProperty()
  issuedAt!: string;

  @ApiProperty({ type: ManifestTicketItemDto, isArray: true })
  tickets!: ManifestTicketItemDto[];
}

export class CheckinSyncItemResultDto {
  @ApiProperty()
  clientScanId!: string;

  @ApiProperty({ enum: CHECKIN_RESULTS })
  result!: CheckinResult;

  @ApiPropertyOptional({ type: String, nullable: true })
  ticketId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  ticketCode!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  holderName!: string | null;

  @ApiProperty()
  deduplicated!: boolean;
}

export class CheckinSyncResponseDto {
  @ApiProperty({ type: CheckinSyncItemResultDto, isArray: true })
  results!: CheckinSyncItemResultDto[];
}
