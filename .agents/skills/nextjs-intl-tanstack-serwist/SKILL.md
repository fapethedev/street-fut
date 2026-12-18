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
   - Le `matcher` doit **impérativement exclure** `/api`, `/internal`, `/_next`, `/_vercel`, `/sw.js`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` et tout chemin avec extension (`.*\\..*`), afin de ne jamais casser les `rewrites` Better Auth, la revalidation interne (`/internal/revalidate`) ni le Service Worker Serwist.
   - La revalidation à la demande Next.js 16 dans `src/app/internal/revalidate/route.ts` utilise **`revalidateTag(tag, { expire: 0 })`** (la signature à 1 argument est obsolète en Next.js 16) avec vérification en temps constant (`timingSafeEqual`) sur `x-revalidate-secret`.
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

## Serwist PWA & Hors-ligne (Next.js 16 `cacheComponents: true`)

- **Compilation compatible `cacheComponents: true` + Turbopack** : ne pas utiliser `@serwist/turbopack` `createSerwistRoute` (ses exports `dynamic`/`revalidate` sont incompatibles avec `cacheComponents: true`). Compiler `apps/web/src/sw.ts` vers `apps/web/public/sw.js` via `apps/web/scripts/build-sw.mjs` (`serwist` + `esbuild`) et typage séparé `apps/web/tsconfig.sw.json` (`lib: ["ES2022", "WebWorker"]`, `src/sw.ts` exclu du `tsconfig.json` principal).
- Rendre `/[locale]/referee/match/[id]` installable (`/manifest.webmanifest`) et fonctionnel sans réseau 4G :
  - Pré-cacher le manifeste, les icônes et `.next/static/*` dans `public/sw.js` (gitignored, régénéré par `pnpm build`).
  - Ne **jamais** cacher `/api/auth/*`, `/api/realtime/*` (SSE) ni `/internal/*` (`NetworkOnly` strict).
  - Mettre en cache `NetworkFirst` les routes `/{fr,en}/referee/*` et `GET /api/matches/*` pour la consultation hors-ligne.
  - Stocker les mutations arbitrales hors-ligne dans IndexedDB (`apps/web/src/lib/offline-match-queue.ts`) avec `clientEventId` et rejouer séquentiellement en FIFO au retour du réseau (`online`).
- **Contrats OpenAPI dans `@street-fut/shared`** : le build de `packages/shared` doit toujours copier `src/openapi/schema.d.ts` vers `dist/openapi/schema.d.ts` afin de préserver l'inférence stricte dans `apps/web`.
- Consulter aussi les skills `next-cache-components-adoption`, `vercel-react-best-practices` et `modern-web-guidance`.
