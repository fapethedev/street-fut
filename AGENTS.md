# AGENTS.md — Street-Fut Monorepo Guide

Plateforme multilingue (`fr`, `en`) de gestion de tournois et de ligues (**Sport & E-sport**), orientée production, fiable sur le terrain et **100 % centrée sur PostgreSQL 18 (sans Redis)**.

---

## Architecture du monorepo (Turborepo + `pnpm`)

- `apps/web` (`@street-fut/web`) : Frontend **Next.js 16 (App Router)**, **`next-intl` v4**, Tailwind CSS v4, **shadcn/ui**, TanStack Query, TanStack Table et Serwist (PWA hors-ligne). Port dev : `3000`.
- `apps/api` (`@street-fut/api`) : Backend **NestJS 12 (ESM)** modulaire (`AuthModule`, `HealthModule`, `JobsModule`, `TournamentsModule`, `MatchesModule`, `StandingsModule`, `RealtimeModule`, `DocumentsModule`), **Drizzle ORM**, **`pg-boss` v12**, **Better Auth** (`@thallesp/nestjs-better-auth`), **`@nestjs/swagger`** + **Scalar** (`/docs`). Port dev : `4000`.
- `packages/shared` (`@street-fut/shared`) : Constantes de statuts et locales (`fr`, `en`), permissions RBAC partagées (`organizer`, `referee`, `captain`), schémas Zod communs, types **OpenAPI** auto-générés (`openapi-typescript`) et client **`openapi-fetch`** typé.
- `docker-compose.yml` : **PostgreSQL 18** (`5432`) + **Mailpit** (`1025` SMTP, `8025` UI). Aucune dépendance Redis.

---

## Commandes `pnpm` de référence

| Commande | Action |
| --- | --- |
| `pnpm docker:up` / `pnpm docker:down` | Démarre / arrête PostgreSQL 18 + Mailpit |
| `pnpm dev` | Lance l'API (`:4000`), le Web (`:3000`) et le watch du workspace via Turborepo |
| `pnpm build` | Compile `packages/shared`, `apps/api` et `apps/web` dans l'ordre du graphe |
| `pnpm typecheck` | Vérification TypeScript stricte sur tout le monorepo |
| `pnpm lint` | Lint oxlint (`apps/api`) et ESLint (`apps/web`) |
| `pnpm test` | Exécute les tests Vitest du monorepo |
| `pnpm test:e2e` | Exécute les suites E2E (Supertest / Playwright) |
| `pnpm db:generate` | Génère une migration Drizzle SQL dans `apps/api/drizzle/` (`public` uniquement) |
| `pnpm db:migrate` | Applique les migrations Drizzle sur PostgreSQL |
| `pnpm db:studio` | Ouvre Drizzle Studio |
| `pnpm openapi:generate` | Régénère `apps/api/openapi.json`, `packages/shared/src/openapi/schema.d.ts` et rebuilde `@street-fut/shared` |

---

## Règles d'architecture non négociables

1. **100 % PostgreSQL, zéro Redis** : stockage, sessions/rate-limit Better Auth, files asynchrones (`pg-boss` sur le schéma isolé `pgboss`), temps réel (`LISTEN/NOTIFY` + SSE) et classements (SQL *Window Functions*) s'appuient exclusivement sur PostgreSQL.
2. **Isolation `public` vs `pgboss`** : `apps/api/drizzle.config.ts` doit toujours conserver `schemaFilter: ['public']`. Ne jamais modéliser ni toucher le schéma `pgboss` dans Drizzle.
3. **Better Auth uniquement sur NestJS** : ne jamais monter de route handler Better Auth dans `apps/web`. Next.js proxifie `/api/*` vers NestJS via `rewrites` dans `apps/web/next.config.ts` et transfère explicitement `Cookie` + `Accept-Language` dans les *Server Components*.
4. **Zéro texte d'interface en dur** : toutes les chaînes UI dans `apps/web` passent par `next-intl` (`messages/fr.json` et `messages/en.json` en parité stricte de clés).
5. **Contrats OpenAPI synchronisés** : après toute création ou modification de route/DTO NestJS, exécuter **`pnpm openapi:generate`** et vérifier `pnpm typecheck`.
6. **ESM strict côté API** : `apps/api` est en `"type": "module"` (`NodeNext`). Les imports relatifs se terminent en `.js`, ne jamais utiliser `import type` sur un provider injecté par DI, et toujours utiliser `import.meta.dirname` au lieu de `__dirname`.

---

## Discipline Agent Skills

Avant d'intervenir sur un domaine technique :
1. **Lis toujours** le `SKILL.md` correspondant dans `.agents/skills/`.
2. Si une nouvelle convention d'architecture ou un piège récurrent émerge pendant le développement, **mets à jour le `SKILL.md` concerné** plutôt que de répéter la consigne dans le chat.
3. Si une technologie n'est pas couverte, utilise le skill `find-skills` pour rechercher un skill officiel compatible.

### Index des Skills projet (`.agents/skills/`)

| Skill | Chemin | Domaine couvert |
| --- | --- | --- |
| `drizzle-postgres-pgboss` | `.agents/skills/drizzle-postgres-pgboss/SKILL.md` | Schéma Drizzle (`public`), isolation `pgboss`, contraintes `CHECK`, SQL *Window Functions*, migrations |
| `nestjs-better-auth-openapi` | `.agents/skills/nestjs-better-auth-openapi/SKILL.md` | `@thallesp/nestjs-better-auth` (`@AllowAnonymous`, `@Session`, `@Roles`, `@OrgRoles`), Zod/Swagger, Scalar, `pnpm openapi:generate` |
| `nextjs-intl-tanstack-serwist` | `.agents/skills/nextjs-intl-tanstack-serwist/SKILL.md` | `next-intl` v4 + `proxy.ts`, Next.js 16 `cacheComponents`, forwarding `Cookie`/`Accept-Language`, TanStack Query/Table, Serwist PWA |
| `pgboss-react-pdf` | `.agents/skills/pgboss-react-pdf/SKILL.md` | Workers `pg-boss` v12 idempotents, retries/DLQ, propagation de locale et templates `@react-pdf/renderer` multilingues |
| `testing-testcontainers-playwright` | `.agents/skills/testing-testcontainers-playwright/SKILL.md` | Tests d'intégration Vitest + Testcontainers PostgreSQL 18 et scénarios E2E Playwright (i18n + offline Serwist) |

### Skills communautaires installés (complémentaires)

- Découverte : `find-skills`
- NestJS 12 : `nestjs`, `nestjs-feature`, `nestjs-data`, `nestjs-auth`, `nestjs-production`, `nestjs-testing`
- Better Auth : `better-auth-best-practices`, `better-auth-security-best-practices`, `organization-best-practices`, `create-auth`, `email-and-password-best-practices`, `two-factor-authentication-best-practices`
- PostgreSQL : `postgresql-table-design`, `supabase-postgres-best-practices`
- Next.js 16 & React : `next-cache-components-adoption`, `next-cache-components-optimizer`, `next-partial-prefetching-adoption`, `next-partial-prefetching-optimizer`, `vercel-react-best-practices`, `vercel-composition-patterns`, `modern-web-guidance`
- Qualité & UI : `playwright-best-practices`, `web-design-guidelines`, `impeccable`, `ui-ux-pro-max`, `design-taste-frontend`
