'use client';

import type {
  AppLocale,
  BulkColumnMapping,
  ImportFormat,
  ImportMode,
  ImportTarget,
  components,
} from '@street-fut/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
} from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type PreviewResponse = components['schemas']['BulkImportPreviewResponseDto'];
type PreviewRow = components['schemas']['BulkImportPreviewRowDto'];
type CommitResponse = components['schemas']['BulkImportCommitResponseDto'];

const columnHelper = createDataTableColumnHelper<PreviewRow>();

interface BulkImportPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const MAPPING_FIELDS: Array<keyof NonNullable<BulkColumnMapping>> = [
  'teamName',
  'shortName',
  'seed',
  'eloRating',
  'displayName',
  'jerseyNumber',
  'licenseCode',
  'availabilityStatus',
];

export function BulkImportPanel({
  locale,
  tournamentId,
}: BulkImportPanelProps) {
  const t = useTranslations('dashboard.ops.import');
  const queryClient = useQueryClient();

  const fileInputId = useId();
  const targetId = useId();
  const modeId = useId();
  const skipInvalidId = useId();

  const [target, setTarget] = useState<ImportTarget>('TEAMS_AND_PLAYERS');
  const [mode, setMode] = useState<ImportMode>('UPSERT');
  const [skipInvalidRows, setSkipInvalidRows] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileFormat, setFileFormat] = useState<ImportFormat>('CSV');
  const [dataBase64, setDataBase64] = useState<string | null>(null);
  const [columnMapping, setColumnMapping] = useState<
    NonNullable<BulkColumnMapping>
  >({});
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const previewMutation = useMutation({
    mutationFn: async (payload: {
      target: ImportTarget;
      format: ImportFormat;
      fileName: string;
      dataBase64: string;
      mode: ImportMode;
      columnMapping: NonNullable<BulkColumnMapping>;
    }) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{id}/import/preview', {
        params: { path: { id: tournamentId } },
        body: {
          target: payload.target,
          format: payload.format,
          fileName: payload.fileName,
          dataBase64: payload.dataBase64,
          mode: payload.mode,
          skipInvalidRows,
          columnMapping:
            Object.keys(payload.columnMapping).length > 0
              ? payload.columnMapping
              : undefined,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (data) => {
      setError(null);
      setCommitResult(null);
      setPreview(data);
      setColumnMapping(data.appliedMapping);
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!dataBase64 || !fileName) {
        throw new Error(t('noFileSelected'));
      }
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{id}/import/commit', {
        params: { path: { id: tournamentId } },
        body: {
          target,
          format: fileFormat,
          fileName,
          dataBase64,
          mode,
          skipInvalidRows,
          columnMapping:
            Object.keys(columnMapping).length > 0 ? columnMapping : undefined,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async (result) => {
      setError(null);
      setCommitResult(result);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['tournament-teams', tournamentId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['tournament-players'],
        }),
      ]);
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  async function handleFileSelected(file: File) {
    const ext = file.name.toLowerCase().endsWith('.xlsx') ? 'XLSX' : 'CSV';
    const base64 = arrayBufferToBase64(await file.arrayBuffer());
    setFileName(file.name);
    setFileFormat(ext);
    setDataBase64(base64);
    setColumnMapping({});
    setCommitResult(null);
    setError(null);

    previewMutation.mutate({
      target,
      format: ext,
      fileName: file.name,
      dataBase64: base64,
      mode,
      columnMapping: {},
    });
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  }

  function rerunPreview(
    nextMapping: NonNullable<BulkColumnMapping> = columnMapping,
    nextTarget: ImportTarget = target,
    nextMode: ImportMode = mode,
  ) {
    if (!dataBase64 || !fileName) return;
    previewMutation.mutate({
      target: nextTarget,
      format: fileFormat,
      fileName,
      dataBase64,
      mode: nextMode,
      columnMapping: nextMapping,
    });
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('rowNumber', {
        header: () => t('colRow'),
        cell: (info) => (
          <span className="font-score text-xs font-semibold">
            {info.row.original.rowNumber}
          </span>
        ),
      }),
      columnHelper.accessor('status', {
        header: () => t('colStatus'),
        cell: (info) => {
          const status = info.row.original.status;
          const variant =
            status === 'VALID'
              ? 'default'
              : status === 'DUPLICATE'
                ? 'secondary'
                : 'destructive';
          return (
            <Badge variant={variant} className="text-[11px]">
              {t(`statuses.${status}`)}
            </Badge>
          );
        },
      }),
      columnHelper.accessor('teamName', {
        header: () => t('colTeam'),
        cell: (info) => (
          <span className="font-medium text-foreground">
            {info.row.original.teamName ?? '–'}
          </span>
        ),
      }),
      columnHelper.accessor('displayName', {
        header: () => t('colPlayer'),
        cell: (info) => (
          <span>{info.row.original.displayName ?? '–'}</span>
        ),
      }),
      columnHelper.accessor('jerseyNumber', {
        header: () => t('colJersey'),
        cell: (info) => (
          <span className="font-score">
            {info.row.original.jerseyNumber ?? '–'}
          </span>
        ),
      }),
      columnHelper.accessor('errors', {
        header: () => t('colErrors'),
        cell: (info) =>
          info.row.original.errors.length === 0 ? (
            <span className="text-xs text-muted-foreground">–</span>
          ) : (
            <ul className="space-y-0.5 text-xs text-destructive">
              {info.row.original.errors.map((errMsg, idx) => (
                <li key={idx}>{errMsg}</li>
              ))}
            </ul>
          ),
      }),
    ],
    [t],
  );

  const hasInvalid =
    preview !== null &&
    (preview.summary.errorRows > 0 || preview.summary.duplicateRows > 0);
  const canCommit =
    Boolean(preview) &&
    preview!.summary.validRows > 0 &&
    (!hasInvalid || skipInvalidRows) &&
    !commitMutation.isPending;

  return (
    <div className="space-y-6" data-testid="bulk-import-panel">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileSpreadsheet
                  className="h-5 w-5 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>{t('title')}</CardTitle>
              </div>
              <CardDescription>{t('subtitle')}</CardDescription>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/tournaments/${tournamentId}/import/template?target=${target}&format=CSV`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {t('downloadTemplateCsv')}
              </a>
              <a
                href={`/api/tournaments/${tournamentId}/import/template?target=${target}&format=XLSX`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {t('downloadTemplateXlsx')}
              </a>
              <a
                href={`/api/tournaments/${tournamentId}/export/roster?format=CSV`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {t('exportCsv')}
              </a>
              <a
                href={`/api/tournaments/${tournamentId}/export/roster?format=XLSX`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {t('exportXlsx')}
              </a>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={targetId}>{t('targetLabel')}</Label>
              <select
                id={targetId}
                value={target}
                onChange={(e) => {
                  const next = e.target.value as ImportTarget;
                  setTarget(next);
                  rerunPreview(columnMapping, next, mode);
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="TEAMS_AND_PLAYERS">
                  {t('targets.TEAMS_AND_PLAYERS')}
                </option>
                <option value="TEAMS">{t('targets.TEAMS')}</option>
                <option value="PLAYERS">{t('targets.PLAYERS')}</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor={modeId}>{t('modeLabel')}</Label>
              <select
                id={modeId}
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as ImportMode;
                  setMode(next);
                  rerunPreview(columnMapping, target, next);
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="UPSERT">{t('modes.UPSERT')}</option>
                <option value="CREATE_ONLY">{t('modes.CREATE_ONLY')}</option>
              </select>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border bg-muted/20'
            }`}
          >
            <Upload className="h-6 w-6 text-primary" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {fileName ? t('fileSelected', { fileName }) : t('dropzoneLabel')}
            </p>
            <p className="text-xs text-muted-foreground">{t('dropzoneHint')}</p>
            <label
              htmlFor={fileInputId}
              className="mt-1 inline-flex h-9 cursor-pointer items-center rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              {t('chooseFile')}
            </label>
            <input
              id={fileInputId}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={onInputChange}
              className="sr-only"
              data-testid="bulk-import-file-input"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          {commitResult && (
            <div
              role="status"
              data-testid="bulk-import-commit-result"
              className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm font-medium text-foreground"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                {t('commitSuccess', {
                  teamsCreated: commitResult.teamsCreated,
                  teamsUpdated: commitResult.teamsUpdated,
                  playersCreated: commitResult.playersCreated,
                  playersUpdated: commitResult.playersUpdated,
                  rowsSkipped: commitResult.rowsSkipped,
                })}
              </span>
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">
                  {t('summary.total', { count: preview.summary.totalRows })}
                </Badge>
                <Badge variant="default">
                  {t('summary.valid', { count: preview.summary.validRows })}
                </Badge>
                <Badge variant="secondary">
                  {t('summary.duplicates', {
                    count: preview.summary.duplicateRows,
                  })}
                </Badge>
                {preview.summary.errorRows > 0 && (
                  <Badge variant="destructive">
                    {t('summary.errors', { count: preview.summary.errorRows })}
                  </Badge>
                )}
              </div>

              <div className="grid gap-2 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4">
                {MAPPING_FIELDS.map((field) => (
                  <div key={field} className="space-y-1">
                    <label
                      htmlFor={`map-${field}`}
                      className="text-[11px] font-medium text-muted-foreground"
                    >
                      {t(`mappingFields.${field}`)}
                    </label>
                    <select
                      id={`map-${field}`}
                      value={columnMapping[field] ?? ''}
                      onChange={(e) => {
                        const next = { ...columnMapping };
                        if (e.target.value) {
                          next[field] = e.target.value;
                        } else {
                          delete next[field];
                        }
                        setColumnMapping(next);
                        rerunPreview(next, target, mode);
                      }}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">{t('unmapped')}</option>
                      {preview.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <DataTable
                data={preview.rows}
                columns={columns}
                caption={t('previewCaption')}
                emptyMessage={t('previewEmpty')}
                searchPlaceholder={t('previewSearch')}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <label
                  htmlFor={skipInvalidId}
                  className="flex cursor-pointer items-center gap-2 text-sm text-foreground"
                >
                  <input
                    id={skipInvalidId}
                    type="checkbox"
                    checked={skipInvalidRows}
                    onChange={(e) => setSkipInvalidRows(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                    data-testid="bulk-import-skip-invalid"
                  />
                  <span>{t('skipInvalidLabel')}</span>
                </label>

                <Button
                  type="button"
                  disabled={!canCommit}
                  onClick={() => commitMutation.mutate()}
                  data-testid="bulk-import-commit-button"
                >
                  {commitMutation.isPending
                    ? t('committing')
                    : t('commitButton', { count: preview.summary.validRows })}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
