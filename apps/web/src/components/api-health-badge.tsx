'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { createBrowserApiClient } from '@/lib/api-client';
import { Badge } from './ui/badge';

export function ApiHealthBadge() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations('common.status');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['api-health', locale],
    queryFn: async () => {
      const client = createBrowserApiClient(locale);
      const { data: health, error } = await client.GET('/api/health');
      if (error || !health) {
        throw new Error('API health check failed');
      }
      return health;
    },
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return <Badge variant="secondary">{t('checking')}</Badge>;
  }

  if (isError || data?.status !== 'ok') {
    return <Badge variant="destructive">{t('apiOffline')}</Badge>;
  }

  return <Badge variant="default">{t('apiOnline')}</Badge>;
}
