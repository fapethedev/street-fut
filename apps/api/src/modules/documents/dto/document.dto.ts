import { ApiProperty } from '@nestjs/swagger';
import {
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  LOCALES,
  type AppLocale,
  type DocumentStatus,
  type DocumentType,
} from '@street-fut/shared';

export class DocumentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  tournamentId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  matchId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  playerId: string | null;

  @ApiProperty({ enum: DOCUMENT_TYPES, example: 'MATCH_SHEET' })
  type: DocumentType;

  @ApiProperty({ enum: LOCALES, example: 'fr' })
  locale: AppLocale;

  @ApiProperty({ enum: DOCUMENT_STATUSES, example: 'PENDING' })
  status: DocumentStatus;

  @ApiProperty({ example: 'match-sheet-0195abcd-fr.pdf' })
  fileName: string;

  @ApiProperty({ example: 'application/pdf' })
  mimeType: string;

  @ApiProperty({ nullable: true, type: Number, example: 24512 })
  sizeBytes: number | null;

  @ApiProperty({ nullable: true, type: String })
  errorMessage: string | null;

  @ApiProperty({ nullable: true, type: String })
  requestedByUserId: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  generatedAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
