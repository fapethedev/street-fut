import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createApiClient,
  pickAccessibleForeground,
  type AppLocale,
  type components,
} from '@street-fut/shared';

export type OgFormat = '16:9' | '1:1' | '9:16';

export interface OgDimensions {
  width: number;
  height: number;
  isVertical: boolean;
  isSquare: boolean;
}

export function resolveOgFormat(raw: string | null): OgFormat {
  if (raw === '1:1' || raw === '9:16' || raw === '16:9') {
    return raw;
  }
  return '16:9';
}

export function resolveOgLocale(raw: string | null): AppLocale {
  return raw === 'en' ? 'en' : 'fr';
}

export function resolveOgDimensions(format: OgFormat): OgDimensions {
  if (format === '1:1') {
    return { width: 1080, height: 1080, isVertical: false, isSquare: true };
  }
  if (format === '9:16') {
    return { width: 1080, height: 1920, isVertical: true, isSquare: false };
  }
  return { width: 1200, height: 675, isVertical: false, isSquare: false };
}

export interface OgCopy {
  matchdayBadge: string;
  finalScoreBadge: string;
  standingsBadge: string;
  topScorerBadge: string;
  vs: string;
  tbd: string;
  roundLabel: string;
  partnersLabel: string;
  rankCol: string;
  teamCol: string;
  ptsCol: string;
  diffCol: string;
  playerCol: string;
  goalsCol: string;
  assistsCol: string;
  noData: string;
  notFound: string;
  poweredBy: string;
}

const OG_COPY: Record<AppLocale, OgCopy> = {
  fr: {
    matchdayBadge: 'JOUR DE MATCH',
    finalScoreBadge: 'SCORE FINAL',
    standingsBadge: 'CLASSEMENT OFFICIEL',
    topScorerBadge: 'MEILLEURS BUTEURS',
    vs: 'VS',
    tbd: 'À déterminer',
    roundLabel: 'Tour',
    partnersLabel: 'Partenaires officiels',
    rankCol: '#',
    teamCol: 'Équipe',
    ptsCol: 'Pts',
    diffCol: 'Diff',
    playerCol: 'Joueur',
    goalsCol: 'Buts',
    assistsCol: 'PD',
    noData: 'Aucune donnée disponible',
    notFound: 'Affiche introuvable',
    poweredBy: 'STREET-FUT · LIVE',
  },
  en: {
    matchdayBadge: 'MATCHDAY',
    finalScoreBadge: 'FINAL SCORE',
    standingsBadge: 'OFFICIAL STANDINGS',
    topScorerBadge: 'TOP SCORERS',
    vs: 'VS',
    tbd: 'TBD',
    roundLabel: 'Round',
    partnersLabel: 'Official Partners',
    rankCol: '#',
    teamCol: 'Team',
    ptsCol: 'Pts',
    diffCol: 'GD',
    playerCol: 'Player',
    goalsCol: 'Goals',
    assistsCol: 'Ast',
    noData: 'No data available',
    notFound: 'Poster not found',
    poweredBy: 'STREET-FUT · LIVE',
  },
};

export function getOgCopy(locale: AppLocale): OgCopy {
  return OG_COPY[locale];
}

export function getOgApiBaseUrl(): string {
  return process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
}

export function createOgApiClient(locale: AppLocale) {
  return createApiClient({
    baseUrl: getOgApiBaseUrl(),
    locale,
  });
}

let cachedBrandBadgeDataUrl: string | null | undefined;

export function getStreetFutBadgeDataUrl(): string | null {
  if (cachedBrandBadgeDataUrl !== undefined) {
    return cachedBrandBadgeDataUrl;
  }
  const badgePath = join(process.cwd(), 'public', 'brand', 'logo-badge.png');
  try {
    if (existsSync(/*turbopackIgnore: true*/ badgePath)) {
      const buf = readFileSync(/*turbopackIgnore: true*/ badgePath);
      cachedBrandBadgeDataUrl = `data:image/png;base64,${buf.toString('base64')}`;
      return cachedBrandBadgeDataUrl;
    }
  } catch {
    // Fallback cleanly to null if badge is unavailable
  }
  cachedBrandBadgeDataUrl = null;
  return null;
}

/**
 * Fetches a media asset from NestJS and converts PNG/JPEG into a Satori-safe data URI.
 * WebP is skipped safely because Satori does not decode WebP.
 */
export async function fetchOgImageDataUrl(
  mediaPath: string | null | undefined,
): Promise<string | null> {
  if (!mediaPath) return null;
  try {
    const url = mediaPath.startsWith('http')
      ? mediaPath
      : `${getOgApiBaseUrl()}${mediaPath}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3_000) });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (
      !contentType.startsWith('image/png') &&
      !contentType.startsWith('image/jpeg')
    ) {
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return `data:${contentType.split(';')[0]};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

export interface ResolvedOgBrand {
  primaryColor: string;
  primaryTextColor: string;
  secondaryColor: string;
  accentColor: string;
  logoDataUrl: string | null;
}

export async function resolveOgBrand(
  branding: components['schemas']['OrganizationBrandingDto'] | null | undefined,
): Promise<ResolvedOgBrand> {
  const primaryColor = branding?.primaryColor ?? '#4ab18b';
  const secondaryColor = branding?.secondaryColor ?? '#f6f2e8';
  const accentColor = branding?.accentColor ?? '#c43d25';
  const primaryTextColor = pickAccessibleForeground(primaryColor);
  const logoDataUrl = branding?.logoUrl
    ? await fetchOgImageDataUrl(branding.logoUrl)
    : getStreetFutBadgeDataUrl();

  return {
    primaryColor,
    primaryTextColor,
    secondaryColor,
    accentColor,
    logoDataUrl: logoDataUrl ?? getStreetFutBadgeDataUrl(),
  };
}

export interface ResolvedOgSponsor {
  name: string;
  logoDataUrl: string | null;
}

export async function resolveOgSponsors(
  sponsors: components['schemas']['SponsorDto'][] | undefined,
): Promise<ResolvedOgSponsor[]> {
  if (!sponsors || sponsors.length === 0) return [];
  const subset = sponsors.slice(0, 5);
  return Promise.all(
    subset.map(async (s) => ({
      name: s.name,
      logoDataUrl: await fetchOgImageDataUrl(s.logoUrl),
    })),
  );
}
