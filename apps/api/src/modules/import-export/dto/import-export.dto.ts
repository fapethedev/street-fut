import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ARCHIVE_SCOPES,
  ARCHIVE_STATUSES,
  IMPORT_FORMATS,
  IMPORT_MODES,
  IMPORT_ROW_STATUSES,
  IMPORT_TARGETS,
  LOCALES,
  SEASON_STATUSES,
  type AppLocale,
  type ArchiveScope,
  type ArchiveStatus,
  type ImportFormat,
  type ImportMode,
  type ImportRowStatus,
  type ImportTarget,
  type SeasonStatus,
} from '@street-fut/shared';

export class BulkColumnMappingDto {
  @ApiPropertyOptional()
  teamName?: string;

  @ApiPropertyOptional()
  shortName?: string;

  @ApiPropertyOptional()
  seed?: string;

  @ApiPropertyOptional()
  eloRating?: string;

  @ApiPropertyOptional()
  displayName?: string;

  @ApiPropertyOptional()
  jerseyNumber?: string;

  @ApiPropertyOptional()
  licenseCode?: string;

  @ApiPropertyOptional()
  availabilityStatus?: string;
}

export class BulkImportPreviewRowDto {
  @ApiProperty({ example: 2 })
  rowNumber!: number;

  @ApiProperty({ enum: IMPORT_ROW_STATUSES })
  status!: ImportRowStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  teamName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  displayName!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  jerseyNumber!: number | null;

  @ApiProperty({ type: String, isArray: true })
  errors!: string[];

  @ApiProperty({ type: Object })
  raw!: Record<string, string>;
}

export class BulkImportPreviewSummaryDto {
  @ApiProperty()
  totalRows!: number;

  @ApiProperty()
  validRows!: number;

  @ApiProperty()
  duplicateRows!: number;

  @ApiProperty()
  errorRows!: number;

  @ApiProperty()
  teamsDetected!: number;

  @ApiProperty()
  playersDetected!: number;
}

export class BulkImportPreviewResponseDto {
  @ApiProperty({ enum: IMPORT_TARGETS })
  target!: ImportTarget;

  @ApiProperty({ enum: IMPORT_FORMATS })
  format!: ImportFormat;

  @ApiProperty({ enum: IMPORT_MODES })
  mode!: ImportMode;

  @ApiProperty({ type: String, isArray: true })
  headers!: string[];

  @ApiProperty({ type: () => BulkColumnMappingDto })
  suggestedMapping!: BulkColumnMappingDto;

  @ApiProperty({ type: () => BulkColumnMappingDto })
  appliedMapping!: BulkColumnMappingDto;

  @ApiProperty({ type: () => BulkImportPreviewSummaryDto })
  summary!: BulkImportPreviewSummaryDto;

  @ApiProperty({ type: () => [BulkImportPreviewRowDto] })
  rows!: BulkImportPreviewRowDto[];
}

export class BulkImportCommitResponseDto {
  @ApiProperty({ format: 'uuid' })
  tournamentId!: string;

  @ApiProperty()
  teamsCreated!: number;

  @ApiProperty()
  teamsUpdated!: number;

  @ApiProperty()
  playersCreated!: number;

  @ApiProperty()
  playersUpdated!: number;

  @ApiProperty()
  rowsSkipped!: number;
}

export class SeasonDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  organizationId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ enum: SEASON_STATUSES })
  status!: SeasonStatus;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'date-time' })
  startsAt!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'date-time' })
  endsAt!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'date-time' })
  archivedAt!: string | null;

  @ApiProperty()
  tournamentsCount!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class CloneRostersResponseDto {
  @ApiProperty({ format: 'uuid' })
  sourceTournamentId!: string;

  @ApiProperty({ format: 'uuid' })
  targetTournamentId!: string;

  @ApiProperty()
  teamsCloned!: number;

  @ApiProperty()
  teamsSkipped!: number;

  @ApiProperty()
  playersCloned!: number;

  @ApiProperty()
  preserveElo!: boolean;
}

export class SeasonArchiveDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  organizationId!: string;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'uuid' })
  seasonId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'uuid' })
  tournamentId!: string | null;

  @ApiProperty({ enum: ARCHIVE_SCOPES })
  scope!: ArchiveScope;

  @ApiProperty({ enum: LOCALES })
  locale!: AppLocale;

  @ApiProperty({ enum: ARCHIVE_STATUSES })
  status!: ArchiveStatus;

  @ApiProperty()
  fileName!: string;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty()
  sizeBytes!: number;

  @ApiProperty()
  storageDriver!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  sha256!: string | null;

  @ApiPropertyOptional({ type: Object, nullable: true })
  summarySnapshot!: Record<string, unknown> | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  errorMessage!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'date-time' })
  generatedAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
