export const LOCALES = ['fr', 'en'] as const;

export type AppLocale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = 'fr';

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * Resolves the best supported locale from an HTTP Accept-Language header.
 * Defaults to `fr` when absent or unsupported.
 */
export function parseAcceptLanguage(header?: string | null): AppLocale {
  if (!header) {
    return DEFAULT_LOCALE;
  }

  const candidates = header
    .split(',')
    .map((part) => {
      const [rawTag, ...params] = part.trim().split(';');
      const tag = (rawTag ?? '').trim().toLowerCase().split('-')[0] ?? '';
      const qParam = params.find((p) => p.trim().startsWith('q='));
      const quality = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag, quality: Number.isFinite(quality) ? quality : 0 };
    })
    .sort((a, b) => b.quality - a.quality);

  for (const candidate of candidates) {
    if (isAppLocale(candidate.tag)) {
      return candidate.tag;
    }
  }

  return DEFAULT_LOCALE;
}
