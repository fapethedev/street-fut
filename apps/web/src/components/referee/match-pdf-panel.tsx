'use client';

import type { AppLocale } from '@street-fut/shared';
import { Download, FileText, Loader2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DocumentRecord } from '@/lib/referee-optimistic';

interface MatchPdfPanelProps {
  locale: AppLocale;
  isOnline: boolean;
  documents: DocumentRecord[];
  isGenerating: boolean;
  onGenerate: () => void;
}

export function MatchPdfPanel({
  locale,
  isOnline,
  documents,
  isGenerating,
  onGenerate,
}: MatchPdfPanelProps) {
  const t = useTranslations('referee');
  const format = useFormatter();
  const localeUpper = locale.toUpperCase();

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('pdf.title')}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('pdf.description', { locale: localeUpper })}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={onGenerate}
          disabled={!isOnline || isGenerating}
          className="min-h-11 shrink-0"
        >
          {isGenerating && (
            <Loader2
              className="mr-2 h-4 w-4 animate-spin"
              aria-hidden="true"
            />
          )}
          {isGenerating
            ? t('pdf.generating')
            : t('pdf.generateButton', { locale: localeUpper })}
        </Button>
      </div>

      {documents.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{t('pdf.empty')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 py-2.5 last:pb-0"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs font-medium text-foreground">
                    {doc.fileName}
                  </span>
                  <Badge
                    variant={
                      doc.status === 'READY'
                        ? 'default'
                        : doc.status === 'FAILED'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {t(`pdf.status.${doc.status}`)}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {format.dateTime(new Date(doc.createdAt), {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                  {doc.sizeBytes
                    ? ` · ${format.number(Math.round(doc.sizeBytes / 1024))} KB`
                    : ''}
                </p>
              </div>

              {doc.status === 'READY' && (
                <a
                  href={`/api/documents/${doc.id}/download`}
                  download={doc.fileName}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('pdf.downloadButton')}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
