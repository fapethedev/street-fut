'use client';

import type {
  AppLocale,
  PlayerAvailabilityStatus,
  RsvpStatus,
  components,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  Check,
  ExternalLink,
  X,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

type MyPlayerProfile = components['schemas']['MyPlayerProfileDto'];

interface PlayerHubProps {
  locale: AppLocale;
}

const SELF_AVAILABILITY_OPTIONS: ReadonlyArray<
  Exclude<PlayerAvailabilityStatus, 'SUSPENDED'>
> = ['AVAILABLE', 'INJURED', 'UNAVAILABLE'];

export function PlayerHub({ locale }: PlayerHubProps) {
  const t = useTranslations('dashboard.playerSpace');
  const tCaptain = useTranslations('dashboard.captainSpace');
  const tTournaments = useTranslations('tournaments');
  const tCommon = useTranslations('common.table');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery<MyPlayerProfile[]>({
    queryKey: ['my-player-profiles'],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } =
        await api.GET('/api/players/me');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const availabilityMutation = useMutation({
    mutationFn: async (vars: {
      playerId: string;
      status: PlayerAvailabilityStatus;
    }) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PATCH(
        '/api/players/{id}/availability',
        {
          params: { path: { id: vars.playerId } },
          body: { status: vars.status },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('availabilitySaved'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({ queryKey: ['my-player-profiles'] });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const rsvpMutation = useMutation({
    mutationFn: async (vars: {
      matchId: string;
      playerId: string;
      status: RsvpStatus;
    }) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PUT(
        '/api/matches/{id}/rsvp',
        {
          params: { path: { id: vars.matchId } },
          body: { playerId: vars.playerId, status: vars.status },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('rsvpSaved'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({ queryKey: ['my-player-profiles'] });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  const profiles = query.data ?? [];
  if (profiles.length === 0) {
    return (
      <Card data-testid="player-hub-empty">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4" data-testid="player-hub">
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg bg-accent px-4 py-2.5 text-sm text-accent-foreground"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {profiles.map((profile) => {
          const isSuspended =
            profile.availabilityStatus === 'SUSPENDED' ||
            profile.activeSuspensionMatchesRemaining > 0;

          return (
            <article
              key={profile.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TeamCrest
                    name={profile.teamName}
                    shortName={profile.teamShortName}
                    size="lg"
                  />
                  <div>
                    <h2 className="text-lg font-extrabold text-foreground">
                      {profile.displayName}
                    </h2>
                    <p className="text-sm font-medium text-muted-foreground">
                      {profile.teamName} · {profile.tournamentName}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="text-[11px]">
                        {tTournaments(`sports.variants.${profile.sportVariant}`)}
                      </Badge>
                      <Badge
                        variant={
                          isSuspended
                            ? 'destructive'
                            : profile.availabilityStatus === 'AVAILABLE'
                              ? 'default'
                              : 'secondary'
                        }
                        className="text-[11px]"
                      >
                        {tCaptain(
                          `availability.${isSuspended ? 'SUSPENDED' : profile.availabilityStatus}`,
                        )}
                      </Badge>
                      {profile.licenseCode && (
                        <Badge
                          variant="secondary"
                          className="font-mono text-[11px]"
                        >
                          {profile.licenseCode}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {profile.jerseyNumber !== null && (
                  <span className="font-score inline-flex h-12 min-w-12 items-center justify-center rounded-xl bg-primary px-2.5 text-lg font-extrabold text-primary-foreground">
                    #{profile.jerseyNumber}
                  </span>
                )}
              </div>

              {isSuspended ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {t('suspendedBanner', {
                      count: Math.max(
                        1,
                        profile.activeSuspensionMatchesRemaining,
                      ),
                    })}
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('availabilityLabel')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SELF_AVAILABILITY_OPTIONS.map((status) => (
                      <Button
                        key={status}
                        type="button"
                        size="sm"
                        variant={
                          profile.availabilityStatus === status
                            ? 'default'
                            : 'outline'
                        }
                        disabled={availabilityMutation.isPending}
                        onClick={() =>
                          availabilityMutation.mutate({
                            playerId: profile.id,
                            status,
                          })
                        }
                      >
                        {tCaptain(`availability.${status}`)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-4 gap-2 rounded-xl bg-muted/40 p-3 text-center">
                <div>
                  <p className="font-score text-xl font-extrabold text-foreground">
                    {profile.goalsOrPoints}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t('goalsOrPoints')}
                  </p>
                </div>
                <div>
                  <p className="font-score text-xl font-extrabold text-foreground">
                    {profile.assists}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t('assists')}
                  </p>
                </div>
                <div>
                  <p className="font-score text-xl font-extrabold text-foreground">
                    {profile.yellowCards}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t('yellowCards')}
                  </p>
                </div>
                <div>
                  <p className="font-score text-xl font-extrabold text-foreground">
                    {profile.redCards}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t('redCards')}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t('upcomingTitle')}
                </p>
                {profile.upcomingMatches.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('upcomingEmpty')}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {profile.upcomingMatches.map((match) => (
                      <li
                        key={match.matchId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-bold text-foreground">
                            vs {match.opponentName}
                          </p>
                          <p className="text-muted-foreground">
                            {tTournaments('schedule.roundLabel', {
                              round: match.round,
                              leg: match.leg,
                            })}
                            {match.scheduledAt
                              ? ` · ${format.dateTime(new Date(match.scheduledAt), { dateStyle: 'short', timeStyle: 'short' })}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              match.rsvpStatus === 'CONFIRMED'
                                ? 'default'
                                : 'outline'
                            }
                            disabled={rsvpMutation.isPending}
                            onClick={() =>
                              rsvpMutation.mutate({
                                matchId: match.matchId,
                                playerId: profile.id,
                                status: 'CONFIRMED',
                              })
                            }
                          >
                            <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            {t('confirmRsvp')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              match.rsvpStatus === 'DECLINED'
                                ? 'destructive'
                                : 'outline'
                            }
                            disabled={rsvpMutation.isPending}
                            onClick={() =>
                              rsvpMutation.mutate({
                                matchId: match.matchId,
                                playerId: profile.id,
                                status: 'DECLINED',
                              })
                            }
                          >
                            <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            {t('declineRsvp')}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Link
                href={`/tournaments/${profile.tournamentSlug}/players/${profile.id}`}
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t('viewPublicCard')}
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
