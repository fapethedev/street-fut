import createClient, { type ClientOptions } from 'openapi-fetch';
import { DEFAULT_LOCALE, type AppLocale } from '../constants/locales.js';
import type { paths } from '../openapi/schema.js';

export interface ApiClientConfig {
  /** Base URL (empty string for same-origin browser calls via Next.js /api rewrite). */
  baseUrl?: string;
  /** Active UI locale forwarded via Accept-Language to NestJS. */
  locale?: AppLocale;
  /** Explicit Cookie header forwarded from Next.js Server Components. */
  cookie?: string | null;
  /** Optional custom fetch implementation. */
  fetch?: ClientOptions['fetch'];
  /** Optional additional default headers. */
  headers?: Record<string, string>;
}

export function createApiClient(config: ApiClientConfig = {}) {
  const headers: Record<string, string> = {
    'Accept-Language': config.locale ?? DEFAULT_LOCALE,
    ...config.headers,
  };

  if (config.cookie) {
    headers.Cookie = config.cookie;
  }

  return createClient<paths>({
    baseUrl: config.baseUrl ?? '',
    credentials: config.cookie ? undefined : 'include',
    headers,
    fetch: config.fetch,
  });
}

export type TypedApiClient = ReturnType<typeof createApiClient>;
