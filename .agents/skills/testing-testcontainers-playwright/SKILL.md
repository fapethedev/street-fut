---
name: testing-testcontainers-playwright
description: Conventions de tests d'intégration backend Vitest + Testcontainers PostgreSQL 18 et de tests E2E Playwright (multilingue fr/en, simulation hors-ligne Serwist, arbitrage, PDF et revalidation). À lire obligatoirement avant d'écrire ou corriger des tests.
---

# Tests d'intégration (Vitest + Testcontainers) & E2E (Playwright)

## Backend : Vitest 4 + Testcontainers PostgreSQL 18 (`apps/api`)

1. **Vérité PostgreSQL réelle sur Podman rootless ou OCI (jamais de mock SQL pour la logique métier)**
   - Utiliser `@testcontainers/postgresql` avec l'image OCI qualifiée **`docker.io/library/postgres:18.4`** (compatible Podman sans résolution interactive de noms courts).
   - Auto-détecter le socket Podman rootless (`${XDG_RUNTIME_DIR}/podman/podman.sock`) : si `DOCKER_HOST` n'est pas défini et que `podman.sock` existe, configurer `DOCKER_HOST=unix://<podman.sock>` et `TESTCONTAINERS_RYUK_DISABLED=true`.
   - Toujours arrêter explicitement le conteneur dans `afterAll(async () => { await container.stop(); })` afin de ne laisser aucun conteneur orphelin lorsque Ryuk est désactivé.
   - Appliquer les vraies migrations Drizzle (`migrate(db, { migrationsFolder: './drizzle' })`) au démarrage de la suite afin de valider la DDL réelle.
   - Isoler les cas de test par troncature contrôlée (`TRUNCATE ... RESTART IDENTITY CASCADE`) ou schéma/base par suite.
2. **Invariants obligatoires à tester sur PostgreSQL 18**
   - Contraintes `CHECK` natives : un match avec `home_team_id = away_team_id` ou un score négatif est rejeté par PostgreSQL (`23514`) et mappé en erreur HTTP 4xx propre.
   - *Window Functions* de classement : égalités de points, départage par différence de buts, buts marqués, confrontation directe, meilleurs buteurs/passeurs et indice ELO.
   - Cycle de vie & traçabilité : mise à jour du score dérivée de `match_events`, journalisation dans `audit_logs` lors d'une correction post-clôture.
   - Workers `pg-boss` : démarrage sur schéma `pgboss`, isolation vis-à-vis de `public`, exécution idempotente et retry.
   - Permissions Better Auth : vérification de `@AllowAnonymous`, `@Roles(['admin'])` vs `@OrgRoles(['organizer', 'referee', 'captain'])` contre de vraies sessions.
3. **Conventions Vitest ESM**
   - Utiliser `vi.fn()` / `vi.spyOn()`, jamais `jest.fn()`.
   - Imports relatifs avec extension `.js`.
   - Conserver des tests unitaires rapides (`*.spec.ts`) sans Docker pour les utilitaires purs (env schema, locale parser, algorithme Round-Robin, seeding bracket, parité des fichiers `messages/fr.json` & `messages/en.json`, parseurs CSV/XLSX sans SheetJS, helper TLS `pg-connection.util`, `EmailWorker` Resend/SMTP, `VercelBlobStorageAdapter`).
   - **Ports Playwright** : `apps/web/playwright.config.ts` conserve `:4000` par défaut (CI) et accepte `PLAYWRIGHT_API_PORT=4100` quand `:4000` est déjà occupé (en buildant `@street-fut/web` avec `API_INTERNAL_URL=http://127.0.0.1:4100`, puis en restaurant obligatoirement le build par défaut sur `http://localhost:4000/api/:path*`).

## Frontend & E2E : Playwright (`apps/web/e2e/`)

1. **Configuration production-build & Service Worker (`apps/web/playwright.config.ts`)**
   - Exécuter contre le vrai build compilé : `node ../api/dist/main.js` (avec `NODE_ENV=development` pour accepter les cookies Better Auth sur `http://localhost:3000` sans TLS et désactiver le rate-limit, tout en activant `PGBOSS_ENABLED=true` et `REALTIME_ENABLED=true`) et `pnpm exec next start -p 3000` (avec `NEXT_PUBLIC_SW_ENABLED=true` pour activer `public/sw.js`).
   - Appliquer les migrations Drizzle dans `apps/web/e2e/global-setup.ts` (`pnpm --filter @street-fut/api db:migrate`) avant le démarrage des serveurs.
   - Toujours activer `serviceWorkers: 'allow'` dans `use` pour permettre l'enregistrement Serwist et vérifier `navigator.serviceWorker.ready`.
   - Garder `apps/web/vitest.config.ts` scoppé sur `include: ['src/**/*.spec.ts']` afin que Vitest n'exécute jamais `e2e/*.spec.ts`.
2. **Parcours critiques obligatoires**
   - **Création de tournoi & organisation** (rôle `organizer`), inscription équipes/joueurs, génération du calendrier, tri/filtre TanStack Table, portail public + fiches équipes/joueurs + `/sitemap.xml`.
   - **Multilingue (`fr` / `en`)** : bascule de langue via le sélecteur UI (`LocaleSwitcher`), vérification des URL `/fr/...` et `/en/...`, absence de clés brutes non traduites et présence des balises `<link rel="alternate" hreflang="fr|en">`.
   - **Arbitrage mobile hors-ligne (Serwist)** :
     - Pré-chauffer `/fr/tournaments/[slug]` **avant** le match afin de prouver ensuite l'invalidation réelle du cache ISR par `revalidateTag`.
     - Viewport mobile (`390x844`, `hasTouch: true`), vérifier `navigator.serviceWorker.ready`.
     - Basculer hors-ligne avec `await context.setOffline(true)`, enregistrer 2 événements (but + carton), vérifier la mise à jour optimiste immédiate et la file locale (`2 actions en attente`).
     - Rétablir le réseau (`await context.setOffline(false)`), vérifier la synchronisation FIFO automatique sans doublon (`clientEventId`) après `page.reload()`, puis la clôture du match via `<dialog>`.
   - **Post-clôture** : génération et téléchargement de la feuille de match PDF (vérifier HTTP 200, `Content-Type: application/pdf`, taille > 1 Ko et octets `%PDF-`) et mise à jour immédiate du classement & des buteurs sur `/fr/tournaments/[slug]`.
3. **Bonnes pratiques anti-flakiness**
   - Isoler chaque run avec un identifiant unique (`Date.now().toString(36)` + suffixe aléatoire) pour les e-mails et slugs, et exécuter `workers: 1` sur la base locale partagée.
   - Toujours localiser par rôle accessible (`getByRole`, `getByLabel`) ou `data-testid` stable — jamais sur du texte dépendant d'une seule langue sans l'associer au test i18n.
   - Consulter aussi les skills `nestjs-testing` et `playwright-best-practices`.
