import 'server-only';
import {
  createApiClient,
  parseAcceptLanguage,
  type AppLocale,
} from '@street-fut/shared';
import { headers } from 'next/headers';

/**
 * Server Component typed OpenAPI client.
 * Explicitly forwards `Cookie` and `Accept-Language` headers to NestJS.
 */
export async function createServerApiClient(explicitLocale?: AppLocale) {
  const incomingHeaders = await headers();
  const cookie = incomingHeaders.get('cookie');
  const locale =
    explicitLocale ??
    parseAcceptLanguage(incomingHeaders.get('accept-language'));

  const baseUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

  return createApiClient({
    baseUrl,
    locale,
    cookie,
  });
}

/**
 * Safely fetches the authenticated user context from NestJS during SSR,
 * returning null if unauthenticated or if the API is unreachable.
 */
export async function getServerAuthContext(locale: AppLocale) {
  try {
    const api = await createServerApiClient(locale);
    const { data, response } = await api.GET('/api/auth-context/me', {
      params: {
        header: {
          'accept-language': locale,
        },
      },
    });
    if (response.ok && data) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getServerMatchDetail(matchId: string, locale: AppLocale) {
  try {
    const api = await createServerApiClient(locale);
    const { data, response } = await api.GET('/api/matches/{id}', {
      params: { path: { id: matchId } },
    });
    if (response.ok && data) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getServerTournamentBySlug(
  slug: string,
  locale: AppLocale,
) {
  try {
    const api = await createServerApiClient(locale);
    const { data, response } = await api.GET('/api/tournaments/{slug}', {
      params: { path: { slug } },
    });
    if (response.ok && data) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}
