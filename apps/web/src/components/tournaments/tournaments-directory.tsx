'use client';

import {
  SPORT_CATEGORIES,
  type SportCategory,
  type TournamentFormat,
} from '@street-fut/shared';
import { ArrowRight, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { SportFieldBackdrop } from '@/components/brand/sport-field-backdrop';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Link } from '@/i18n/navigation';
import type { PublicTournamentSummary } from '@/lib/public-tournaments-cache';
import { playSoundEffect } from '@/lib/sound-engine';

interface TournamentsDirectoryProps {
  tournaments: PublicTournamentSummary[];
}

export function TournamentsDirectory({
  tournaments,
}: TournamentsDirectoryProps) {
  const t = useTranslations('tournaments');
  const tHome = useTranslations('common.home.publicTournaments');
  const [selectedSport, setSelectedSport] = useState<'ALL' | SportCategory>(
    'ALL',
  );
  const [selectedFormat, setSelectedFormat] = useState<
    'ALL' | TournamentFormat
  >('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tournaments.filter((tour) => {
      if (selectedSport !== 'ALL' && tour.sportCategory !== selectedSport) {
        return false;
      }
      if (selectedFormat !== 'ALL' && tour.format !== selectedFormat) {
        return false;
      }
      if (
        q &&
        !tour.name.toLowerCase().includes(q) &&
        !tour.sportOrGame.toLowerCase().includes(q) &&
        !tour.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [query, selectedFormat, selectedSport, tournaments]);

  return (
    <div className="space-y-6" data-testid="tournaments-directory">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('directory.searchPlaceholder')}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={selectedSport === 'ALL' ? 'default' : 'outline'}
              onClick={() => {
                playSoundEffect('tapConfirm');
                setSelectedSport('ALL');
              }}
            >
              {t('directory.allSports')}
            </Button>
            {SPORT_CATEGORIES.map((cat) => (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={selectedSport === cat ? 'default' : 'outline'}
                onClick={() => {
                  playSoundEffect('tapConfirm');
                  setSelectedSport(cat);
                }}
              >
                {t(`sports.categories.${cat}`)}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'LEAGUE', 'KNOCKOUT'] as const).map((fmt) => (
              <Button
                key={fmt}
                type="button"
                size="sm"
                variant={selectedFormat === fmt ? 'secondary' : 'ghost'}
                onClick={() => {
                  playSoundEffect('tapConfirm');
                  setSelectedFormat(fmt);
                }}
              >
                {fmt === 'ALL'
                  ? t('directory.allFormats')
                  : t(`formats.${fmt}`)}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          {t('directory.empty')}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tour) => (
            <Card
              key={tour.id}
              className="animate-stadium-enter group relative flex flex-col justify-between overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md"
            >
              <SportFieldBackdrop
                sportCategory={tour.sportCategory}
                className="absolute inset-0 h-full w-full text-primary opacity-40"
              />
              <CardHeader className="relative space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="default">
                    {t(`sports.variants.${tour.sportVariant}`)}
                  </Badge>
                  <Badge variant="secondary">
                    {t(`formats.${tour.format}`)}
                  </Badge>
                  <Badge variant="outline">
                    {t(`statuses.${tour.status}`)}
                  </Badge>
                </div>
                <CardTitle className="text-lg font-extrabold tracking-tight">
                  {tour.name}
                </CardTitle>
                {tour.description && (
                  <CardDescription className="line-clamp-2">
                    {tour.description}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="relative pt-0">
                <Link
                  href={`/tournaments/${tour.slug}`}
                  className={buttonVariants({
                    variant: 'outline',
                    size: 'sm',
                    className: 'w-full justify-between bg-card/85',
                  })}
                >
                  <span>{tHome('viewPortal')}</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
