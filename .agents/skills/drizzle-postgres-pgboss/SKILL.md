---
name: drizzle-postgres-pgboss
description: Conventions PostgreSQL 18, Drizzle ORM et isolation du schéma pg-boss dans apps/api. À lire obligatoirement avant toute création ou modification de table, contrainte CHECK, index, migration Drizzle ou requête SQL à Window Functions (classements, buteurs, ELO).
---

# Drizzle ORM, PostgreSQL 18 & Isolation `pgboss`

## Règles de schéma (`apps/api/src/database/schema/`)

1. **Isolation stricte du schéma `public`**
   - `apps/api/drizzle.config.ts` doit impérativement déclarer `schemaFilter: ['public']`.
   - `pg-boss` gère seul le schéma `pgboss`. Ne jamais déclarer de tables `pgboss` dans Drizzle, et ne jamais utiliser `drizzle-kit push` en production.
2. **Types PostgreSQL 18 obligatoires**
   - Clés primaires métier : `uuid('id').primaryKey().default(sql\`uuidv7()\`)` (natif PostgreSQL 18, tri chronologique sans fragmentation B-tree).
   - Clés primaires Better Auth (`user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`) : conserver `text('id').primaryKey()` pour rester 100 % compatible avec l'adaptateur Better Auth ; les FK métier vers `user.id` ou `organization.id` utilisent donc `text(...)`.
   - Horodatages : toujours `timestamp('...', { withTimezone: true, mode: 'date' })` (`TIMESTAMPTZ` UTC), jamais `timestamp` sans fuseau.
   - Chaînes : `text(...)`, jamais `varchar(n)` arbitraire (utiliser `CHECK (length(col) <= n)` si une limite est requise).
   - Identifiants SQL en `snake_case` ; propriétés TypeScript Drizzle en `camelCase`.
3. **Indexation manuelle des clés étrangères**
   - PostgreSQL n'indexe pas automatiquement les colonnes FK. Ajouter un `index('<table>_<col>_idx').on(t.col)` pour chaque FK interrogée, ainsi que les index composites `(tournamentId, status)` ou `(matchId, occurredAt)` correspondant aux requêtes réelles.
4. **Contraintes `CHECK` natives & Enums stricts**
   - Utiliser `pgEnum` pour les cycles de vie stables : `match_status` (`SCHEDULED`, `LIVE`, `FINISHED`, `DISPUTED`), `tournament_format` (`LEAGUE`, `KNOCKOUT`), `tournament_status`, `match_event_type`, `app_locale`.
   - Garantir l'intégrité directement dans PostgreSQL via `check(...)` dans le 3e argument de `pgTable` :
     - `sql\`${t.homeTeamId} <> ${t.awayTeamId}\``
     - `sql\`${t.homeScore} >= 0 AND ${t.awayScore} >= 0\``
     - `sql\`${t.minute} IS NULL OR ${t.minute} >= 0\``
   - Toujours combiner `CHECK` avec `NOT NULL` quand `NULL` n'est pas souhaité (en SQL, `NULL` passe les `CHECK`).
5. **Traçabilité, Multi-Sports JSONB, Médias & Rate-Limiting 100 % PostgreSQL**
   - Chaque action arbitrale est insérée dans `match_events` avec `refereeUserId` et `occurredAt`.
   - Le score officiel d'un match (`home_score`, `away_score`, `period_scores jsonb`) découle du moteur pur partagé `computeMatchScoreFromEvents` (`@street-fut/shared`) appliqué à `rules_config jsonb` du tournoi (`GOALS`, `POINTS`, `SETS` sur 4 sports / 15 variantes).
   - Toute modification post-clôture (`FINISHED` / `DISPUTED`) écrit impérativement une entrée dans `audit_logs` dans la même transaction Drizzle (`db.transaction(async (tx) => ...)`).
   - **Stockage médias & marque blanche** : `media_assets` stocke par défaut les images validées (magic bytes PNG/JPEG/WebP, max 5 Mo, contrainte `CHECK` sur `size_bytes`) en `bytea` PostgreSQL (`StorageAdapter` abstrait basculable vers S3/R2 via `STORAGE_DRIVER=s3`) ; `organization_branding` stocke les couleurs `#RRGGBB` validées par `CHECK (~ '^#[0-9a-fA-F]{6}$')`.
   - **Rate-limiting sans Redis** : `throttler_entries` persiste les fenêtres `@nestjs/throttler` directement dans PostgreSQL (`PgThrottlerStorage` avec UPSERT atomique et fallback mémoire en mode hors-ligne).
   - **Logistique club, discipline, signatures & Live Ticker** : migration `0006` ajoutant `players.availability_status` (`AVAILABLE`/`INJURED`/`UNAVAILABLE`/`SUSPENDED`), `match_rsvps`, `match_lineups`, `player_suspensions` (`CHECK (matches_served <= matches_total)`), `match_signatures` (`signature_png bytea` <= 256 Ko + `score_sha256`), et `match_commentary` (refs `media_assets`).
   - **Sponsors, billetterie QR & notifications** : migration `0007` ajoutant `sponsors` (`tournament_id` nullable pour portée org), `ticket_tiers` (`CHECK (capacity IS NULL OR sold_count <= capacity)` + `currency ~ '^[A-Z]{3}$'`), `tickets` (`qr_token_hash` unique SHA-256 hex 64), `ticket_checkins` (`client_scan_id` unique), `push_subscriptions`, `notification_channels` et `notification_deliveries`.
   - **Fan Engagement, IA bilingue, analytics vectoriels & clés API** : migration `0008` ajoutant `apikey` (schéma exact `@better-auth/api-key` 1.7.32 avec `config_id`, `reference_id`, `permissions`, `metadata`), `match_predictions` (`UNIQUE(match_id, user_id)`), `match_mvp_votes` (2 index uniques partiels `voter_user_id` / `voter_fingerprint`), `match_recaps` (`UNIQUE(match_id, locale)`) et `analytics_embeddings`. Tant que le projet conserve l'image de base **`docker.io/library/postgres:18.4`** (sans extension `pgvector`), `embedding` utilise `real[] NOT NULL` avec `CHECK (cardinality(embedding) = 384)` et calcul cosinus SQL exact (`unnest ... WITH ORDINALITY` sur vecteurs normalisés L2), prêt à basculer vers `vector(384)` + HNSW dès que l'image `pgvector` sera disponible.
   - **Saisons & archives ZIP inter-saisons** : migration `0009` ajoutant `seasons` (`UNIQUE(organization_id, slug)`), `tournaments.season_id` (nullable `ON DELETE SET NULL`), et `season_archives` (`content bytea`, `summary_snapshot jsonb`, `CHECK` portée vs cible et `content IS NOT NULL` quand `READY` sur driver `postgres`).
   - **Connexions PostgreSQL managées (zéro liste d'hôtes codée en dur)** : `apps/api/src/database/pg-connection.util.ts` résout TLS uniquement depuis `PG_SSL` (`auto` | `true` | `false`) et le paramètre standard `sslmode=` de l'URL ; `drizzle.config.ts`, `pg-boss` et `LISTEN/NOTIFY` utilisent automatiquement `DATABASE_DIRECT_URL ?? DATABASE_URL`.

## Patterns SQL *Window Functions* (classements & stats)

Calculer classements, différences de buts, confrontations directes, meilleurs buteurs/passeurs et ELO directement dans PostgreSQL via CTE + *Window Functions* (`RANK()`, `DENSE_RANK()`, `SUM() OVER`) avec `db.execute(sql\`...\`)` ou vues matérialisées/requêtes typées :

```sql
WITH team_matches AS (
  SELECT
    m.tournament_id,
    m.home_team_id AS team_id,
    m.home_score AS goals_for,
    m.away_score AS goals_against,
    CASE WHEN m.home_score > m.away_score THEN 3
         WHEN m.home_score = m.away_score THEN 1 ELSE 0 END AS points
  FROM matches m
  WHERE m.tournament_id = $1 AND m.status = 'FINISHED'
  UNION ALL
  SELECT
    m.tournament_id,
    m.away_team_id AS team_id,
    m.away_score AS goals_for,
    m.home_score AS goals_against,
    CASE WHEN m.away_score > m.home_score THEN 3
         WHEN m.away_score = m.home_score THEN 1 ELSE 0 END AS points
  FROM matches m
  WHERE m.tournament_id = $1 AND m.status = 'FINISHED'
),
aggregated AS (
  SELECT
    t.id AS team_id,
    t.name AS team_name,
    COUNT(tm.team_id)::int AS played,
    COALESCE(SUM(tm.points), 0)::int AS points,
    COALESCE(SUM(tm.goals_for), 0)::int AS goals_for,
    COALESCE(SUM(tm.goals_against), 0)::int AS goals_against,
    COALESCE(SUM(tm.goals_for - tm.goals_against), 0)::int AS goal_difference
  FROM teams t
  LEFT JOIN team_matches tm ON tm.team_id = t.id
  WHERE t.tournament_id = $1
  GROUP BY t.id, t.name
)
SELECT
  *,
  RANK() OVER (ORDER BY points DESC, goal_difference DESC, goals_for DESC, team_name ASC)::int AS position,
  DENSE_RANK() OVER (ORDER BY points DESC, goal_difference DESC)::int AS dense_rank
FROM aggregated
ORDER BY position ASC, team_name ASC;
```

## Workflow de migrations & pièges à éviter

- Après chaque changement dans `apps/api/src/database/schema/` :
  1. Lancer `pnpm db:generate` et relire le SQL généré dans `apps/api/drizzle/`.
  2. Vérifier qu'aucune instruction ne touche le schéma `pgboss`.
  3. Appliquer avec `pnpm db:migrate` (et tester dans Vitest + Testcontainers).
- **Erreur `23505` / `23514` (unique / CHECK)** : ne pas pré-vérifier par un `SELECT` avant `INSERT` (race condition). Exécuter l'écriture, parcourir `error.cause` pour détecter le code PostgreSQL (`23505` -> `409 Conflict`, `23514` / `23503` -> `400 Bad Request` / `422`), puis mapper proprement.
- **Transactions courtes** : ne jamais appeler un service externe ou un envoi SMTP dans une transaction Drizzle ; utiliser `pg-boss` après commit (ou via le client SQL transactionnel de `pg-boss`).
- **Compatibilité `drizzle-kit` (CJS) avec `@street-fut/shared` (ESM)** : `drizzle-kit` charge les schémas via CommonJS ; conserver la condition `"default"` dans les `exports` de `packages/shared/package.json` afin que Node 24 résolve `@street-fut/shared` via `require(esm)` sans `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- Consulter aussi les skills complémentaires `postgresql-table-design`, `supabase-postgres-best-practices` et `nestjs-data`.
