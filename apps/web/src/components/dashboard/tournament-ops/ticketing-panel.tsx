'use client';

import type { AppLocale } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, QrCode, Ticket } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

interface TicketingPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function TicketingPanel({ locale, tournamentId }: TicketingPanelProps) {
  const t = useTranslations('dashboard.ops.ticketing');
  const queryClient = useQueryClient();

  const tierNameId = useId();
  const tierPriceId = useId();
  const tierCapId = useId();
  const holderNameId = useId();
  const holderEmailId = useId();
  const issueTierId = useId();

  const [tierName, setTierName] = useState('');
  const [tierPriceEuros, setTierPriceEuros] = useState('0');
  const [tierCapacity, setTierCapacity] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [selectedTierId, setSelectedTierId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tiersQuery = useQuery({
    queryKey: ['admin-ticket-tiers', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/ticket-tiers',
        { params: { path: { tournamentId }, query: { includeAll: 'true' } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const ticketsQuery = useQuery({
    queryKey: ['admin-tickets', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/tickets',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const createTierMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const priceCents = Math.max(
        0,
        Math.round((Number.parseFloat(tierPriceEuros) || 0) * 100),
      );
      const capacity = tierCapacity.trim()
        ? Number.parseInt(tierCapacity, 10)
        : null;
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{tournamentId}/ticket-tiers', {
        params: { path: { tournamentId } },
        body: {
          name: tierName.trim(),
          priceCents,
          currency: 'EUR',
          capacity,
          isPublic: priceCents === 0,
          isActive: true,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setTierName('');
      setTierPriceEuros('0');
      setTierCapacity('');
      setError(null);
      setNotice(t('tierCreated'));
      await queryClient.invalidateQueries({
        queryKey: ['admin-ticket-tiers', tournamentId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const issueMutation = useMutation({
    mutationFn: async (tierId: string) => {
      const api = createBrowserApiClient(locale);
      const tier = (tiersQuery.data ?? []).find((item) => item.id === tierId);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{tournamentId}/tickets/issue', {
        params: { path: { tournamentId } },
        body: {
          tierId,
          holderName: holderName.trim(),
          holderEmail: holderEmail.trim() || null,
          paymentStatus: (tier?.priceCents ?? 0) === 0 ? 'FREE' : 'PAY_AT_GATE',
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setHolderName('');
      setHolderEmail('');
      setError(null);
      setNotice(t('ticketIssued'));
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['admin-ticket-tiers', tournamentId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['admin-tickets', tournamentId],
        }),
      ]);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: async (ticketId: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.PATCH(
        '/api/tickets/{ticketId}/revoke',
        { params: { path: { ticketId } } },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['admin-tickets', tournamentId],
      });
    },
  });

  const tiers = tiersQuery.data ?? [];
  const tickets = ticketsQuery.data ?? [];
  const activeTierId = tiers.some((item) => item.id === selectedTierId)
    ? selectedTierId
    : (tiers[0]?.id ?? '');

  return (
    <div className="space-y-6" data-testid="ticketing-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-bold text-foreground">{t('title')}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>

        <Link
          href={`/dashboard/checkin/${tournamentId}`}
          className={buttonVariants({ size: 'sm' })}
        >
          <QrCode className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {t('openScanner')}
        </Link>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs font-medium text-primary">
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tierName.trim()) return;
            createTierMutation.mutate();
          }}
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs"
        >
          <h3 className="text-sm font-bold text-foreground">
            {t('createTierHeading')}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor={tierNameId}>{t('tierNameLabel')}</Label>
              <Input
                id={tierNameId}
                required
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder={t('tierNamePlaceholder')}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={tierPriceId}>{t('priceLabel')}</Label>
              <Input
                id={tierPriceId}
                type="number"
                step="0.5"
                min={0}
                value={tierPriceEuros}
                onChange={(e) => setTierPriceEuros(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={tierCapId}>{t('capacityLabel')}</Label>
              <Input
                id={tierCapId}
                type="number"
                min={1}
                value={tierCapacity}
                onChange={(e) => setTierCapacity(e.target.value)}
                placeholder={t('unlimitedPlaceholder')}
              />
            </div>
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={createTierMutation.isPending}
          >
            {t('createTierButton')}
          </Button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeTierId || !holderName.trim()) return;
            issueMutation.mutate(activeTierId);
          }}
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs"
        >
          <h3 className="text-sm font-bold text-foreground">
            {t('issueHeading')}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={issueTierId}>{t('tierLabel')}</Label>
              <select
                id={issueTierId}
                value={activeTierId}
                onChange={(e) => setSelectedTierId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {tiers.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name} ({tier.soldCount}
                    {tier.capacity != null ? `/${tier.capacity}` : ''})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={holderNameId}>{t('holderNameLabel')}</Label>
              <Input
                id={holderNameId}
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={holderEmailId}>{t('holderEmailLabel')}</Label>
              <Input
                id={holderEmailId}
                type="email"
                value={holderEmail}
                onChange={(e) => setHolderEmail(e.target.value)}
              />
            </div>
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={!activeTierId || issueMutation.isPending}
          >
            {t('issueButton')}
          </Button>
        </form>
      </div>

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t('emptyTickets')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('colCode')}</th>
                <th className="px-4 py-3 font-semibold">{t('colHolder')}</th>
                <th className="px-4 py-3 font-semibold">{t('colTier')}</th>
                <th className="px-4 py-3 font-semibold">{t('colStatus')}</th>
                <th className="px-4 py-3 font-semibold text-right">
                  {t('colActions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td className="px-4 py-3 font-mono font-semibold">
                    {ticket.ticketCode}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">
                      {ticket.holderName}
                    </p>
                    {ticket.holderEmail && (
                      <p className="text-muted-foreground">
                        {ticket.holderEmail}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">{ticket.tierName}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        ticket.status === 'VALID'
                          ? 'default'
                          : ticket.status === 'CHECKED_IN'
                            ? 'secondary'
                            : 'destructive'
                      }
                    >
                      {t(`statuses.${ticket.status}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <a
                        href={ticket.passPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          size: 'sm',
                          variant: 'outline',
                        })}
                      >
                        <Download
                          className="mr-1 h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        PDF
                      </a>
                      {ticket.status === 'VALID' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={t('revokeButton')}
                          disabled={revokeMutation.isPending}
                          onClick={() => revokeMutation.mutate(ticket.id)}
                        >
                          <Ban
                            className="h-3.5 w-3.5 text-destructive"
                            aria-hidden="true"
                          />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
