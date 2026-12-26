import type { ClientConfig, PoolConfig } from 'pg';

export type PgSslMode = 'auto' | 'true' | 'false';

export interface PgConnectionEnv {
  DATABASE_URL: string;
  DATABASE_DIRECT_URL?: string;
  PG_SSL?: PgSslMode;
  PG_SSL_REJECT_UNAUTHORIZED?: boolean;
}

/**
 * Resolves TLS configuration purely from explicit env settings (`PG_SSL`)
 * and the standard PostgreSQL `sslmode` query parameter — zero hardcoded vendor hostnames.
 */
export function resolvePgSslOptions(
  connectionString: string,
  options: {
    sslMode?: PgSslMode;
    rejectUnauthorized?: boolean;
  } = {},
): PoolConfig['ssl'] | undefined {
  const mode = options.sslMode ?? 'auto';
  if (mode === 'false') {
    return undefined;
  }

  let urlSslMode: string | null = null;
  try {
    const parsed = new URL(connectionString);
    urlSslMode = parsed.searchParams.get('sslmode')?.toLowerCase() ?? null;
  } catch {
    urlSslMode = null;
  }

  if (mode === 'true') {
    return {
      rejectUnauthorized:
        urlSslMode === 'no-verify' ? false : (options.rejectUnauthorized ?? true),
    };
  }

  if (!urlSslMode || urlSslMode === 'disable') {
    return undefined;
  }

  if (
    urlSslMode === 'require' ||
    urlSslMode === 'verify-full' ||
    urlSslMode === 'verify-ca'
  ) {
    return {
      rejectUnauthorized: options.rejectUnauthorized ?? true,
    };
  }

  if (urlSslMode === 'no-verify') {
    return {
      rejectUnauthorized: false,
    };
  }

  return undefined;
}

export function getDirectDatabaseUrl(env: PgConnectionEnv): string {
  const direct = env.DATABASE_DIRECT_URL?.trim();
  return direct && direct.length > 0 ? direct : env.DATABASE_URL;
}

export function buildPgPoolConfig(
  connectionString: string,
  options: {
    max?: number;
    sslMode?: PgSslMode;
    sslRejectUnauthorized?: boolean;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
  } = {},
): PoolConfig {
  const ssl = resolvePgSslOptions(connectionString, {
    sslMode: options.sslMode,
    rejectUnauthorized: options.sslRejectUnauthorized,
  });

  return {
    connectionString,
    max: options.max ?? 20,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
    // 10 s accommodates scale-to-zero managed PostgreSQL cold wakeups
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
    keepAlive: true,
    ...(ssl ? { ssl } : {}),
  };
}

export function buildPgClientConfig(
  connectionString: string,
  options: {
    sslMode?: PgSslMode;
    sslRejectUnauthorized?: boolean;
    connectionTimeoutMillis?: number;
  } = {},
): ClientConfig {
  const ssl = resolvePgSslOptions(connectionString, {
    sslMode: options.sslMode,
    rejectUnauthorized: options.sslRejectUnauthorized,
  });

  return {
    connectionString,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
    keepAlive: true,
    ...(ssl ? { ssl } : {}),
  };
}

export function parseTrustedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
