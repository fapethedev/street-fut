<div align="center">

# Street-Fut

**Plateforme multilingue (`fr` / `en`) de gestion de tournois et de ligues (Sport & E-sport), conçue pour le terrain et 100 % centrée sur PostgreSQL 18.**

[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Turborepo](https://img.shields.io/badge/Turborepo-pnpm-EF4444?logo=turborepo&logoColor=white)](https://turbo.build/)

[Aperçu](#aperçu) • [Architecture](#architecture) • [Démarrage rapide](#démarrage-rapide) • [Commandes](#commandes) • [Variables d'environnement](#variables-denvironnement) • [Feuille de route](#feuille-de-route)

</div>

---

## Aperçu

**Street-Fut** est un monorepo TypeScript full-stack pensé pour la production, sans dépendance Redis : le stockage relationnel, les sessions et le rate-limiting d'authentification, les files de tâches asynchrones (`pg-boss`), les classements analytiques (*Window Functions* SQL) et la diffusion temps réel (`LISTEN/NOTIFY` + SSE) reposent exclusivement sur **PostgreSQL 18**.

### Points clés

- **100 % PostgreSQL 18, zéro Redis** — Drizzle ORM sur le schéma `public` (`uuidv7()`, enums stricts, contraintes `CHECK` natives, médias `bytea`, rate-limiting `throttler_entries`) et `pg-boss` v12 isolé dans le schéma `pgboss`.
- **Moteur multi-sports JSONB (4 sports · 15 variantes)** — Football (`11v11`, `Futsal`, `Beach Soccer`, `Super 7`, `Foot à 5`), Basketball (`5v5`, `3v3`, `1v1`), Volleyball (`Beach`, `Soft`, `Snow`) et Handball (`7v7`, `Beach Hand`, `4v4`, `11v11`), avec règles de score (`GOALS`, `POINTS`, `SETS`), périodes et événements autorisés validés par Zod.
- **Source unique d'authentification & profils cloisonnés** — Better Auth monté exclusivement sur NestJS (`@thallesp/nestjs-better-auth`) avec plugins `organization` (5 rôles : `organizer`, `referee`, `captain`, `player`, `commentator`), `admin` (super-administration isolée) et `magicLink`. Tous les profils authentifiés sont regroupés sous `/[locale]/dashboard/*` (incluant `/dashboard/profile`).
- **Identité sportive & marque blanche** — Direction artistique *Stadium Broadcast* (`Host Grotesk` & `Space Grotesk`, thèmes clair Craie / sombre Stade, effets sonores terrain Web Audio API, logos officiels Street-Fut jusque dans les PDF) et personnalisation couleurs/logo par organisation (`StorageAdapter` PostgreSQL par défaut ou S3/R2).
- **Contrats typés de bout en bout & sécurité production** — `@nestjs/swagger` + **Scalar** (`/docs`) -> `openapi-typescript`, erreurs RFC 7807 avec `x-request-id`, Helmet, rate-limiting PostgreSQL, reprise SSE `Last-Event-ID` et CI GitHub Actions.
- **Multilingue natif (`fr` / `en`) & terrain hors-ligne** — `next-intl` v4 sur Next.js 16 App Router (`src/proxy.ts`, `Cache Components`, `hreflang`), catalogue public `/[locale]/tournaments`, arbitrage PWA hors-ligne Serwist + Wake Lock API et feuilles de match PDF multilingues (`@react-pdf/renderer`).

---

## Architecture

```mermaid
flowchart LR
    Client["Navigateur & PWA Serwist (fr / en)"] -->|"/fr/*, /en/*, /sw.js"| Proxy["Next.js 16 src/proxy.ts (next-intl)"]
    Client -->|"/api/* (Cookie HttpOnly & SSE)"| Rewrites["Next.js rewrites"]
    Proxy --> Web["apps/web (@street-fut/web)"]
    Web -->|"API_INTERNAL_URL + Cookie + Accept-Language"| API["apps/api (@street-fut/api)"]
    Rewrites -->|"http://localhost:4000/api/*"| API

    subgraph Backend["NestJS 12 ESM"]
        API --> Auth["Better Auth (/api/auth/*)"]
        API --> Swagger["@nestjs/swagger + Scalar (/docs)"]
        API --> Drizzle["Drizzle ORM (public)"]
        API --> Realtime["RealtimeService (LISTEN/NOTIFY + @Sse)"]
        API --> Jobs["pg-boss v12 (pgboss)"]
        Jobs --> Pdf["DocumentPdfWorker (@react-pdf/renderer)"]
        Jobs --> Reval["RevalidateWorker"]
    end

    Drizzle --> PGPublic[("PostgreSQL 18 — public + bytea PDF")]
    Realtime <-->|"LISTEN / pg_notify"| PGPublic
    Jobs --> PGPgBoss[("PostgreSQL 18 — pgboss")]
    Jobs -->|"SMTP :1025"| Mailpit["Mailpit (:8025)"]
    Reval -->|"POST /internal/revalidate"| Web
    Swagger -->|"pnpm openapi:generate"| Shared["packages/shared (@street-fut/shared)"]
    Shared --> Web
```

### Structure du monorepo

| Package | Rôle | Stack principale |
| --- | --- | --- |
| [`apps/web`](apps/web) | Frontend App Router multilingue, portail public SEO, arbitrage terrain & dashboard | Next.js 16.5, React 19, `next-intl` v4, Tailwind CSS 4, shadcn/ui, TanStack Query, TanStack Table v9, Serwist |
| [`apps/api`](apps/api) | API REST/SSE modulaire, auth Better Auth (+ clés API), IA/analytics, workers `pg-boss` et génération OpenAPI | NestJS 12 (ESM), Drizzle ORM, `pg-boss` v12, Better Auth (`@better-auth/api-key`), Zod 4, Scalar |
| [`apps/mcp`](apps/mcp) | Serveur MCP (`:4200/mcp` HTTP Streamable & STDIO) sécurisé par clés API Better Auth (6 outils) | `xmcp` 1.17.0, `@xmcp-dev/compiler`, Zod 4, `@street-fut/shared` |
| [`packages/shared`](packages/shared) | Constantes (`LOCALES`, statuts, files), schémas Zod, permissions RBAC et client HTTP typé | `openapi-typescript`, `openapi-fetch`, Zod 4, Better Auth Access Control |
| [`.agents/skills`](.agents/skills) | Base de skills modulaires guidant les agents IA (indexés dans [`AGENTS.md`](AGENTS.md)) | Standard ouvert Agent Skills |

> [!IMPORTANT]
> **Isolation des schémas PostgreSQL** : `apps/api/drizzle.config.ts` restreint strictement Drizzle Kit via `schemaFilter: ['public']`. Le schéma `pgboss` est géré exclusivement par `pg-boss` au démarrage de l'API.

---

## Démarrage rapide

### Prérequis

- **Node.js** `>= 22.12.0`
- **pnpm** `>= 10.0.0` (testé avec `12.15.0`)
- **Podman** (`podman compose`, recommandé en mode rootless) ou **Docker** + Compose (PostgreSQL `18.4` + Mailpit `v1.35.1`)

### Installation et lancement local

1. **Installer les dépendances du workspace** :

   ```bash
   pnpm install
   ```

2. **Configurer l'environnement local** :

   ```bash
   cp .env.example .env
   ```

   > [!TIP]
   > Pour générer un secret robuste pour `BETTER_AUTH_SECRET` (32 caractères minimum), exécutez `openssl rand -base64 32`.

3. **Démarrer PostgreSQL 18 et Mailpit** :

   ```bash
   pnpm infra:up
   ```

4. **Appliquer les migrations Drizzle** :

   ```bash
   pnpm db:migrate
   ```

5. **Lancer l'application complète en développement** :

   ```bash
   pnpm dev
   ```

### Services locaux

| Service | URL |
| --- | --- |
| Application Web (`fr` / `en`) | `http://localhost:3000/fr` · `http://localhost:3000/en` |
| API NestJS (proxifiée via `/api/*` côté Web) | `http://localhost:4000` |
| Documentation API interactive (**Scalar**) | `http://localhost:4000/docs` |
| Spécification OpenAPI brute | `http://localhost:4000/openapi.json` |
| Boîte mail locale (**Mailpit**) | `http://localhost:8025` (SMTP sur `:1025`) |

---

## Commandes

Toutes les commandes s'exécutent depuis la racine du dépôt :

| Commande | Description |
| --- | --- |
| `pnpm dev` | Démarre `apps/api` (`:4000`) et `apps/web` (`:3000`) en mode watch via Turborepo |
| `pnpm build` | Compile `@street-fut/shared`, `@street-fut/api` et `@street-fut/web` dans l'ordre du graphe |
| `pnpm typecheck` | Exécute `next typegen` et la vérification TypeScript stricte sur tout le monorepo |
| `pnpm lint` | Lance `oxlint --type-aware` (`apps/api`), `eslint` (`apps/web`) et `tsc --noEmit` (`packages/shared`) |
| `pnpm test` | Exécute les suites de tests unitaires Vitest sur les 3 packages |
| `pnpm test:integration` | Exécute les tests d'intégration API Vitest + Testcontainers PostgreSQL 18 (compatible Podman rootless) |
| `pnpm test:e2e` | Exécute les suites E2E complètes (Supertest côté API et Playwright Chromium multilingue/hors-ligne côté Web) |
| `pnpm test:e2e:web` | Exécute uniquement la suite E2E Playwright (`apps/web/e2e/`) |
| `pnpm db:generate` | Génère une nouvelle migration SQL Drizzle dans `apps/api/drizzle/` (`public` uniquement) |
| `pnpm db:migrate` | Applique les migrations Drizzle sur PostgreSQL 18 |
| `pnpm db:studio` | Ouvre Drizzle Studio |
| `pnpm openapi:generate` | Émet `apps/api/openapi.json`, régénère `packages/shared/src/openapi/schema.d.ts` et rebuilde `@street-fut/shared` |
| `pnpm infra:up` / `pnpm infra:down` | Démarre / arrête les conteneurs PostgreSQL 18 et Mailpit (`podman compose` ou `docker compose`) |

> [!NOTE]
> `pnpm openapi:generate` fonctionne entièrement hors-ligne (`PGBOSS_ENABLED=false`) sans nécessiter de base PostgreSQL démarrée. Exécutez cette commande après toute modification de contrôleur ou DTO NestJS.

---

## Variables d'environnement

Le fichier [`.env.example`](.env.example) recense toutes les variables validées au démarrage par Zod (`apps/api/src/config/env.schema.ts`) :

| Variable | Défaut (dev) | Rôle |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/street_fut` | Chaîne de connexion PostgreSQL 18 (Drizzle + `pg-boss`) |
| `PORT` | `4000` | Port d'écoute de l'API NestJS |
| `PGBOSS_ENABLED` | `true` | Active/désactive les workers `pg-boss` (`false` pour les scripts offline) |
| `BETTER_AUTH_SECRET` | *(requis, >= 32 car.)* | Secret de signature et chiffrement Better Auth |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Origine publique (Next.js) pour les cookies same-origin et liens magiques |
| `WEB_APP_URL` | `http://localhost:3000` | Origine autorisée CORS et liens dans les e-mails |
| `API_INTERNAL_URL` | `http://localhost:4000` | URL interne NestJS utilisée par les `rewrites` et *Server Components* Next.js |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` | `localhost` / `1025` / `no-reply@street-fut.local` | Transport SMTP local (Mailpit) pour les e-mails localisés |
| `REVALIDATE_SECRET` | *(dev default)* | Secret de revalidation ciblée (`revalidateTag`) entre NestJS et Next.js |
| `AI_PROVIDER` | `deterministic` | Fournisseur IA pour résumés & embeddings 384-dim (`deterministic`, `gemini`, `openai`, `ollama`) |
| `MCP_PORT` | `4200` | Port HTTP Streamable du serveur MCP (`apps/mcp`, `/mcp`) |
| `EMAIL_DRIVER` / `RESEND_API_KEY` | `auto` / *(optionnel)* | `auto` choisit **Resend** dès que `RESEND_API_KEY` est défini (prod Docker & Vercel), sinon SMTP (**Mailpit** en local) |
| `DATABASE_DIRECT_URL` / `PG_SSL` | *(optionnel)* / `auto` | URL directe non poolée (migrations, `pg-boss`, `LISTEN/NOTIFY`) et mode TLS générique (`auto`/`true`/`false`) |
| `STORAGE_DRIVER` / `BLOB_READ_WRITE_TOKEN` | `postgres` / *(optionnel)* | Stockage médias : `postgres` (`bytea`), `s3` (S3/R2/DO Spaces) ou `vercel-blob` |
| `PGBOSS_MODE` / `CRON_SECRET` | `auto` / *(optionnel)* | `worker` (Docker/dev) ou `serverless` (Vercel Fluid Compute + Cron `/api/internal/jobs/drain`) |

## Déploiement en production (3 modes)

Consultez le guide complet [`deploy/DEPLOYMENT.md`](deploy/DEPLOYMENT.md) couvrant **`web`**, **`api`** et **`mcp`** :

1. **Mode 1 — Dockerfiles individuels** (`deploy/docker/{web,api,mcp}.Dockerfile`) : presets inclus pour **Railway**, **Fly.io**, **DigitalOcean App Platform** et **Dokploy (mode App)**.
2. **Mode 2 — Docker Compose** ([`docker-compose.prod.yml`](docker-compose.prod.yml)) : prêt pour **Dokploy**, **Coolify**, **Portainer** et VPS Docker/Podman (profils optionnels `edge` Caddy TLS et `backup` `pg_dump`).
3. **Mode 3 — 100 % Vercel** (`apps/{web,api,mcp}/vercel.json` + variante optionnelle **Vercel Services** [`deploy/vercel/services.vercel.json`](deploy/vercel/services.vercel.json)) : Next.js 16 + NestJS Fluid Compute + `xmcp build --vercel`, compatibles avec **Neon DB** / PostgreSQL managé, **Vercel Blob Storage** et **Resend**.

---

## Gouvernance & Agent Skills

Le dépôt suit le standard **Agent Skills** pour garantir la cohérence architecturale :

- [`AGENTS.md`](AGENTS.md) (avec lien symbolique [`CLAUDE.md`](CLAUDE.md)) documente les règles non négociables, les commandes et l'index des skills.
- Les 5 skills projet dans `.agents/skills/` couvrent :
  - [`drizzle-postgres-pgboss`](.agents/skills/drizzle-postgres-pgboss/SKILL.md)
  - [`nestjs-better-auth-openapi`](.agents/skills/nestjs-better-auth-openapi/SKILL.md)
  - [`nextjs-intl-tanstack-serwist`](.agents/skills/nextjs-intl-tanstack-serwist/SKILL.md)
  - [`pgboss-react-pdf`](.agents/skills/pgboss-react-pdf/SKILL.md)
  - [`testing-testcontainers-playwright`](.agents/skills/testing-testcontainers-playwright/SKILL.md)

---

## Feuille de route

- [x] **Phase 1 — Socle, Skills, Auth, i18n & Contrats** : monorepo Turborepo/`pnpm`, `AGENTS.md` + 5 skills, PostgreSQL 18 + Mailpit (Podman/Docker Compose), schéma Drizzle initial (`public`) + isolation `pg-boss` (`pgboss`), Better Auth RBAC (`organization`/`admin`/`magicLink`), `next-intl` v4 + `proxy.ts` + `rewrites`, pipeline `@nestjs/swagger` -> Scalar -> `openapi-typescript`.
- [x] **Phase 2 — Cœur métier & Tests SQL** : CRUD tournois/équipes/joueurs/matchs, génération *Round-Robin* et arbres éliminatoires (*seeding*), cycle de vie d'arbitrage idempotent + litiges & `audit_logs`, classements (H2H + forme), meilleurs buteurs & ELO par *Window Functions* SQL, tests d'intégration Vitest + Testcontainers PostgreSQL 18 (Podman rootless).
- [x] **Phase 3 — Arbitrage PWA, Temps réel & PDF** : interface `/[locale]/referee/match/[id]` mobile-first hors-ligne avec Serwist (`public/sw.js` + file IndexedDB FIFO) et mutations optimistes TanStack Query, flux SSE live (`LISTEN/NOTIFY`), workers `pg-boss` v12 générant les PDF multilingues (`@react-pdf/renderer`, stockage PostgreSQL `bytea`), e-mails localisés et revalidation Next.js 16 (`/internal/revalidate`).
- [x] **Phase 4 — Portail public & E2E** : pages publiques SSR/ISR (`'use cache'`, `revalidateTag`, `hreflang`, fiches équipes/joueurs et `/sitemap.xml`), tableaux TanStack Table v9, back-office organisateur `/[locale]/dashboard` (organisations, tournois triés serveur, inscriptions, arbitres, PDF, litiges/audit et invitations) et suite E2E Playwright Chromium (bascule `fr`/`en` et arbitrage mobile hors-ligne Serwist).
- [x] **Phase 5 — Multi-Sports, Identité Sportive, Marque Blanche & Profils Cloisonnés (`v1.1.0`)** : moteur multi-sports JSONB (4 sports / 15 variantes), adaptateur médias `StorageAdapter` (PostgreSQL `bytea` / S3) & marque blanche WCAG, refonte UI *Stadium Broadcast* avec logos officiels, polices `Host Grotesk` / `Space Grotesk`, mode sombre Stade, effets sonores Web Audio API, espace unifié cloisonné sous `/[locale]/dashboard/*` (dont `/dashboard/profile`), durcissement sécurité API (Helmet, `PgThrottlerStorage`, RFC 7807, SSE `Last-Event-ID`), CI GitHub Actions et `CHANGELOG.md`.
- [x] **Phase 6 — Logistique Club (RSVP), Discipline Automatique, Signatures Tactiles & Live Ticker (`v1.2.0`)** : RSVP avant-match & feuilles de présence (`RsvpModule`, `/dashboard/player`, `/dashboard/captain`), moteur disciplinaire `pg-boss` & blocage HTTP `409` des joueurs suspendus (`DisciplineModule`), pad de signature tactile haute-DPI hors-ligne avec SHA-256 & injection PNG dans les PDF `@react-pdf/renderer` (`SignaturesModule`), console Play-by-Play média avec photos terrain (`/dashboard/media/match/[id]`) et flux public fusionné SSE (`CommentaryModule`).
- [x] **Phase 7 — Sponsors, Affiches `next/og`, Billetterie QR Hors-Ligne & Notifications (`v1.3.0`)** : `SponsorsModule` avec bandeau partenaires sur le portail public, les cartes OG et les PDF officiels, 4 routes `next/og` Satori (`16:9` / `1:1` / `9:16`, `fr`/`en`) + Studio média, billetterie QR Ed25519 (`pass.pdf`, interface `PaymentProvider`, réclamation publique gratuite) avec scanner PWA hors-ligne `/dashboard/checkin/[tournamentId]` (`jsqr` + IndexedDB + synchro anti-doublon), et notifications multi-canaux `pg-boss` (Web Push VAPID dans Serwist, Discord, Telegram, WhatsApp, HMAC).
- [x] **Phase 8 — Fan Engagement, IA Bilingue, Analytics & Serveur MCP (`v1.4.0`)** : pronostics Pick'em (verrouillage `LIVE`, scoring auto `3/1/0`, *Window Functions*) & vote Homme du Match MVP (SSE `match.mvp_voted`), worker `pg-boss` `ai.generate-match-recap` (`fr`/`en` + `DeterministicAiProvider` / Gemini / OpenAI / Ollama), analyste SQL encadré en langage naturel + similarité cosinus 384-dim dans PostgreSQL 18 (`real[]` prêt à migrer `pgvector`), clés API `@better-auth/api-key` scopées et serveur MCP `apps/mcp` (`xmcp` 1.17.0, 6 outils, HTTP `:4200/mcp` & STDIO).
- [x] **Phase 9 — Import/Export CSV/Excel, Archivage & Déploiement 3 Modes (`v1.5.0`)** : importateur CSV/XLSX (`read-excel-file` / `write-excel-file`, sans SheetJS) validé par Zod avec prévisualisation d'erreurs et commit atomique, export protégé anti-injection CSV, gestion des saisons & clonage inter-saisons (`/[locale]/dashboard/archives`), worker `pg-boss` d'archives ZIP (`fflate` : JSON + CSV + XLSX + PDF), **Resend** (prod Docker & Vercel) / Mailpit (dev), adaptateurs PostgreSQL SSL générique & Vercel Blob Storage, et **3 modes de déploiement** complets (`Dockerfiles`, `Docker Compose`, `100 % Vercel`).
