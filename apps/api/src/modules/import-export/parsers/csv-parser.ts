/**
 * Zero-dependency RFC 4180 CSV parser & formula-injection-safe serializer.
 * Supports UTF-8 BOM and automatic `,` vs `;` delimiter detection (Excel FR).
 */
export interface ParsedCsvResult {
  delimiter: ',' | ';';
  headers: string[];
  rows: string[][];
}

export function stripUtf8Bom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

export function detectCsvDelimiter(content: string): ',' | ';' {
  const clean = stripUtf8Bom(content);
  let inQuotes = false;
  let commaCount = 0;
  let semicolonCount = 0;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === '\n' || ch === '\r') break;
      if (ch === ',') commaCount += 1;
      if (ch === ';') semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ';' : ',';
}

export function parseCsv(rawContent: string): ParsedCsvResult {
  const clean = stripUtf8Bom(rawContent);
  const delimiter = detectCsvDelimiter(clean);
  const allRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        allRows.push(row);
      }
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        allRows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim().length > 0)) {
      allRows.push(row);
    }
  }

  const headerRow = allRows[0] ?? [];
  const headers = headerRow.map((h) => h.trim());
  const dataRows = allRows.slice(1).map((r) => r.map((cell) => cell.trim()));

  return {
    delimiter,
    headers,
    rows: dataRows,
  };
}

/**
 * Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * before escaping CSV values per RFC 4180.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str =
    typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint'
        ? String(value)
        : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown, delimiter: ',' | ';' = ';'): string {
  const safe = sanitizeCsvCell(value);
  if (
    safe.includes(delimiter) ||
    safe.includes('"') ||
    safe.includes('\n') ||
    safe.includes('\r')
  ) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  delimiter: ',' | ';' = ';',
  includeBom = true,
): string {
  const lines: string[] = [
    headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter),
    ...rows.map((r) => r.map((c) => escapeCsvCell(c, delimiter)).join(delimiter)),
  ];
  const body = lines.join('\r\n');
  return includeBom ? `\uFEFF${body}` : body;
}
