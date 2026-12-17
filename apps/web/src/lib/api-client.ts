import { createApiClient, type AppLocale } from '@street-fut/shared';

/**
 * Browser-side typed OpenAPI client calling `/api/*` same-origin via Next.js rewrites.
 */
export function createBrowserApiClient(locale: AppLocale) {
  return createApiClient({
    baseUrl: '',
    locale,
  });
}
