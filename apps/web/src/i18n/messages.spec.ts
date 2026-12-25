import { describe, expect, it, vi } from 'vitest';
import enMessages from '../../messages/en.json';
import frMessages from '../../messages/fr.json';

vi.mock('next-intl/middleware', () => ({
  default: vi.fn(),
}));

import { config as proxyConfig } from '../proxy';

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = '',
): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('next-intl messages & proxy exclusions', () => {
  it('keeps strict key parity across fr.json and en.json across all domains', () => {
    const frKeys = flattenKeys(frMessages);
    const enKeys = flattenKeys(enMessages);

    expect(frKeys).toEqual(enKeys);
    expect(Object.keys(frMessages).sort()).toEqual([
      'auth',
      'common',
      'dashboard',
      'errors',
      'referee',
      'tournaments',
    ]);
  });

  it('excludes /api, /_next, /sw.js and /manifest.webmanifest from proxy matcher', () => {
    const pattern = proxyConfig.matcher[0];
    expect(pattern).toBeDefined();
    const regex = new RegExp(`^${pattern}$`);

    expect(regex.test('/fr/dashboard')).toBe(true);
    expect(regex.test('/en/tournaments/demo-cup')).toBe(true);
    expect(regex.test('/api/auth/get-session')).toBe(false);
    expect(regex.test('/api/health')).toBe(false);
    expect(regex.test('/internal/revalidate')).toBe(false);
    expect(regex.test('/og/matchday/123')).toBe(false);
    expect(regex.test('/og/standings/demo-cup')).toBe(false);
    expect(regex.test('/_next/static/chunk.js')).toBe(false);
    expect(regex.test('/sw.js')).toBe(false);
    expect(regex.test('/manifest.webmanifest')).toBe(false);
  });
});
