import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  bulkImportRequestSchema,
  exportRosterQuerySchema,
  importTemplateQuerySchema,
  parseAcceptLanguage,
  uuidParamSchema,
  type BulkImportRequestInput,
  type ExportRosterQuery,
  type ImportTemplateQuery,
} from '@street-fut/shared';
import {
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  BulkImportCommitResponseDto,
  BulkImportPreviewResponseDto,
} from './dto/import-export.dto.js';
import { ImportExportService } from './import-export.service.js';

@ApiTags('import-export')
@ApiCookieAuth('better-auth.session_token')
@Controller(`${API_PREFIX}/tournaments`)
export class ImportExportController {
  constructor(private readonly importExportService: ImportExportService) {}

  @Get(':id/import/template')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'downloadImportTemplate',
    summary: 'Download a localized CSV or Excel (.xlsx) bulk import template',
  })
  @ApiProduces(
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    description: 'Template file stream',
    schema: { type: 'string', format: 'binary' },
  })
  async downloadTemplate(
    @Param('id', { schema: uuidParamSchema }) _tournamentId: string,
    @Query({ schema: importTemplateQuerySchema }) query: ImportTemplateQuery,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<StreamableFile> {
    const locale = parseAcceptLanguage(acceptLanguage);
    const file = await this.importExportService.buildTemplate(
      query.target,
      query.format,
      locale,
    );
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }

  @Post(':id/import/preview')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'previewBulkImport',
    summary:
      'Parse CSV/XLSX payload, auto-map columns, validate rows via Zod, and flag duplicates without writing to DB',
  })
  @ApiOkResponse({ type: BulkImportPreviewResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid file or spreadsheet payload' })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  previewImport(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: bulkImportRequestSchema }) body: BulkImportRequestInput,
  ): Promise<BulkImportPreviewResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.importExportService.previewImport(
      tournamentId,
      organizationId,
      body,
    );
  }

  @Post(':id/import/commit')
  @OrgRoles(['organizer'])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'commitBulkImport',
    summary:
      'Atomically commit validated CSV/XLSX teams and players inside a single PostgreSQL transaction',
  })
  @ApiOkResponse({ type: BulkImportCommitResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid rows present and skipInvalidRows is false',
  })
  @ApiForbiddenResponse({ description: 'Organizer role required' })
  @ApiNotFoundResponse({ description: 'Tournament not found' })
  commitImport(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: bulkImportRequestSchema }) body: BulkImportRequestInput,
  ): Promise<BulkImportCommitResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.importExportService.commitImport(
      tournamentId,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Get(':id/export/roster')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'exportTournamentRoster',
    summary:
      'Export tournament teams and players as CSV (formula-injection safe) or XLSX',
  })
  @ApiProduces(
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    description: 'Roster export file stream',
    schema: { type: 'string', format: 'binary' },
  })
  async exportRoster(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) tournamentId: string,
    @Query({ schema: exportRosterQuerySchema }) query: ExportRosterQuery,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<StreamableFile> {
    const organizationId = requireActiveOrganizationId(session);
    const locale = parseAcceptLanguage(acceptLanguage);
    const file = await this.importExportService.exportRoster(
      tournamentId,
      organizationId,
      query.format,
      locale,
    );
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
