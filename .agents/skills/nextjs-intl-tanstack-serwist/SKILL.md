---
name: nextjs-intl-tanstack-serwist
description: Conventions frontend Next.js 16.5 App Router, next-intl v4, src/proxy.ts, rewrites Better Auth, forwarding Cookie/Accept-Language, TanStack Query optimiste, TanStack Table et PWA hors-ligne Serwist. À lire obligatoirement avant de créer ou modifier une page, un composant, un hook ou un fichier de traduction dans apps/web.
---

# Next.js 16.5, `next-intl` v4, TanStack & Serwist

## Internationalisation (`next-intl` v4) — Règles strictes

1. **Zéro texte d'interface codé en dur**
   - Chaque libellé, titre, bouton, message d'erreur, `aria-label` et `metadata` provient de `apps/web/messages/fr.json` et `apps/web/messages/en.json`.
   - Les catalogues sont découpés par domaine : `common`, `auth`, `tournaments`, `referee`, `dashboard`, `errors`.
   - Maintenir une **parité stricte de clés** entre `fr.json` et `en.json` (vérifiée par test automatisé et par `apps/web/src/global.d.ts`).
2. **Navigation & formatage typés**
   - Toujours importer `Link`, `useRouter`, `usePathname`, `redirect` depuis `@/i18n/navigation` — **jamais** depuis `next/link` ou `next/navigation` pour les routes internes localisées.
   - Formater dates, heures de match et nombres via `useFormatter()` (client) ou `getFormatter()` (serveur).
3. **SEO multilingue (`hreflang`)**
   - Chaque page publique exporte `generateMetadata` traduit avec `alternates.languages` (`{ fr: '/fr/...', en: '/en/...' }`).
4. **Next.js 16 `src/proxy.ts` & Exclusions critiques**
   - Next.js 16 utilise `src/proxy.ts` (remplaçant `middleware.ts`).
   - Le `matcher` doit **impérativement exclure** `/api`, `/_next`, `/_vercel`, `/sw.js`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` et tout chemin avec extension (`.*\\..*`), afin de ne jamais casser les `rewrites` Better Auth ni le Service Worker Serwist.
5. **Compatibilité `cacheComponents: true` (Next.js 16.5)**
   - `src/app/[locale]/layout.tsx` est l'unique root layout et exporte `generateStaticParams()`.
   - `src/i18n/request.ts` s'appuie sur `next/root-params` (`locale()`).
   - Toute lecture dynamique (`cookies()`, `headers()`, appel `createServerApiClient()`) doit être poussée dans un composant enfant enveloppé dans **`<Suspense>`** (ou marquée `"use cache: private"` si approprié). Ne jamais `await headers()` directement au sommet d'un layout racine.

## Communication API & Better Auth

- **Client navigateur** : consommer `@/lib/api-client` (`openapi-fetch` sur `/api`, proxifié same-origin par `apps/web/next.config.ts`) et `@/lib/auth-client` (`better-auth/react` avec `organizationClient`, `adminClient`, `magicLinkClient`).
- **Server Components** : utiliser `@/lib/api-server` (`createServerApiClient(locale)`) qui appelle `API_INTERNAL_URL` en transférant explicitement les en-têtes `Cookie` et `Accept-Language`.
- Ne jamais créer de route `/api/auth` dans `apps/web` : NestJS reste l'unique source de vérité auth.

## TanStack Query & Mises à jour optimistes (Phase 3+)

- Toutes les requêtes client passent par TanStack Query + le client typé `@street-fut/shared`.
- Clés de cache structurées par domaine et locale : `['tournaments', slug, locale]`, `['match', matchId]`, `['standings', tournamentId]`.
- Sur l'interface arbitre (`/[locale]/referee/match/[id]`) :
  - Utiliser `onMutate` (`cancelQueries` + snapshot + mise à jour optimiste du score/timeline), `onError` (rollback uniquement sur erreur serveur définitive, pas sur mise en file hors-ligne), et `onSettled` / événements SSE pour réconcilier l'état canonique.
  - Chaque événement arbitral génère un `clientEventId` (UUID) côté client pour garantir l'idempotence lors de la resynchronisation.

## TanStack Table (Phase 4)

- Pilote classements, stats joueurs, journaux de matchs et back-office `/[locale]/dashboard`.
- Définir les colonnes dans des factories typées recevant la fonction `t` de `next-intl` (aucun en-tête codé en dur).
- Activer le tri multi-colonnes, les filtres par URL (`searchParams`) et la pagination serveur (`manualPagination`, `manualSorting`) sur les tables volumineuses.

## Serwist PWA & Hors-ligne (Phase 3)

- Rendre `/[locale]/referee/match/[id]` installable et fonctionnel sans réseau 4G :
  - Pré-cacher le shell applicatif, les assets statiques et les catalogues `fr`/`en` critiques.
  - Ne **jamais** cacher les réponses `/api/auth/*` ni les flux SSE (`text/event-stream`).
  - Stocker les mutations arbitrales hors-ligne dans IndexedDB avec `clientEventId` et rejouer séquentiellement en FIFO au retour du réseau (`online` / Background Sync).
- Consulter aussi les skills `next-cache-components-adoption`, `vercel-react-best-practices` et `modern-web-guidance`.
