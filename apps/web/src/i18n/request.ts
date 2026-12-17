import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  let requested: string | undefined;

  try {
    requested = await getRootLocale();
  } catch {
    requested = await requestLocale;
  }

  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
