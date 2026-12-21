'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { Database } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type AdminOverview = components['schemas']['AdminOverviewDto'];

interface AdminHubProps {
  locale: AppLocale;
}

export function AdminHub({ locale }: AdminHubProps) {
  const t = useTranslations('dashboard.adminSpace');
  const tCommon = useTranslations('common.table');

  const query = useQuery<AdminOverview>({
    queryKey: ['admin-platform-overview'],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error, response } = await api.GET('/api/admin/overview');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data;
    },
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  if (query.isError || !query.data) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-destructive">
          {extractApiErrorMessage(query.error)}
        </CardContent>
      </Card>
    );
  }

  const metrics = [
    { label: t('orgsMetric'), value: query.data.organizationsCount },
    { label: t('usersMetric'), value: query.data.usersCount },
    { label: t('tournamentsMetric'), value: query.data.tournamentsCount },
    { label: t('matchesMetric'), value: query.data.matchesCount },
    { label: t('liveMatchesMetric'), value: query.data.liveMatchesCount },
    { label: t('mediaMetric'), value: query.data.mediaAssetsCount },
  ];

  return (
    <div className="space-y-6" data-testid="admin-hub">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {metric.label}
              </p>
              <p className="font-score mt-2 text-3xl font-extrabold text-foreground">
                {metric.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('queuesTitle')}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {query.data.jobQueues.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('queuesEmpty')}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">{t('colQueue')}</th>
                    <th className="px-4 py-2.5">{t('colState')}</th>
                    <th className="px-4 py-2.5 text-right">{t('colCount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {query.data.jobQueues.map((row) => (
                    <tr key={`${row.name}-${row.state}`}>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {row.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            row.state === 'failed' ? 'destructive' : 'secondary'
                          }
                        >
                          {row.state}
                        </Badge>
                      </td>
                      <td className="font-score px-4 py-2.5 text-right font-bold">
                        {row.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
