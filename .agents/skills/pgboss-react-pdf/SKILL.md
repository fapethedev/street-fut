---
name: pgboss-react-pdf
description: Conventions des files transactionnelles pg-boss v12 (schéma pgboss) et de génération de PDF multilingues avec @react-pdf/renderer côté NestJS. À lire obligatoirement avant de créer un job asynchrone, un worker d'e-mail/revalidation/ELO ou un template PDF dans apps/api.
---

# Workers `pg-boss` v12 & Génération PDF `@react-pdf/renderer`

## Conventions `pg-boss` v12 (`apps/api/src/modules/jobs/`)

1. **Schéma dédié & cycle de vie NestJS**
   - Toujours initialiser `new PgBoss({ connectionString, schema: 'pgboss' })`.
   - Démarrer via `await boss.start()` dans `onModuleInit()` (désactivable via `PGBOSS_ENABLED=false` pour les scripts CLI offline comme `openapi:emit`).
   - Arrêter proprement via `await boss.stop()` dans `onApplicationShutdown()` (`app.enableShutdownHooks()` activé dans `main.ts`).
2. **Création explicite des files (requis en `pg-boss` v10+/v12)**
   - Enregistrer chaque nom de file dans `JOB_QUEUES` (`@street-fut/shared`).
   - Appeler `await boss.createQueue(queueName, { retryLimit, retryDelay, retryBackoff: true, deadLetter })` avant tout `send()` ou `work()`.
3. **Enregistrement modulaire des workers & API v12 (batch)**
   - En `pg-boss` v12, le callback de `boss.work<TPayload>(queue, async (jobs) => { ... })` reçoit un **tableau de jobs** (`Job<TPayload>[]`). Toujours itérer sur `jobs` ou déstructurer proprement.
   - Pour éviter toute dépendance circulaire entre `JobsModule` (`@Global()`) et les modules métier (`DocumentsModule`, etc.), chaque worker enregistre son handler via `jobsService.registerWorker(queue, handler)` dans `onModuleInit()`, et `JobsService` attache tous les workers dans `onApplicationBootstrap()`.
4. **Idempotence & Déduplication**
   - Les retries garantissent une livraison *at-least-once* : chaque worker doit être **idempotent**.
   - Utiliser `singletonKey` pour éviter les doublons (ex. `elo:${matchId}`, `pdf:match-sheet:${matchId}:${locale}`, `revalidate:tournament:${slug}`).
   - Valider systématiquement `job.data` avec un schéma Zod avant traitement ; en cas de payload invalide non récupérable, journaliser l'erreur structurée et échouer proprement vers la dead-letter queue.
5. **Propagation obligatoire de la locale (`fr` | `en`)**
   - Tout job produisant un contenu destiné à un utilisateur (e-mails Magic Link, invitations d'organisation, feuilles de match PDF, licences, arbres de tournoi) doit embarquer explicitement `locale: AppLocale` (`'fr' | 'en'`), dérivé de `Accept-Language` ou de la préférence de l'utilisateur/tournoi.

## Templates `@react-pdf/renderer` multilingues (NestJS 12 ESM)

1. **Isolation de la boucle événementielle & stockage PostgreSQL**
   - La génération PDF (`renderToBuffer`) s'exécute exclusivement dans le worker `pg-boss` `DocumentPdfWorker` (`document.generate-pdf`), **jamais** dans un contrôleur HTTP synchrone bloquant.
   - Les PDF générés sont persistés dans `public.documents` (`content bytea`, `size_bytes`, `status = 'READY'`) et servis via `StreamableFile` (`application/pdf`, `Content-Disposition` sanitisé). Ne jamais inclure `content` dans les requêtes de listing.
   - `apps/api/tsconfig.json` active `"jsx": "react-jsx"` ; appeler directement les fonctions template retournant `<Document>` (ex. `renderToBuffer(MatchSheetDocument({ data }))`) pour respecter le typage strict `ReactElement<DocumentProps>`.
2. **Traductions & Formatage**
   - Maintenir la parité stricte `fr` / `en` dans `apps/api/src/modules/documents/i18n/pdf-messages.ts` (vérifiée par test unitaire) et formater dates/heures avec `Intl.DateTimeFormat(..., { timeZone: 'UTC' })`.
3. **Contenu officiel & traçabilité**
   - Inclure sur chaque feuille de match générée : identifiant unique du match, tournoi, organisation, compositions (rôles `match_lineups`), chronologie complète issue de `match_events`, journal d'audit post-clôture le cas échéant, **bloc réglementaire des joueurs blessés/indisponibles/suspendus**, arbitre et **images PNG des 3 signatures tactiles + empreinte SHA-256**.
   - File disciplinaire `discipline.evaluate-match` (`EvaluateDisciplineWorker`) déclenchée à chaque transition `FINISHED` (avec marqueur d'idempotence `DISCIPLINE_EVALUATED` dans `audit_logs`) pour créer les suspensions automatiques et décrémenter les matchs purgés.
   - File notifications `notification.dispatch` (`NotificationDispatchWorker`) : diffuse Web Push VAPID (mode `SKIPPED` sans clé, purge auto `404`/`410`) et webhooks localisés (`DISCORD`, `TELEGRAM`, `WHATSAPP`, `CUSTOM_WEBHOOK` signé HMAC `X-Street-Fut-Signature`) avec journalisation dans `notification_deliveries`.
   - File IA `ai.generate-match-recap` (`GenerateMatchRecapWorker`, `singletonKey: ai:recap:${matchId}`) : déclenchée à la clôture `FINISHED`, produit les résumés `fr` et `en` dans `match_recaps`, indexe les embeddings normalisés L2 (384 dimensions) dans `analytics_embeddings` (commentaires média inclus) et supporte `AI_PROVIDER=deterministic` (défaut hors-ligne), `gemini`, `openai` ou `ollama` avec fallback automatique.
   - File archives `archive.build-bundle` (`BuildArchiveWorker`) : assemble via `fflate` un `.zip` complet (`manifest.json`, `snapshot.json`, `csv/*.csv`, `xlsx/*.xlsx`, `pdfs/*.pdf` READY) persisté en `bytea` dans `season_archives`.
   - **E-mails `EmailWorker` (Mailpit dev vs Resend prod)** : `EMAIL_DRIVER=auto` sélectionne automatiquement **Resend** (`https://api.resend.com/emails` + en-tête `Idempotency-Key` anti-doublon) dès que `RESEND_API_KEY` est défini (Docker & Vercel), sinon SMTP (**Mailpit** local ou SMTP TLS authentifié via `SMTP_USER`/`SMTP_PASS`/`SMTP_SECURE`).
   - **Mode `pg-boss` `serverless` (Vercel Fluid Compute)** : `PGBOSS_MODE=auto` bascule vers `serverless` sous `VERCEL=1` (`supervise: false`, flush `waitUntil`, et drain explicite via `GET/POST /api/internal/jobs/drain` sécurisé par `CRON_SECRET` en `timingSafeEqual` utilisant les signatures v12 `boss.fetch(queue, { batchSize })`, `boss.complete(queue, id)` et `boss.fail(queue, id, data)`).
   - Bandeau **« Partenaires officiels »** (`PdfSponsorsStrip`) partagé sur les 3 templates PDF (`MATCH_SHEET`, `PLAYER_LICENSE`, `TOURNAMENT_BRACKET`) ainsi que sur le billet imprimable `TicketPassDocument` (`qrcode` PNG intégré).
   - Publier un événement `document.ready` via `RealtimeService` (`pg_notify`) dès passage à `READY` pour mettre à jour l'écran arbitre en direct.
