import { parseAcceptLanguage, type AppLocale } from '@street-fut/shared';

export function resolveRequestLocale(
  acceptLanguage?: string | string[] | null,
): AppLocale {
  if (Array.isArray(acceptLanguage)) {
    return parseAcceptLanguage(acceptLanguage[0]);
  }
  return parseAcceptLanguage(acceptLanguage);
}
