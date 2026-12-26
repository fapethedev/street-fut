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
   - Le `matcher` doit **impérativement exclure** `/api`, `/internal`, `/og`, `/_next`, `/_vercel`, `/sw.js`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` et tout chemin avec extension (`.*\\..*`), afin de ne jamais casser les `rewrites` Better Auth, la revalidation interne (`/internal/revalidate`), les images `next/og` ni le Service Worker Serwist.
   - **Affiches `next/og` (Satori) & Turbopack** : `display: 'flex'` uniquement, **ne jamais passer une propriété `style` à `undefined`** (Satori crash sur `.trim()` — utiliser un spread conditionnel `...(cond ? {} : { flex: 1 })`), aucun `fetch` Google Fonts externe, ignorer `image/webp` et annoter `/*turbopackIgnore: true*/` sur `readFileSync` de `public/brand/logo-badge.png` dans `og-shared.ts`.
   - **Scanner QR hors-ligne & Web Push** : `offline-checkin-store.ts` vérifie les jetons `SF1.*` hors-ligne (Ed25519 WebCrypto + `SHA-256` manifeste IndexedDB) ; lire `navigator.onLine` via `useSyncExternalStore` (évite `react-hooks/set-state-in-effect`) ; `sw.ts` garde `/api/tickets` et `/api/notifications` en `NetworkOnly` et écoute `push` / `notificationclick`.
   - La revalidation à la demande Next.js 16 dans `src/app/internal/revalidate/route.ts` utilise **`revalidateTag(tag, { expire: 0 })`** (la signature à 1 argument est obsolète en Next.js 16) avec vérification en temps constant (`timingSafeEqual`) sur `x-revalidate-secret`.
5. **Compatibilité `cacheComponents: true` (Next.js 16.5)**
   - `src/app/[locale]/layout.tsx` est l'unique root layout et exporte `generateStaticParams()`.
   - `src/i18n/request.ts` s'appuie sur `next/root-params` (`locale()`).
   - Toute lecture dynamique (`cookies()`, `headers()`, appel `createServerApiClient()`) doit être poussée dans un composant enfant enveloppé dans **`<Suspense>`** (ou marquée `"use cache: private"` si approprié). Ne jamais `await headers()` directement au sommet d'un layout racine.

## Communication API & Better Auth

- **Client navigateur** : consommer `@/lib/api-client` (`openapi-fetch` sur `/api`, proxifié same-origin par `apps/web/next.config.ts`) et `@/lib/auth-client` (`better-auth/react` avec `organizationClient`, `adminClient`, `magicLinkClient`).
- **Server Components** : utiliser `@/lib/api-server` (`createServerApiClient(locale)`) qui appelle `API_INTERNAL_URL` en transférant explicitement les en-têtes `Cookie` et `Accept-Language`.
- Ne jamais créer de route `/api/auth` dans `apps/web` : NestJS reste l'unique source de vérité auth.

## TanStack Query, Mises à jour optimistes & Cache public (`'use cache'`)

- Toutes les requêtes client passent par TanStack Query + le client typé `@street-fut/shared`.
- Clés de cache structurées par domaine et locale : `['tournaments', slug, locale]`, `['match', matchId]`, `['standings', tournamentId]`.
- **Pages publiques SSR/ISR (`apps/web/src/lib/public-tournaments-cache.ts`)** : utiliser `'use cache'`, `cacheLife('minutes')` et `cacheTag('tournaments', 'tournament:<slug>', 'tournament-id:<id>')` — en correspondance exacte avec `RevalidateWorker` (`POST /internal/revalidate` -> `revalidateTag(tag, { expire: 0 })`).
- **Back-office authentifié (`/dashboard/tournaments/[slug]`)** : utiliser `createServerApiClient(locale)` directement dans `<Suspense>` (sans `'use cache'`) afin de toujours lire l'état frais sans délai de cache.
- Sur l'interface arbitre (`/[locale]/referee/match/[id]`) :
  - Utiliser `onMutate` (`cancelQueries` + snapshot + mise à jour optimiste du score/timeline), `onError` (rollback uniquement sur erreur serveur définitive, pas sur mise en file hors-ligne), et `onSettled` / événements SSE pour réconcilier l'état canonique.
  - Chaque événement arbitral génère un `clientEventId` (UUID) côté client pour garantir l'idempotence lors de la resynchronisation.
  - **Piège reconnexion `online`** : dans le gestionnaire d'événement `window.addEventListener('online', ...)`, vérifier `navigator.onLine` (jamais une closure React `isOnline` potentiellement obsolète avant le re-render) avec un `useRef` anti-réentrance afin de vider la file IndexedDB immédiatement au retour du réseau.

## TanStack Table v9 (`@tanstack/react-table` 9.x)

- Pilote classements, stats joueurs, journaux de matchs et back-office `/[locale]/dashboard` via la primitive partagée `apps/web/src/components/data-table/data-table.tsx`.
- Utiliser la nouvelle API v9 `useTable({ features: dataTableFeatures, data, columns, ... })` (clé `features`, pas `_features`) + `<table.FlexRender header={header} />` / `<table.FlexRender cell={cell} />`, 100 % compatible React 19 + React Compiler sans avertissement ESLint.
- Définir les colonnes via `createDataTableColumnHelper<TRow>()` avec les libellés issus de `next-intl` (et `info.row.original.<field>` dans les cellules pour conserver le typage strict des enums/clés `next-intl`).
- Accessibilité tableaux : `<caption className="sr-only">`, `<th scope="col" aria-sort={...}>`, `<button aria-describedby={sortHintId}>` (ne pas utiliser `aria-description`, rejeté par `jsx-a11y`), région scrollable `role="region" tabIndex={0}` et annonce `role="status"`.
- Activer `manualSorting`, `manualPagination`, `manualFiltering` pour les tables pilotées par l'API (`GET /api/tournaments` avec `sortBy`/`sortOrder`/`search`/`format`/`page`/`limit`).

## Serwist PWA & Hors-ligne (Next.js 16 `cacheComponents: true`)

- **Compilation compatible `cacheComponents: true` + Turbopack** : ne pas utiliser `@serwist/turbopack` `createSerwistRoute` (ses exports `dynamic`/`revalidate` sont incompatibles avec `cacheComponents: true`). Compiler `apps/web/src/sw.ts` vers `apps/web/public/sw.js` via `apps/web/scripts/build-sw.mjs` (`serwist` + `esbuild`) et typage séparé `apps/web/tsconfig.sw.json` (`lib: ["ES2022", "WebWorker"]`, `src/sw.ts` exclu du `tsconfig.json` principal).
- Rendre `/[locale]/referee/match/[id]` installable (`/manifest.webmanifest`) et fonctionnel sans réseau 4G :
  - Pré-cacher le manifeste, les icônes et `.next/static/*` dans `public/sw.js` (gitignored, régénéré par `pnpm build`).
  - Ne **jamais** cacher `/api/auth/*`, `/api/realtime/*` (SSE) ni `/internal/*` (`NetworkOnly` strict).
  - Mettre en cache `NetworkFirst` les routes `/{fr,en}/referee/*` et `GET /api/matches/*` pour la consultation hors-ligne.
  - Stocker les mutations arbitrales hors-ligne dans IndexedDB (`apps/web/src/lib/offline-match-queue.ts`) avec `clientEventId` et rejouer séquentiellement en FIFO au retour du réseau (`online`).
- **Contrats OpenAPI dans `@street-fut/shared`** : le build de `packages/shared` doit toujours copier `src/openapi/schema.d.ts` vers `dist/openapi/schema.d.ts` afin de préserver l'inférence stricte dans `apps/web`.

## Design System Sportif, Marque Blanche & Espaces Cloisonnés `/[locale]/dashboard/*`

- **Identité visuelle officielle (`DESIGN.md`)** :
  - Polices Google Fonts dans `[locale]/layout.tsx` : **`Host_Grotesk`** (`--font-host-grotesk`, UI & logo) et **`Space_Grotesk`** (`--font-space-grotesk`, classe `.font-score` `tabular-nums` pour scores, chronomètres, ELO et numéros de maillot).
  - Palette Craie (`#f6f2e8`) / Gazon (`#4ab18b`, texte `#16201c`) / Flamme (`#c43d25`) en mode clair et **Night Stadium** (`#101614`) en mode sombre (`.dark` géré sans FOUC par script inline + `ThemeToggle`).
  - Logos canoniques optimisés dans `apps/web/public/brand/` (`StreetFutLogo`), icônes PWA dans `apps/web/public/icons/` et blasons générés via `TeamCrest`.
- **Marque blanche par organisation** : `<BrandThemeProvider branding={bundle.branding}>` surcharge dynamiquement `--primary`, `--primary-foreground` (contraste WCAG calculé via `pickAccessibleForeground`) et `--signal` dans le scope du portail tournoi (`data-white-label="true"`).
- **Audio & haptique terrain sans asset externe** : `apps/web/src/lib/sound-engine.ts` synthétise coups de sifflet, klaxon de but, alertes cartons, buzzer et clics tactiles via **Web Audio API** (100 % hors-ligne, contrôlé par `SoundToggle` et respectant `prefers-reduced-motion`).
- **Espace authentifié unifié et cloisonné sous `/[locale]/dashboard/*`** :
  - `dashboard/layout.tsx` charge `getServerAuthContext` dans `<Suspense>` et monte `DashboardNavSidebar` affichant **uniquement** les liens autorisés par `authContext.capabilities` + **`/[locale]/dashboard/profile`** (toujours accessible pour tout compte connecté).
  - Sous-routes dédiées : `/dashboard` (organisateur ou hub de rôles), `/dashboard/archives` (saisons, clonage inter-saisons et archives ZIP — organisateurs uniquement), `/dashboard/profile` (incluant `ApiKeysPanel` MCP si `canCommentate || canManageTournaments`), `/dashboard/referee`, `/dashboard/captain` (avec feuille de présence bloquant les suspendus), `/dashboard/player` (RSVP & disponibilité), `/dashboard/media` (avec `AnalyticsAssistantPanel` & `ApiKeysPanel`) & `/dashboard/media/match/[id]` (console Live Ticker Play-by-Play), `/dashboard/admin`, `/dashboard/checkin/[tournamentId]` (scanner QR hors-ligne) et `/dashboard/tournaments/[slug]` (onglets `Discipline`, `Sponsors`, `Billetterie QR`, `Affiches sociales`, `Notifications`, `Analyste IA`, `Import / Export`, `Litiges & audit`).
  - `apps/web/next.config.ts` active `output: 'standalone'` **uniquement** quand `NEXT_OUTPUT_STANDALONE === 'true'` (utilisé dans `deploy/docker/web.Dockerfile` sans impacter `next start` / Playwright / Vercel). `apps/web/vercel.json` applique `Cache-Control: no-cache` sur `/sw.js`.
  - Portail public `/[locale]/tournaments/[slug]` : onglet `Pronostics & MVP` (`pickem-mvp-panel.tsx` avec SSE `match.mvp_voted` et classement TanStack Table v9) et carte de compte-rendu IA bilingue (`match-recap-card.tsx`) dans `Direct Play-by-Play`.
  - Client auth (`apps/web/src/lib/auth-client.ts`) : inclut `apiKeyClient()` de `@better-auth/api-key/client` (version alignée `1.7.32` avec `better-auth`).
  - Arbitrage terrain `/referee/match/[id]` : `SignaturePad` tactile haute-DPI (`<canvas>` Pointer Events + file hors-ligne IndexedDB `RECORD_SIGNATURE`) et `MatchAbsencesFooter`.
- Consulter aussi les skills `next-cache-components-adoption`, `vercel-react-best-practices` et `modern-web-guidance`.
