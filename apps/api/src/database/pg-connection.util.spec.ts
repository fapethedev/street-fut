import { describe, expect, it } from 'vitest';
import {
  buildPgPoolConfig,
  getDirectDatabaseUrl,
  parseTrustedOrigins,
  resolvePgSslOptions,
} from './pg-connection.util.js';

describe('PostgreSQL connection & TLS helpers (zero hardcoded vendors)', () => {
  it('resolves SSL strictly from URL sslmode or explicit PG_SSL env', () => {
    expect(
      resolvePgSslOptions('postgresql://u:p@db.example.com:5432/app'),
    ).toBeUndefined();
    expect(
      resolvePgSslOptions(
        'postgresql://u:p@db.example.com:5432/app?sslmode=require',
      ),
    ).toEqual({ rejectUnauthorized: true });
    expect(
      resolvePgSslOptions(
        'postgresql://u:p@db.example.com:5432/app?sslmode=no-verify',
      ),
    ).toEqual({ rejectUnauthorized: false });
    expect(
      resolvePgSslOptions(
        'postgresql://u:p@db.example.com:5432/app?sslmode=disable',
        { sslMode: 'auto' },
      ),
    ).toBeUndefined();
    expect(
      resolvePgSslOptions('postgresql://u:p@private-db:5432/app', {
        sslMode: 'true',
        rejectUnauthorized: false,
      }),
    ).toEqual({ rejectUnauthorized: false });
    expect(
      resolvePgSslOptions(
        'postgresql://u:p@db.example.com:5432/app?sslmode=require',
        { sslMode: 'false' },
      ),
    ).toBeUndefined();
  });

  it('prefers DATABASE_DIRECT_URL over pooled DATABASE_URL', () => {
    expect(
      getDirectDatabaseUrl({
        DATABASE_URL: 'postgresql://pooler/db',
        DATABASE_DIRECT_URL: 'postgresql://direct/db',
      }),
    ).toBe('postgresql://direct/db');
    expect(
      getDirectDatabaseUrl({
        DATABASE_URL: 'postgresql://local/db',
      }),
    ).toBe('postgresql://local/db');
  });

  it('keeps explicit timeout defaults and keepAlive on PoolConfig', () => {
    const cfg = buildPgPoolConfig(
      'postgresql://u:p@db.example.com:5432/app?sslmode=require',
    );
    expect(cfg.keepAlive).toBe(true);
    expect(cfg.idleTimeoutMillis).toBe(30_000);
    expect(cfg.connectionTimeoutMillis).toBe(10_000);
    expect(cfg.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('parses comma-separated TRUSTED_ORIGINS', () => {
    expect(
      parseTrustedOrigins(' https://app.example.com , , https://preview.example.com '),
    ).toEqual(['https://app.example.com', 'https://preview.example.com']);
    expect(parseTrustedOrigins(undefined)).toEqual([]);
  });
});
