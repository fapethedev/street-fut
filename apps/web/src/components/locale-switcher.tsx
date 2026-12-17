'use client';

import { LOCALES, type AppLocale } from '@street-fut/shared';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Button } from './ui/button';

export function LocaleSwitcher() {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('common.localeSwitcher');

  function handleLocaleChange(nextLocale: AppLocale) {
    if (nextLocale === locale) return;
    router.replace(pathname, { locale: nextLocale });
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-md border border-border p-0.5"
      role="group"
      aria-label={t('label')}
    >
      {LOCALES.map((candidate) => (
        <Button
          key={candidate}
          type="button"
          size="sm"
          variant={candidate === locale ? 'default' : 'ghost'}
          onClick={() => handleLocaleChange(candidate)}
          aria-pressed={candidate === locale}
        >
          {t(candidate)}
        </Button>
      ))}
    </div>
  );
}
