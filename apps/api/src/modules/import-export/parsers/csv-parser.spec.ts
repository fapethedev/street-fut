import { describe, expect, it } from 'vitest';
import {
  detectCsvDelimiter,
  escapeCsvCell,
  parseCsv,
  sanitizeCsvCell,
  serializeCsv,
} from './csv-parser.js';
import {
  buildXlsxBuffer,
  isZipMagicBytes,
  parseTabularFile,
  suggestColumnMapping,
} from './spreadsheet.util.js';

describe('CSV parser & serializer', () => {
  it('detects semicolon delimiter for French Excel CSV exports with UTF-8 BOM', () => {
    const content = '\uFEFFequipe;joueur;maillot\r\nFC Bastille;Yanis;9\r\n';
    expect(detectCsvDelimiter(content)).toBe(';');
    const parsed = parseCsv(content);
    expect(parsed.headers).toEqual(['equipe', 'joueur', 'maillot']);
    expect(parsed.rows).toEqual([['FC Bastille', 'Yanis', '9']]);
  });

  it('handles quoted commas, escaped double quotes and skips blank lines', () => {
    const content = 'teamName,displayName\n"Club, ""Nord""","Alex"\n   \nBeta,Sam\n';
    const parsed = parseCsv(content);
    expect(parsed.delimiter).toBe(',');
    expect(parsed.rows).toEqual([
      ['Club, "Nord"', 'Alex'],
      ['Beta', 'Sam'],
    ]);
  });

  it('neutralizes spreadsheet formula injection on export', () => {
    expect(sanitizeCsvCell('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('@evil')).toBe("'@evil");
    expect(escapeCsvCell('=1+1;foo', ';')).toBe('"\'=1+1;foo"');

    const csv = serializeCsv(['name'], [['=SUM(1,2)']], ';', false);
    expect(csv).toBe("name\r\n'=SUM(1,2)");
  });
});

describe('Spreadsheet XLSX & column mapping helpers', () => {
  it('auto-maps French and English column aliases', () => {
    const mapping = suggestColumnMapping([
      'Équipe',
      'Sigle',
      'Joueur',
      'Maillot',
      'Licence',
      'Disponibilité',
    ]);
    expect(mapping).toEqual({
      teamName: 'Équipe',
      shortName: 'Sigle',
      displayName: 'Joueur',
      jerseyNumber: 'Maillot',
      licenseCode: 'Licence',
      availabilityStatus: 'Disponibilité',
    });
  });

  it('round-trips a real XLSX buffer via write-excel-file and read-excel-file', async () => {
    const buffer = await buildXlsxBuffer([
      {
        name: 'Roster',
        headers: ['teamName', 'displayName', 'jerseyNumber'],
        rows: [['Alpha FC', 'Nadia', 10]],
      },
    ]);
    expect(isZipMagicBytes(buffer)).toBe(true);

    const parsed = await parseTabularFile(buffer, 'XLSX');
    expect(parsed.headers).toEqual(['teamName', 'displayName', 'jerseyNumber']);
    expect(parsed.rows).toEqual([['Alpha FC', 'Nadia', '10']]);
  });

  it('rejects non-ZIP payloads declared as XLSX', async () => {
    await expect(
      parseTabularFile(Buffer.from('not an xlsx'), 'XLSX'),
    ).rejects.toThrow(/Invalid XLSX/);
  });
});
