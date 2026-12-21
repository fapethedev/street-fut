import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let cachedLogoBuffer: Buffer | null | undefined;

export function getDefaultBrandLogoBuffer(): Buffer | null {
  if (cachedLogoBuffer !== undefined) {
    return cachedLogoBuffer;
  }

  const candidates = [
    resolve(import.meta.dirname, '../../../../../assets/brand/logo-badge.png'),
    resolve(process.cwd(), 'assets/brand/logo-badge.png'),
    resolve(process.cwd(), 'apps/api/assets/brand/logo-badge.png'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      cachedLogoBuffer = readFileSync(candidate);
      return cachedLogoBuffer;
    }
  }

  cachedLogoBuffer = null;
  return null;
}
