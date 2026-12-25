'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation } from '@tanstack/react-query';
import { Search, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type AnalyticsAskResponse = components['schemas']['AnalyticsAskResponseDto'];

interface AnalyticsAssistantPanelProps {
  locale: AppLocale;
  tournamentId?: string;
}

export function AnalyticsAssistantPanel({
  locale,
  tournamentId,
}: AnalyticsAssistantPanelProps) {
  const t = useTranslations('dashboard.analytics');
  const inputId = useId();

  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<AnalyticsAskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const examples = [
    t('examples.lateGoals'),
    t('examples.suspensionRisks'),
    t('examples.recentForm'),
    t('examples.discipline'),
  ];

  const askMutation = useMutation({
    mutationFn: async (promptText: string) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/analytics/ask', {
        body: {
          question: promptText,
          tournamentId,
          locale,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (data) => {
      setError(null);
      setResult(data);
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  const columns =
    result && result.rows.length > 0 ? Object.keys(result.rows[0]!) : [];

  return (
    <section
      className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xs"
      data-testid="analytics-assistant-panel"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = question.trim();
          if (trimmed.length < 3) return;
          askMutation.mutate(trimmed);
        }}
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1">
          <Label htmlFor={inputId}>{t('questionLabel')}</Label>
          <Input
            id={inputId}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('questionPlaceholder')}
          />
        </div>
        <Button type="submit" disabled={askMutation.isPending}>
          <Search className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {askMutation.isPending ? t('asking') : t('askButton')}
        </Button>
      </form>

      <div className="flex flex-wrap gap-2">
        {examples.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setQuestion(sample);
              askMutation.mutate(sample);
            }}
            className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3 rounded-xl border border-border bg-background p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="font-mono text-[10px]">
              {result.intent}
            </Badge>
            <p className="text-sm font-bold text-foreground">{result.answer}</p>
          </div>

          {result.rows.length > 0 && columns.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    {columns.map((col) => (
                      <th key={col} className="px-3 py-2 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.rows.map((row, idx) => (
                    <tr key={idx}>
                      {columns.map((col) => {
                        const val: unknown = (
                          row as Record<string, unknown>
                        )[col];
                        return (
                          <td key={col} className="px-3 py-2">
                            {Array.isArray(val)
                              ? val.join(', ')
                              : val === null || val === undefined
                                ? '–'
                                : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.citations.length > 0 && (
            <div className="space-y-1.5 border-t border-border pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {t('citationsTitle')}
              </p>
              {result.citations.map((c, idx) => (
                <div
                  key={`${c.sourceId}-${idx}`}
                  className="rounded-lg border border-border/70 bg-card p-2.5 text-xs"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {c.sourceType}
                    </Badge>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      score: {c.similarity}
                    </span>
                  </div>
                  <p className="text-foreground/90">{c.snippet}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
