import { BadRequestException } from '@nestjs/common';
import type { BulkColumnMapping, ImportFormat } from '@street-fut/shared';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile, {
  type FileContent,
  type Row,
  type Sheet,
} from 'write-excel-file/node';
import { parseCsv } from './csv-parser.js';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2_000;

export interface ParsedTabularFile {
  headers: string[];
  rows: string[][];
}

export function isZipMagicBytes(buffer: Buffer): boolean {
  return (
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function normalizeHeaderToken(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

const COLUMN_ALIASES: Record<keyof NonNullable<BulkColumnMapping>, readonly string[]> = {
  teamName: ['teamname', 'team', 'equipe', 'nomequipe', 'club'],
  shortName: ['shortname', 'short', 'code', 'sigle', 'abreviation', 'abbr'],
  seed: ['seed', 'tetedeserie', 'rank', 'rang'],
  eloRating: ['elorating', 'elo', 'rating', 'indiceelo'],
  displayName: [
    'displayname',
    'playername',
    'player',
    'joueur',
    'nomjoueur',
    'nomcomplet',
    'fullname',
    'name',
    'nom',
  ],
  jerseyNumber: [
    'jerseynumber',
    'jersey',
    'number',
    'maillot',
    'numeromaillot',
    'dossard',
    'numero',
    'num',
  ],
  licenseCode: ['licensecode', 'license', 'licence', 'codelicence', 'idlicence'],
  availabilityStatus: [
    'availabilitystatus',
    'availability',
    'disponibilite',
    'statut',
    'status',
  ],
};

export function suggestColumnMapping(
  headers: readonly string[],
): NonNullable<BulkColumnMapping> {
  const mapping: NonNullable<BulkColumnMapping> = {};
  const normalized = headers.map((header) => ({
    raw: header,
    token: normalizeHeaderToken(header),
  }));

  for (const field of Object.keys(COLUMN_ALIASES) as Array<
    keyof NonNullable<BulkColumnMapping>
  >) {
    const aliases = COLUMN_ALIASES[field];
    const match = normalized.find((item) => aliases.includes(item.token));
    if (match) {
      mapping[field] = match.raw;
    }
  }
  return mapping;
}

export async function parseTabularFile(
  buffer: Buffer,
  format: ImportFormat,
): Promise<ParsedTabularFile> {
  if (buffer.byteLength === 0) {
    throw new BadRequestException('Import file is empty');
  }
  if (buffer.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new BadRequestException(
      `Import file exceeds maximum allowed size (${MAX_IMPORT_FILE_BYTES} bytes)`,
    );
  }

  let headers: string[];
  let rows: string[][];

  if (format === 'XLSX') {
    if (!isZipMagicBytes(buffer)) {
      throw new BadRequestException(
        'Invalid XLSX file signature (expected ZIP PK header)',
      );
    }
    let sheetData;
    try {
      sheetData = await readSheet(buffer);
    } catch {
      throw new BadRequestException('Unable to parse XLSX spreadsheet');
    }
    const headerRow = sheetData[0] ?? [];
    headers = headerRow.map((cell) =>
      cell === null || cell === undefined ? '' : String(cell).trim(),
    );
    rows = sheetData
      .slice(1)
      .map((row) =>
        row.map((cell) => {
          if (cell === null || cell === undefined) return '';
          if (cell instanceof Date) return cell.toISOString();
          return String(cell).trim();
        }),
      )
      .filter((r) => r.some((cell) => cell.length > 0));
  } else {
    const parsed = parseCsv(buffer.toString('utf8'));
    headers = parsed.headers;
    rows = parsed.rows;
  }

  if (headers.length === 0 || headers.every((h) => h.length === 0)) {
    throw new BadRequestException('Import file must contain a header row');
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(
      `Import file exceeds maximum allowed rows (${MAX_IMPORT_ROWS})`,
    );
  }

  return { headers, rows };
}

export interface SpreadsheetSheetInput {
  name: string;
  headers: readonly string[];
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>;
}

function toXlsxCell(
  value: string | number | boolean | null | undefined,
): Row[number] {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { type: Number, value } : null;
  }
  if (typeof value === 'boolean') {
    return { type: Boolean, value };
  }
  return { type: String, value };
}

export async function buildXlsxBuffer(
  sheets: readonly SpreadsheetSheetInput[],
): Promise<Buffer> {
  const formattedSheets: Sheet<FileContent>[] = sheets.map((sheet) => ({
    sheet: sheet.name.slice(0, 31),
    data: [
      sheet.headers.map((h) => ({
        type: String,
        value: h,
        fontWeight: 'bold' as const,
      })),
      ...sheet.rows.map((row) => row.map(toXlsxCell)),
    ],
  }));

  return writeXlsxFile(formattedSheets).toBuffer();
}
