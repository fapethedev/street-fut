'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableColumn,
} from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type DocumentRow = components['schemas']['DocumentDto'];
const columnHelper = createDataTableColumnHelper<DocumentRow>();

interface DocumentsCenterPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function DocumentsCenterPanel({
  locale,
  tournamentId,
}: DocumentsCenterPanelProps) {
  const t = useTranslations('dashboard.ops.documents');
  const tOps = useTranslations('dashboard.ops');
  const tPdfStatus = useTranslations('referee.pdf.status');
  const queryClient = useQueryClient();

  const [error, setError] = useState<string | null>(null);

  const documentsQuery = useQuery({
    queryKey: ['tournament-documents', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/documents',
        {
          params: {
            query: { tournamentId },
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    refetchInterval: (query) =>
      query.state.data?.some((doc) => doc.status === 'PENDING') ? 2000 : false,
  });

  const generateBracketMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/documents/tournaments/{tournamentId}/bracket',
        {
          params: { path: { tournamentId } },
          body: { locale },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({
        queryKey: ['tournament-documents', tournamentId],
      });
    },
    onError: (err) => {
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const columns = useMemo<DataTableColumn<DocumentRow>[]>(
    () => [
      columnHelper.accessor('fileName', {
        id: 'fileName',
        header: t('colFile'),
        cell: (info) => (
          <span className="font-mono text-xs font-medium text-foreground">
            {info.row.original.fileName}
          </span>
        ),
      }),
      columnHelper.accessor('type', {
        id: 'type',
        header: t('colType'),
        cell: (info) => t(`types.${info.row.original.type}`),
      }),
      columnHelper.accessor('locale', {
        id: 'locale',
        header: t('colLocale'),
        meta: { align: 'center' },
        cell: (info) => (
          <Badge variant="outline">
            {info.row.original.locale.toUpperCase()}
          </Badge>
        ),
      }),
      columnHelper.accessor('status', {
        id: 'status',
        header: t('colStatus'),
        cell: (info) => {
          const status = info.row.original.status;
          return (
            <Badge
              variant={
                status === 'READY'
                  ? 'default'
                  : status === 'FAILED'
                    ? 'destructive'
                    : 'secondary'
              }
            >
              {tPdfStatus(status)}
            </Badge>
          );
        },
      }),
      columnHelper.display({
        id: 'action',
        header: t('colAction'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: (info) => {
          const doc = info.row.original;
          if (doc.status !== 'READY') {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <a
              href={`/api/documents/${doc.id}/download`}
              download={doc.fileName}
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t('download')}
            </a>
          );
        },
      }),
    ],
    [t, tPdfStatus],
  );

  return (
    <Card data-testid="documents-center-panel">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('title')}</CardTitle>
          </div>
          <CardDescription>
            {t('subtitle', { locale: locale.toUpperCase() })}
          </CardDescription>
        </div>

        <Button
          type="button"
          disabled={generateBracketMutation.isPending}
          onClick={() => generateBracketMutation.mutate()}
          data-testid="generate-bracket-pdf-button"
        >
          <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {generateBracketMutation.isPending
            ? t('generating')
            : t('generateBracketButton', { locale: locale.toUpperCase() })}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <DataTable
          caption={t('caption')}
          data={documentsQuery.data ?? []}
          columns={columns}
          isLoading={documentsQuery.isLoading}
          enableSearch={false}
          emptyMessage={t('empty')}
          pageSize={15}
          testId="dashboard-documents-table"
        />
      </CardContent>
    </Card>
  );
}
