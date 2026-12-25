'use client';

import type {
  AppLocale,
  CommentaryKind,
  components,
} from '@street-fut/shared';
import { COMMENTARY_KINDS } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ImagePlus, Mic, Send, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { computeElapsedMinutes } from '@/lib/referee-optimistic';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

type MatchDetail = components['schemas']['MatchDetailDto'];
type CommentaryItem = components['schemas']['MatchCommentaryDto'];

interface MediaMatchConsoleProps {
  matchId: string;
  locale: AppLocale;
  initialMatch: MatchDetail;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function MediaMatchConsole({
  matchId,
  locale,
  initialMatch,
}: MediaMatchConsoleProps) {
  const t = useTranslations('dashboard.mediaSpace');
  const tFeed = useTranslations('tournaments.liveFeed');
  const tTournaments = useTranslations('tournaments');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const kindId = useId();
  const minuteId = useId();
  const contentId = useId();
  const photoId = useId();

  const [kind, setKind] = useState<CommentaryKind>('TEXT');
  const [minute, setMinute] = useState<string>(
    initialMatch.startedAt
      ? String(computeElapsedMinutes(initialMatch.startedAt))
      : '',
  );
  const [content, setContent] = useState('');
  const [mediaAssetId, setMediaAssetId] = useState<string | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matchQuery = useQuery<MatchDetail>({
    queryKey: ['media-match-detail', matchId],
    initialData: initialMatch,
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/matches/{id}', {
        params: { path: { id: matchId } },
      });
      if (!response.ok || !data) return initialMatch;
      return data;
    },
  });

  const commentaryQuery = useQuery<CommentaryItem[]>({
    queryKey: ['match-commentary', matchId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/matches/{id}/commentary',
        { params: { path: { id: matchId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(`/api/realtime/matches/${matchId}`);
    const refreshMatch = () => {
      void queryClient.invalidateQueries({
        queryKey: ['media-match-detail', matchId],
      });
    };
    const refreshCommentary = () => {
      void queryClient.invalidateQueries({
        queryKey: ['match-commentary', matchId],
      });
    };
    source.addEventListener('match.event_recorded', refreshMatch);
    source.addEventListener('match.finished', refreshMatch);
    source.addEventListener('match.commentary_posted', refreshCommentary);
    source.addEventListener('match.commentary_deleted', refreshCommentary);
    return () => source.close();
  }, [matchId, queryClient]);

  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const dataBase64 = await readFileAsBase64(file);
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/media/upload',
        {
          body: {
            fileName: file.name,
            mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
            purpose: 'MATCH_PHOTO',
            dataBase64,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (asset) => {
      setMediaAssetId(asset.id);
      setMediaPreviewUrl(asset.url);
      setKind('PHOTO');
      setError(null);
      playSoundEffect('tapConfirm');
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const postMutation = useMutation({
    mutationFn: async () => {
      const parsedMinute = minute.trim()
        ? Number.parseInt(minute.trim(), 10)
        : null;
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/matches/{id}/commentary',
        {
          params: { path: { id: matchId } },
          body: {
            kind,
            content: content.trim(),
            minute:
              parsedMinute !== null && Number.isFinite(parsedMinute)
                ? parsedMinute
                : null,
            mediaAssetId,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setContent('');
      setMediaAssetId(null);
      setMediaPreviewUrl(null);
      setKind('TEXT');
      setError(null);
      setNotice(t('publishedNotice'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['match-commentary', matchId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (commentaryId: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.DELETE(
        '/api/matches/{id}/commentary/{commentaryId}',
        {
          params: { path: { id: matchId, commentaryId } },
        },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['match-commentary', matchId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    uploadPhotoMutation.mutate(file);
    event.target.value = '';
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    postMutation.mutate();
  }

  const match = matchQuery.data;
  const homeName = match.homeTeam?.name ?? tTournaments('tbdTeam');
  const awayName = match.awayTeam?.name ?? tTournaments('tbdTeam');
  const entries = commentaryQuery.data ?? [];

  return (
    <div className="space-y-6" data-testid="media-match-console">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/dashboard/media"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('backToMedia')}
        </Link>
        <Badge variant="outline">
          {tTournaments(`matchStatuses.${match.status}`)}
        </Badge>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-border bg-card p-5 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <TeamCrest
            name={homeName}
            shortName={match.homeTeam?.shortName}
            size="md"
          />
          <span className="truncate text-base font-bold">{homeName}</span>
        </div>
        <span className="font-score rounded-xl bg-muted px-4 py-2 text-2xl font-extrabold">
          {match.homeScore} - {match.awayScore}
        </span>
        <div className="flex min-w-0 flex-row-reverse items-center gap-2.5 text-right">
          <TeamCrest
            name={awayName}
            shortName={match.awayTeam?.shortName}
            size="md"
          />
          <span className="truncate text-base font-bold">{awayName}</span>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Mic className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('consoleTitle')}</CardTitle>
          </div>
          <CardDescription>{t('consoleSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
              <div className="space-y-1.5">
                <Label htmlFor={kindId}>{t('kindLabel')}</Label>
                <select
                  id={kindId}
                  value={kind}
                  onChange={(e) => setKind(e.target.value as CommentaryKind)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {COMMENTARY_KINDS.map((item) => (
                    <option key={item} value={item}>
                      {tFeed(`kinds.${item}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={minuteId}>{t('minuteLabel')}</Label>
                <Input
                  id={minuteId}
                  type="number"
                  min={0}
                  max={200}
                  value={minute}
                  onChange={(e) => setMinute(e.target.value)}
                  placeholder="14"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={contentId}>{t('contentLabel')}</Label>
              <Input
                id={contentId}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t('contentPlaceholder')}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor={photoId}
                className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <ImagePlus className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {uploadPhotoMutation.isPending
                    ? t('uploadingPhoto')
                    : t('uploadPhoto')}
                </span>
                <input
                  id={photoId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>

              {mediaPreviewUrl && (
                <Badge variant="secondary">{t('photoAttached')}</Badge>
              )}
            </div>

            {mediaPreviewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaPreviewUrl}
                alt={t('photoAttached')}
                className="h-32 w-auto rounded-xl border border-border object-cover"
              />
            )}

            {error && (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
              >
                {notice}
              </p>
            )}

            <Button type="submit" disabled={postMutation.isPending}>
              <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {postMutation.isPending ? t('publishing') : t('publishButton')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-2.5">
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('feedEmpty')}</p>
        ) : (
          [...entries].reverse().map((entry) => (
            <article
              key={entry.id}
              className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {entry.minute !== null && (
                    <Badge variant="outline" className="font-score">
                      {entry.minute}&apos;
                    </Badge>
                  )}
                  <Badge variant="secondary">
                    {tFeed(`kinds.${entry.kind}`)}
                  </Badge>
                  <span className="font-semibold text-foreground">
                    {entry.authorName}
                  </span>
                  <span className="text-muted-foreground">
                    {format.dateTime(new Date(entry.createdAt), {
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(entry.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  <span className="sr-only">{t('deleteAction')}</span>
                </Button>
              </div>
              <p className="text-sm text-foreground">{entry.content}</p>
              {entry.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={entry.photoUrl}
                  alt={entry.content}
                  className="max-h-56 w-auto rounded-xl border border-border object-cover"
                />
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
