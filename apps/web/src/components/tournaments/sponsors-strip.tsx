'use client';

import type { components } from '@street-fut/shared';
import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

type PublicSponsor = components['schemas']['SponsorDto'];

interface SponsorsStripProps {
  sponsors: PublicSponsor[];
}

export function SponsorsStrip({ sponsors }: SponsorsStripProps) {
  const t = useTranslations('tournaments.sponsors');

  if (sponsors.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={t('heading')}
      data-testid="sponsors-strip"
      className="rounded-2xl border border-border bg-card p-5 shadow-2xs"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {t('heading')}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {sponsors.map((sponsor) => {
          const content = (
            <div className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background px-3.5 py-2 transition-colors hover:border-primary/50">
              {sponsor.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sponsor.logoUrl}
                  alt={sponsor.name}
                  className="h-8 max-w-24 object-contain"
                />
              ) : null}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">
                  {sponsor.name}
                </p>
                <Badge
                  variant={
                    sponsor.tier === 'TITLE'
                      ? 'default'
                      : sponsor.tier === 'GOLD'
                        ? 'secondary'
                        : 'outline'
                  }
                  className="mt-0.5 px-1.5 py-0 text-[10px]"
                >
                  {t(`tiers.${sponsor.tier}`)}
                </Badge>
              </div>
              {sponsor.websiteUrl && (
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </div>
          );

          if (sponsor.websiteUrl) {
            return (
              <a
                key={sponsor.id}
                href={sponsor.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-xl"
              >
                {content}
              </a>
            );
          }

          return <div key={sponsor.id}>{content}</div>;
        })}
      </div>
    </section>
  );
}
