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
3. **API Worker v12 (batch)**
   - En `pg-boss` v12, le callback de `boss.work<TPayload>(queue, async (jobs) => { ... })` reçoit un **tableau de jobs** (`Job<TPayload>[]`). Toujours itérer sur `jobs` ou déstructurer proprement.
4. **Idempotence & Déduplication**
   - Les retries garantissent une livraison *at-least-once* : chaque worker doit être **idempotent**.
   - Utiliser `singletonKey` pour éviter les doublons (ex. `elo:${matchId}`, `pdf:match-sheet:${matchId}:${locale}`, `revalidate:tournament:${slug}`).
   - Valider systématiquement `job.data` avec un schéma Zod avant traitement ; en cas de payload invalide non récupérable, journaliser l'erreur structurée et échouer proprement vers la dead-letter queue.
5. **Propagation obligatoire de la locale (`fr` | `en`)**
   - Tout job produisant un contenu destiné à un utilisateur (e-mails Magic Link, invitations d'organisation, feuilles de match PDF, licences, arbres de tournoi) doit embarquer explicitement `locale: AppLocale` (`'fr' | 'en'`), dérivé de `Accept-Language` ou de la préférence de l'utilisateur/tournoi.

## Templates `@react-pdf/renderer` multilingues (Phase 3+)

1. **Isolation de la boucle événementielle**
   - La génération PDF (`renderToBuffer`) s'exécute exclusivement dans un worker `pg-boss` (et dans un `worker_threads` si les arbres de tournoi sont volumineux), **jamais** dans un contrôleur HTTP synchrone bloquant.
2. **Traductions & Formatage**
   - Charger un dictionnaire typé `fr` / `en` dédié aux documents officiels (en-têtes, colonnes de feuille de match, légendes cartons/buts, zones de signature arbitre et capitaines).
   - Formater dates et scores avec `Intl.DateTimeFormat(locale, { timeZone })`.
3. **Contenu officiel & traçabilité**
   - Inclure sur chaque feuille de match générée : identifiant unique du match, tournoi, date/heure UTC + locale, composition des équipes, chronologie complète issue de `match_events`, nom/ID de l'arbitre ayant clôturé et horodatage de génération.
   - Stocker les métadonnées ou le flux généré de façon reproductible (même état de match + même locale -> même document).
