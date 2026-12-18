import type { MetadataRoute } from 'next';
import { getCachedPublicTournaments } from '@/lib/public-tournaments-cache';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.WEB_APP_URL ?? 'http://localhost:3000'
  ).replace(/\/$/, '');

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/fr`,
      alternates: {
        languages: {
          fr: `${baseUrl}/fr`,
          en: `${baseUrl}/en`,
        },
      },
    },
    {
      url: `${baseUrl}/en`,
      alternates: {
        languages: {
          fr: `${baseUrl}/fr`,
          en: `${baseUrl}/en`,
        },
      },
    },
  ];

  const tournaments = await getCachedPublicTournaments(100, 'fr');
  for (const tour of tournaments) {
    entries.push({
      url: `${baseUrl}/fr/tournaments/${tour.slug}`,
      lastModified: new Date(tour.updatedAt),
      alternates: {
        languages: {
          fr: `${baseUrl}/fr/tournaments/${tour.slug}`,
          en: `${baseUrl}/en/tournaments/${tour.slug}`,
        },
      },
    });
  }

  return entries;
}
