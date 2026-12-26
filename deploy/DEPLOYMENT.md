# Guide de déploiement Street-Fut (3 modes · 100 % PostgreSQL 18 · Zéro Redis)

Street-Fut propose **3 modes de déploiement** complets couvrant les 3 applications du monorepo (**`web`**, **`api`**, **`mcp`**) ainsi que l'intégration universelle **Resend** (production) / **Mailpit** (développement local), **PostgreSQL 18 managé** (TLS piloté par `sslmode` / `PG_SSL`, sans liste d'hôtes codée en dur) et **Vercel Blob / S3 / PostgreSQL `bytea`**.

---

## E-mails : Mailpit en local vs Resend en production (tous les modes)

Le worker `pg-boss` (`apps/api/src/modules/jobs/workers/email.worker.ts`) sélectionne automatiquement le transport grâce à **`EMAIL_DRIVER=auto`** :

- **Développement local** : sans `RESEND_API_KEY`, les e-mails passent par SMTP (**Mailpit** sur `localhost:1025`, interface `http://localhost:8025`).
- **Production (Dockerfiles, Docker Compose et Vercel)** : dès que **`RESEND_API_KEY`** est défini, tous les e-mails (Magic Link, invitations d'organisation, litiges, feuilles PDF) passent par **`https://api.resend.com/emails`** avec en-tête **`Idempotency-Key`** déterministe anti-doublon.
- **Fallback SMTP TLS authentifié** : définir `EMAIL_DRIVER=smtp`, `SMTP_HOST`, `SMTP_PORT` (`465` active TLS automatiquement), `SMTP_USER`, `SMTP_PASS`.

Variables recommandées en production :

```env
EMAIL_DRIVER=auto
RESEND_API_KEY=re_xxxxxxxxx
EMAIL_FROM=Street-Fut <no-reply@votre-domaine.fr>
EMAIL_REPLY_TO=support@votre-domaine.fr
```

---

## PostgreSQL 18 managé (TLS générique)

- `DATABASE_URL` : URL applicative (poolée ou directe).
- `DATABASE_DIRECT_URL` *(optionnel)* : URL directe non poolée, utilisée automatiquement par `drizzle-kit migrate`, `pg-boss` et `LISTEN/NOTIFY`.
- `PG_SSL` (`auto` | `true` | `false`, défaut `auto`) : en mode `auto`, TLS est activé uniquement si `DATABASE_URL` contient `sslmode=require|verify-full|verify-ca|no-verify`. Utiliser `PG_SSL=true` pour un hôte privé sans paramètre `sslmode`.
- `PG_SSL_REJECT_UNAUTHORIZED` (défaut `true`, automatiquement `false` si `sslmode=no-verify`).

---

## Mode 1 — Dockerfiles individuels (`web`, `api`, `mcp`)

Idéal pour **Dokploy (mode App)**, **Railway**, **Fly.io**, **DigitalOcean App Platform** ou **Render**.

| Application | Dockerfile | Port | Healthcheck | Note importante |
| --- | --- | --- | --- | --- |
| `apps/api` | `deploy/docker/api.Dockerfile` | `4000` | `/api/ready` | `RUN_MIGRATIONS_ON_STARTUP=true` exécute `drizzle-kit migrate` au démarrage |
| `apps/web` | `deploy/docker/web.Dockerfile` | `3000` | `/fr` | Passer `API_INTERNAL_URL` et `NEXT_PUBLIC_APP_URL` en build args (Next.js compile `rewrites()` au build) |
| `apps/mcp` | `deploy/docker/mcp.Dockerfile` | `4200` | `/health` | Pointer `API_INTERNAL_URL` vers l'API interne ou publique |

### Presets inclus

- **Railway** : `deploy/railway.{web,api,mcp}.json` (3 services depuis le même dépôt).
- **Fly.io** : `deploy/fly.{web,api,mcp}.toml` (lancer depuis `deploy/` : `fly deploy -c fly.api.toml --dockerfile docker/api.Dockerfile ..`).
- **DigitalOcean App Platform** : `deploy/do-app-spec.yaml` (`doctl apps create --spec deploy/do-app-spec.yaml`).
- **Dokploy (mode Application)** : créer 3 apps pointant sur la racine du dépôt avec les chemins `deploy/docker/{api,web,mcp}.Dockerfile`.

---

## Mode 2 — Docker Compose (`docker-compose.prod.yml`)

Idéal pour **Dokploy (mode Compose)**, **Coolify**, **Portainer** ou un **VPS Docker / Podman**.

```bash
# Sur Dokploy / Coolify (Traefik gère déjà les ports 80/443)
docker compose -f docker-compose.prod.yml up -d --build

# Sur un VPS nu (active Caddy TLS automatique + sauvegardes quotidiennes pg_dump)
docker compose -f docker-compose.prod.yml --profile edge --profile backup up -d --build
```

Services inclus : `postgres` (PG 18.4, surchargeable via `POSTGRES_IMAGE`), `migrate` (one-shot), `api` (Resend/SMTP, Blob/S3/PG, IA, VAPID pré-câblés), `web` (standalone), `mcp`, plus profils optionnels `caddy` (`edge`) et `pg-backup` (`backup`, rotation 14 jours + vérification `pg_restore --list`).

---

## Mode 3 — 100 % Vercel (`web` + `api` + `mcp`)

Architecture recommandée avec **Turborepo Remote Cache** (3 projets Vercel connectés au même dépôt Git, **zéro configuration dupliquée**) :

| Projet Vercel | Root Directory | Config incluse | Particularité |
| --- | --- | --- | --- |
| **Web** | `apps/web` | `apps/web/vercel.json` | Next.js 16 + `sw.js` `no-cache` + rewrites `/api/*` vers l'API Vercel |
| **API** | `apps/api` | `apps/api/vercel.json` + `src/vercel.ts` | NestJS sur **Fluid Compute** + `pg-boss` mode `serverless` (`supervise: false`, `waitUntil` + **Vercel Cron** `* * * * *` vers `/api/internal/jobs/drain` sécurisé par `CRON_SECRET`) |
| **MCP** | `apps/mcp` | `apps/mcp/vercel.json` | Sortie native **`xmcp build --vercel`** (Build Output API v3, `maxSubscriptions: 0` sous `VERCEL=1`) |

### Variante optionnelle : Vercel Services (`web` + `api` dans 1 seul projet)

Si vous souhaitez regrouper **`web` + `api`** dans un unique projet atomique (prévisualisations et rollbacks synchronisés) tout en laissant **`apps/mcp`** en projet Vercel séparé, copiez [`deploy/vercel/services.vercel.json`](vercel/services.vercel.json) en `vercel.json` à la racine du dépôt.

### Variables indispensables en Mode 3

- **Base de données** : connecter **Neon DB** (ou tout autre PostgreSQL 18 managé) → renseigner `DATABASE_URL` (poolé), `DATABASE_DIRECT_URL` (direct pour migrations/`pg-boss`/`LISTEN/NOTIFY`).
- **Stockage médias** : connecter **Vercel Blob Storage** → `STORAGE_DRIVER=vercel-blob`, `BLOB_READ_WRITE_TOKEN=...`.
- **E-mails** : `EMAIL_DRIVER=resend`, `RESEND_API_KEY=...`, `EMAIL_FROM=...`.
- **Jobs serverless** : `PGBOSS_MODE=auto` (basculé automatiquement en `serverless` sous `VERCEL=1`), `CRON_SECRET=<secret fort >= 32 car.>`.
- **CORS / Auth** : `BETTER_AUTH_URL`, `WEB_APP_URL`, `API_INTERNAL_URL` (URL du projet API), `TRUSTED_ORIGINS` (domaines de preview séparés par des virgules).
