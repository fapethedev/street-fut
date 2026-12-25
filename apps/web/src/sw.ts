/// <reference lib="webworker" />

import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
} from 'serwist';

declare const __STREET_FUT_SW_MANIFEST__: Array<PrecacheEntry | string>;

const runtimeCaching: RuntimeCaching[] = [
  // CRITICAL: Never cache Better Auth endpoints, SSE live streams, internal revalidation, ticketing or notifications
  {
    matcher: ({ url }) =>
      url.pathname.startsWith('/api/auth') ||
      url.pathname.startsWith('/api/realtime') ||
      url.pathname.startsWith('/api/tickets') ||
      url.pathname.startsWith('/api/notifications') ||
      url.pathname.startsWith('/internal/'),
    handler: new NetworkOnly(),
  },
  // Referee pitch pages: always try fresh network first, fall back to offline cache
  {
    matcher: ({ request, url }) =>
      request.method === 'GET' && /^\/(fr|en)\/referee\//.test(url.pathname),
    handler: new NetworkFirst({
      cacheName: 'street-fut-referee-pages',
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 32,
          maxAgeSeconds: 60 * 60 * 24 * 7,
        }),
      ],
    }),
  },
  // Match detail read API: allow offline reload of the match context (teams, rosters, events)
  {
    matcher: ({ request, url }) =>
      request.method === 'GET' && /^\/api\/matches\/[^/]+$/.test(url.pathname),
    handler: new NetworkFirst({
      cacheName: 'street-fut-match-details',
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 32,
          maxAgeSeconds: 60 * 60 * 24,
        }),
      ],
    }),
  },
  // Immutable Next.js build assets & PWA icons
  {
    matcher: ({ request, url }) =>
      request.method === 'GET' &&
      (url.pathname.startsWith('/_next/static/') ||
        url.pathname.startsWith('/icons/')),
    handler: new CacheFirst({
      cacheName: 'street-fut-static-assets',
      plugins: [
        new ExpirationPlugin({
          maxEntries: 128,
          maxAgeSeconds: 60 * 60 * 24 * 30,
        }),
      ],
    }),
  },
  // General App Router navigations
  {
    matcher: ({ request }) => request.mode === 'navigate',
    handler: new NetworkFirst({
      cacheName: 'street-fut-pages',
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 32,
          maxAgeSeconds: 60 * 60 * 24,
        }),
      ],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: __STREET_FUT_SW_MANIFEST__,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
});

serwist.addEventListeners();
