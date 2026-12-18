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
   - Conserver des tests unitaires rapides (`*.spec.ts`) sans Docker pour les utilitaires purs (env schema, locale parser, algorithme Round-Robin, seeding bracket, parité des fichiers `messages/fr.json` & `messages/en.json`).

## Frontend & E2E : Playwright (`apps/web` / `e2e/`)

1. **Parcours critiques obligatoires (Phase 4)**
   - **Création de tournoi & organisation** (rôle `organizer`) et génération du calendrier.
   - **Multilingue (`fr` / `en`)** : bascule de langue via le sélecteur UI, vérification des URL `/fr/...` et `/en/...`, absence de clés brutes non traduites et présence des balises `hreflang`.
   - **Arbitrage mobile hors-ligne (Serwist)** :
     - Viewport mobile (`390x844`).
     - Charger `/fr/referee/match/[id]`, basculer hors-ligne avec `await context.setOffline(true)`.
     - Enregistrer 2 événements de match (but, carton), vérifier la mise à jour optimiste immédiate et la file locale.
     - Rétablir le réseau (`await context.setOffline(false)`), vérifier la synchronisation automatique sans doublon (`clientEventId`), puis la clôture du match.
   - **Post-clôture** : génération et téléchargement de la feuille de match PDF (vérifier `Content-Type: application/pdf` et taille non nulle) et mise à jour immédiate du classement sur la page publique `/[locale]/tournaments/[slug]` après `revalidateTag`.
2. **Bonnes pratiques anti-flakiness**
   - Toujours localiser par rôle accessible (`getByRole`, `getByLabel`) ou `data-testid` stable — jamais sur du texte dépendant d'une seule langue sans l'associer au test i18n.
   - Consulter aussi les skills `nestjs-testing` et `playwright-best-practices`.
