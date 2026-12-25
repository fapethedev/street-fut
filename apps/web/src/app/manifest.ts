import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Street-Fut — Tournament & E-Sport Platform',
    short_name: 'Street-Fut',
    description:
      'Multilingual multi-sport tournament management and offline-first mobile refereeing.',
    start_url: '/fr',
    scope: '/',
    display: 'standalone',
    background_color: '#f6f2e8',
    theme_color: '#4ab18b',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
