'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Download, Ticket } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type TicketDto = components['schemas']['TicketDto'];

interface PublicTicketingCardProps {
  locale: AppLocale;
  tournamentId: string;
}

export function PublicTicketingCard({
  locale,
  tournamentId,
}: PublicTicketingCardProps) {
  const t = useTranslations('tournaments.ticketing');
  const nameId = useId();
  const emailId = useId();
  const tierSelectId = useId();

  const [selectedTierId, setSelectedTierId] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [claimedTicket, setClaimedTicket] = useState<TicketDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tiersQuery = useQuery({
    queryKey: ['public-ticket-tiers', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/ticket-tiers',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (tierId: string) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{tournamentId}/tickets/claim', {
        params: { path: { tournamentId } },
        body: {
          tierId,
          holderName: holderName.trim(),
          holderEmail: holderEmail.trim(),
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (ticket) => {
      setError(null);
      setClaimedTicket(ticket);
      setHolderName('');
      setHolderEmail('');
      void tiersQuery.refetch();
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  const freeTiers = (tiersQuery.data ?? []).filter(
    (tier) => tier.isPublic && tier.isActive && tier.priceCents === 0,
  );

  if (freeTiers.length === 0 && !claimedTicket) {
    return null;
  }

  const activeTierId = freeTiers.some((tier) => tier.id === selectedTierId)
    ? selectedTierId
    : (freeTiers[0]?.id ?? '');

  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 shadow-2xs"
      data-testid="public-ticketing-card"
    >
      <div className="mb-3 space-y-1">
        <div className="flex items-center gap-2">
          <Ticket className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
      </div>

      {claimedTicket ? (
        <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="text-sm font-bold text-foreground">
              {t('claimedSuccess')}
            </span>
            <Badge variant="default" className="font-mono">
              {claimedTicket.ticketCode}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {claimedTicket.holderName} · {claimedTicket.tierName}
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={claimedTicket.passPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: 'sm' })}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t('downloadPassPdf')}
            </a>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setClaimedTicket(null)}
            >
              {t('claimAnother')}
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeTierId || !holderName.trim() || !holderEmail.trim()) {
              return;
            }
            claimMutation.mutate(activeTierId);
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-1">
            <Label htmlFor={tierSelectId}>{t('tierLabel')}</Label>
            <select
              id={tierSelectId}
              value={activeTierId}
              onChange={(e) => setSelectedTierId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {freeTiers.map((tier) => {
                const remaining =
                  tier.capacity != null ? tier.capacity - tier.soldCount : null;
                return (
                  <option
                    key={tier.id}
                    value={tier.id}
                    disabled={remaining !== null && remaining <= 0}
                  >
                    {tier.name} ({t('freeBadge')})
                    {remaining !== null ? ` — ${remaining}` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor={nameId}>{t('holderNameLabel')}</Label>
            <Input
              id={nameId}
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder={t('holderNamePlaceholder')}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor={emailId}>{t('holderEmailLabel')}</Label>
            <Input
              id={emailId}
              type="email"
              required
              value={holderEmail}
              onChange={(e) => setHolderEmail(e.target.value)}
              placeholder={t('holderEmailPlaceholder')}
            />
          </div>

          <div className="flex items-end">
            <Button
              type="submit"
              className="w-full"
              disabled={claimMutation.isPending}
            >
              {claimMutation.isPending ? t('claiming') : t('claimButton')}
            </Button>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-destructive sm:col-span-2 lg:col-span-4"
            >
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
