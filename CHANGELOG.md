# Changelog — Street-Fut

Toutes les évolutions notables de **Street-Fut** sont documentées dans ce fichier, organisées en notes de version orientées produit et mises à jour à la clôture de chaque jalon avant fusion vers `master`.

---

## [1.5.0] — 2026-12-26

Import/export de masse **CSV & Excel (`.xlsx`)** validé par Zod, **gestion des saisons, clonage inter-saisons & archives ZIP** (`pg-boss`), **Resend** pour les e-mails de production (Docker & Vercel), adaptateurs Cloud (**PostgreSQL SSL générique / `DATABASE_DIRECT_URL`**, **Vercel Blob Storage**) et **3 modes de déploiement** complets (`Dockerfiles`, `Docker Compose`, `100 % Vercel`).

### Nouvelles fonctionnalités

- **Importateur / Exportateur CSV & Excel (`ImportExportModule`)** :
  - Nouvel onglet **« Import / Export »** dans la console organisateur : modèles téléchargeables localisés (`fr`/`en`), glisser-déposer `.csv` (détection auto `,` / `;` + BOM UTF-8) et `.xlsx` (bibliothèques modernes **`read-excel-file`** / **`write-excel-file`**, zéro dépendance SheetJS vulnérable).
  - Prévisualisation ligne par ligne (table **TanStack Table v9**), mapping de colonnes configurable, détection des doublons intra-fichier/base et validation **Zod** (`@street-fut/shared`), suivie d'un **commit atomique en transaction PostgreSQL** journalisé dans `audit_logs`.
  - Exports effectifs protégés contre l'**injection de formules CSV** (`=`, `+`, `-`, `@`).
- **Saisons, clonage d'effectifs & archives ZIP (`pg-boss`)** :
  - Nouvelle page dédiée **`/[locale]/dashboard/archives`** (organisateurs uniquement) et rattachement optionnel des tournois aux saisons (`seasons`, `season_archives`, migration `0009_seasons_and_archives.sql`).
  - **Clonage inter-saisons** des équipes et joueurs avec remise automatique des disponibilités à **`AVAILABLE`** et choix de conservation ou réinitialisation de l'ELO à `1000`.
  - Worker **`archive.build-bundle`** générant en arrière-plan un bundle **`.zip`** (`fflate`) complet : `manifest.json` (empreintes SHA-256), `snapshot.json`, exports `csv/*.csv`, classeur multi-onglets `xlsx/*.xlsx` et tous les PDF officiels `READY`.
- **Transport e-mail production Resend & adaptateurs Cloud** :
  - **Resend** natif dans `EmailWorker` (`EMAIL_DRIVER=auto|resend|smtp`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, en-tête **`Idempotency-Key`** anti-doublon `pg-boss`) fonctionnant **sur Vercel ET dans toutes les versions dockerisées** ; **Mailpit** reste utilisé automatiquement en dev local et un fallback SMTP TLS authentifié reste disponible.
  - Support générique PostgreSQL managé (`DATABASE_DIRECT_URL` pour migrations, `pg-boss` et `LISTEN/NOTIFY` ; TLS piloté strictement par `sslmode=` ou `PG_SSL`, sans liste d'hôtes codée en dur).
  - Nouvel adaptateur **`VercelBlobStorageAdapter`** (`STORAGE_DRIVER=vercel-blob` via `@vercel/blob`) aux côtés de `postgres` et `s3`.
  - Mode **`pg-boss` `serverless`** (`supervise: false`, `waitUntil` via `@vercel/functions`, et endpoint **`/api/internal/jobs/drain`** protégé par `CRON_SECRET` pour Vercel Cron).
- **3 modes de déploiement (`web`, `api`, `mcp`)** :
  - **Mode 1 — Dockerfiles individuels** : `deploy/docker/{web,api,mcp}.Dockerfile` + presets **Railway** (`deploy/railway.*.json`), **Fly.io** (`deploy/fly.*.toml`), **DigitalOcean App Platform** (`deploy/do-app-spec.yaml`) et **Dokploy (mode App)**.
  - **Mode 2 — Docker Compose** : `docker-compose.prod.yml` (compatible **Dokploy**, **Coolify**, **Portainer**, VPS) avec profils optionnels `edge` (Caddy TLS) et `backup` (`pg_dump --format=custom`).
  - **Mode 3 — 100 % Vercel** : `apps/{web,api,mcp}/vercel.json` + `apps/api/src/vercel.ts` (**NestJS Fluid Compute**) + `xmcp build --vercel` + variante optionnelle **Vercel Services** (`deploy/vercel/services.vercel.json`), documentés dans [deploy/DEPLOYMENT.md](deploy/DEPLOYMENT.md).

---

## [1.4.0] — 2026-12-25

Engagement spectateur en direct (**Pronostics Pick'em & vote Homme du Match MVP**), comptes-rendus IA bilingues générés par `pg-boss`, **analyste statistique en langage naturel** avec recherche sémantique vectorielle dans PostgreSQL 18 et **serveur MCP (`apps/mcp` avec `xmcp`)** sécurisé par des clés API Better Auth.

### Nouvelles fonctionnalités

- **Pronostics (Pick'em) & vote Homme du Match (`FanEngagementModule`)** :
  - Nouvel onglet public **« Pronostics & MVP »** sur `/[locale]/tournaments/[slug]` : saisie des scores avant coup d'envoi (verrouillage automatique dès `LIVE` avec rejet `409 Conflict`), calcul automatique à la clôture et après correction (`3 pts` score exact, `1 pt` bonne issue, `0 pt` sinon), et **classement des pronostiqueurs** calculé par *Window Functions* SQL (`RANK()`, `DENSE_RANK()`).
  - Vote **Homme du Match (MVP)** ouvert dès les 10 dernières minutes de la rencontre et jusqu'à 15 minutes après le coup de sifflet final, anti-doublon par compte ou empreinte anonyme (`409 Conflict`) et barres de résultats en direct via **SSE (`match.mvp_voted`)**.
- **Comptes-rendus IA bilingues & analyste statistique (`AiModule`)** :
  - Worker `pg-boss` **`ai.generate-match-recap`** générant automatiquement à la clôture un résumé journalistique **`fr` + `en`** (faits marquants : remontée au score, efficacité par période, buteur décisif, discipline, MVP) affiché dans l'onglet **« Direct Play-by-Play »**.
  - **Analyste IA & Statistiques** dans la console organisateur (onglet **« Analyste IA »**) et `/[locale]/dashboard/media` : questions en langage naturel (`fr`/`en`) compilées vers 8 requêtes SQL paramétrées validées par Zod (**zéro SQL libre généré par LLM**) — dont *« Quelle équipe encaisse le plus de buts après la 75e minute ? »*, forme récente, discipline et menaces de suspension — complétées par une recherche cosinus sur vecteurs **384 dimensions** stockés dans `analytics_embeddings`.
  - Fonctionnement **100 % hors-ligne sans clé IA payante** grâce à `DeterministicAiProvider` (défaut `AI_PROVIDER=deterministic`), avec adaptateurs REST natifs prêts pour **`gemini`**, **`openai`** et **`ollama`** (fallback automatique).
- **Clés API Better Auth & serveur MCP (`@street-fut/mcp` avec `xmcp`)** :
  - Intégration du plugin **`@better-auth/api-key`** (aligné sur `better-auth@1.7.32`), panneau **`ApiKeysPanel`** dans `/[locale]/dashboard/profile` et `/[locale]/dashboard/media` (affichage unique de la clé `sfk_*`, extrait JSON prêt à coller pour Claude Desktop / Cursor, révocation instantanée).
  - Nouveau package monorepo **`apps/mcp`** bâti sur **`xmcp` 1.17.0** (transports Streamable HTTP **`:4200/mcp`** et **STDIO**) exposant **6 outils** typés via `@street-fut/shared` (`get-tournament-standings`, `get-team-form-summary`, `list-players-at-suspension-risk`, `prepare-match-broadcast-brief`, `ask-league-analytics`, `generate-tournament-schedule`).

### Sécurité & Infrastructure

- **Cloisonnement strict des clés API** : `enableSessionForAPIKeys: false`, clés `commentator` plafonnées à `scope: 'read'` (rejet `403` sur tout outil ou endpoint d'écriture), re-vérification en direct de l'appartenance active à l'organisation et révocation immédiate.
- **Compatibilité PostgreSQL 18 de base** : conservation de l'image `docker.io/library/postgres:18.4` ; `analytics_embeddings.embedding` utilise temporairement `real[]` avec contrainte native `CHECK (cardinality(embedding) = 384)` et similarité cosinus SQL exacte (`unnest ... WITH ORDINALITY`), prêt à migrer vers `pgvector` `vector(384)` + HNSW dès disponibilité de l'image.

---

## [1.3.0] — 2026-12-25

Sponsors & partenaires (portail public, affiches sociales et pied de page PDF), générateur automatique d'affiches **`next/og` (Satori)**, billetterie événementielle avec **QR Code Ed25519 vérifiable hors-ligne** dans la PWA Serwist et **notifications multi-canaux** via `pg-boss` (Web Push VAPID & webhooks).

### Nouvelles fonctionnalités

- **Sponsors & partenaires (`SponsorsModule`)** :
  - Nouvel onglet **« Sponsors & partenaires »** dans la console organisateur avec gestion des paliers (`TITLE`, `GOLD`, `SILVER`, `PARTNER`), portée (tournoi ou organisation entière), ordre d'affichage et téléversement de logos (`SPONSOR_LOGO` via `StorageAdapter`).
  - Affichage automatique sur le portail public **`/[locale]/tournaments/[slug]`**, sur toutes les affiches sociales `next/og` et en **pied de page des 3 documents PDF officiels** (`MATCH_SHEET`, `PLAYER_LICENSE`, `TOURNAMENT_BRACKET`) ainsi que des billets PDF.
- **Générateur d'affiches sociales `next/og` (Satori)** :
  - 4 route handlers **`/og/matchday/[matchId]`**, **`/og/final-score/[matchId]`**, **`/og/standings/[slug]`** et **`/og/top-scorer/[slug]`** supportant les formats **`16:9`**, **`1:1`** et **`9:16`**, multilingues `fr`/`en`, aux couleurs marque blanche et avec logos partenaires (100 % hors-ligne sans police externe).
  - Balises `openGraph.images` / `twitter:summary_large_image` dynamiques sur les portails publics et **Studio d'affiches sociales** 1-clic (aperçu, téléchargement PNG, copie du lien, partage) intégré à `/dashboard/media` et à la console organisateur.
- **Billetterie événementielle & scanner QR hors-ligne (`TicketingModule`)** :
  - Gestion des catégories gratuites ou à régler sur place (derrière l'interface **`PaymentProvider`** prête pour Stripe/PayTech), **réclamation publique anonyme** de billets gratuits sur `/[locale]/tournaments/[slug]` et billet imprimable **`pass.pdf`** avec QR code PNG.
  - Jetons compacts **`SF1.*`** signés en **Ed25519** (clé publique SPKI embarquée dans le manifeste hors-ligne), scanner PWA **`/[locale]/dashboard/checkin/[tournamentId]`** (caméra `jsqr`, lecture d'image ou douchette/saisie manuelle), vérification et détection anti-doublon **100 % hors-ligne** dans IndexedDB, puis synchronisation par lots idempotente (`FOR UPDATE` PostgreSQL) au retour du réseau.
- **Notifications multi-canaux via `pg-boss` (`NotificationsModule`)** :
  - Worker asynchrone **`notification.dispatch`** déclenché à chaque publication de calendrier, coup d'envoi, point/but et fin de match.
  - Support **Web Push natif (VAPID)** avec écouteurs `push` / `notificationclick` dans le Service Worker Serwist et bouton d'abonnement public, plus webhooks **Discord Embeds**, **Telegram**, **WhatsApp Business** et **HMAC personnalisé** (`X-Street-Fut-Signature`) avec journalisation `notification_deliveries`.

### Sécurité & Fiabilité

- **Contrôle strict & zéro fuite** : exclusion `/og/*` dans `src/proxy.ts`, blocage SSRF des webhooks privés/non-HTTPS en production, réservation atomique de capacité des billets (`CHECK` + `UPDATE` conditionnel `409 Conflict`), masquage des sponsors inactifs aux appels anonymes, et import `namespace` de `web-push` compatible Node 24 ESM.

---

## [1.2.0] — 2026-12-25

Logistique de club d'avant-match (RSVP & feuilles de présence), moteur disciplinaire et suspensions automatiques, signatures numériques tactiles injectées dans les feuilles PDF et **Live Ticker éditorial Play-by-Play** en temps réel.

### Nouvelles fonctionnalités

- **Logistique de club — RSVP & feuilles de présence** :
  - Depuis **`/[locale]/dashboard/player`**, chaque joueur peut déclarer sa disponibilité (`Disponible`, `Blessé`, `Indisponible`) et confirmer/décliner sa présence (**RSVP**) avant chaque match programmé.
  - Depuis **`/[locale]/dashboard/captain`**, les capitaines visualisent les réponses RSVP, ajustent les statuts de leur effectif et préparent la feuille de présence (`Titulaire` / `Remplaçant`) dans la limite du sport configuré.
- **Règlement disciplinaire & suspensions automatiques (`pg-boss`)** :
  - À chaque clôture de match (`FINISHED`), un worker asynchrone `pg-boss` évalue automatiquement les cartons rouges directs, cumuls de cartons jaunes, cartons bleus handball et exclusions 2 min selon les règles JSONB du tournoi.
  - Les joueurs **`SUSPENDED`** sont automatiquement **verrouillés sur la feuille de présence** (blocage visuel côté capitaine + rejet strict `HTTP 409 Conflict` côté API), listés en pied de feuille de match (interface arbitre & PDF) avec les blessés/indisponibles, et leur suspension est décrémentée automatiquement à chaque rencontre purgée.
  - Nouvel onglet **« Discipline & suspensions »** dans la console organisateur pour suivre les sanctions actives et lever une suspension (journalisé dans `audit_logs`).
- **Signatures numériques tactiles dans les feuilles de match PDF** :
  - Nouveau **pad de signature tactile haute-DPI** (`<canvas>` Pointer Events, file hors-ligne IndexedDB) sur `/[locale]/referee/match/[id]` pour recueillir les validations de l'arbitre et des deux capitaines.
  - Chaque signature est scellée avec une **empreinte SHA-256** du score officiel et injectée en image PNG directement dans la feuille de match PDF `@react-pdf/renderer`, accompagnée du récapitulatif réglementaire des joueurs blessés, indisponibles et suspendus.
- **Live Ticker éditorial SSE (Play-by-Play média)** :
  - Nouvelle console commentateur **`/[locale]/dashboard/media/match/[id]`** permettant de publier en direct commentaires texte, remplacements tactiques, temps forts et **photos terrain** (via `StorageAdapter` PostgreSQL/S3, strictement cloisonné `MATCH_PHOTO` pour le rôle `commentator`).
  - Nouvel onglet public **« Direct Play-by-Play »** sur `/[locale]/tournaments/[slug]` fusionnant chronologiquement les faits officiels d'arbitrage et les publications média en temps réel via SSE.

### Sécurité & Fiabilité

- **Intégrité idempotente & audit** : marqueur `DISCIPLINE_EVALUATED` dans `audit_logs` empêchant toute double sanction lors des retries `pg-boss`, interdiction `HTTP 403` pour un joueur/capitaine de lever manuellement une suspension, et validation magique PNG (`<= 256 Ko`) sur les signatures tactiles.

---

## [1.1.0] — 2026-12-21

Transformation multi-sports configurable, nouvelle direction artistique sportive avec identité officielle **Street-Fut**, marque blanche par fédération, effets sonores terrain et espace connecté unifié par profil sous `/dashboard`.

### Nouvelles fonctionnalités

- **Moteur multi-sports configurable (4 sports · 15 variantes)** : créez vos compétitions sur **Football** (`11 vs 11`, `Futsal`, `Beach Soccer`, `Super 7`, `Foot à 5`), **Basketball** (`5 vs 5`, `3 vs 3`, `1 vs 1`), **Volleyball** (`Beach Volley`, `Soft Volley`, `Snow Volley`) et **Handball** (`7 vs 7`, `Beach Handball`, `4 vs 4`, `Handball à 11`). Chaque variante applique automatiquement son mode de score (`Buts`, `Points +1/+2/+3`, `Sets` avec écart de 2 points et tie-break), ses périodes, ses événements autorisés et ses règles disciplinaires.
- **Espace authentifié unifié et profils cloisonnés (`/[locale]/dashboard/*`)** : tous les profils disposant d'un compte accèdent à une navigation adaptée strictement à leurs droits :
  - **Mon profil (`/[locale]/dashboard/profile`)** : fiche personnelle, rôles par organisation, bascule d'organisation active et réglages d'affichage/audio.
  - **Organisateur (`/[locale]/dashboard`)** : gestion des tournois multi-sports, identité marque blanche et invitations pour les 5 rôles (`organizer`, `referee`, `captain`, `player`, `commentator`).
  - **Arbitre (`/[locale]/dashboard/referee`)** : liste dédiée de ses matchs en direct, programmés et terminés avec lancement en 1 clic vers la feuille terrain PWA.
  - **Capitaine (`/[locale]/dashboard/captain`)** : pilotage des effectifs de ses équipes en cartes maillots et génération des licences PDF.
  - **Joueur (`/[locale]/dashboard/player`)** : carte joueur personnelle, statistiques officielles et lien vers la fiche publique.
  - **Média / Commentateur (`/[locale]/dashboard/media`)** : accès rapide aux portails en direct de l'organisation.
  - **Super-Admin (`/[locale]/dashboard/admin`)** : tableau de bord plateforme et suivi en temps réel des files PostgreSQL `pg-boss`.
- **Marque blanche par organisation & gestion de médias** : personnalisez les couleurs (principale, fond, signal) et importez le logo de votre fédération ou club (PNG, JPEG, WebP stockés nativement dans PostgreSQL ou via adaptateur S3/R2) avec contraste WCAG automatique et aperçu en direct sur les portails publics.
- **Identité sportive *Stadium Broadcast*, effets sonores & catalogue public** :
  - Intégration des logos officiels Street-Fut (navigation, hero, icônes PWA et feuilles de match PDF), polices `Host Grotesk` et `Space Grotesk` (chiffres tabulaires), thème clair *Warm Chalk* (`#f6f2e8` / `#4ab18b` / `#c43d25`) et thème sombre *Night Stadium* (`#101614`), blasons d'équipes, schémas de terrain par discipline et arbres éliminatoires avec connecteurs SVG.
  - Moteur sonore terrain Web Audio API 100 % hors-ligne (coup de sifflet d'envoi et final, klaxon de but, alerte carton/faute, buzzer de période/set, retour haptique) désactivable en 1 clic.
  - Feuille d'arbitrage enrichie : chronomètre live `mm:ss`, pastilles de sets/périodes, maintien d'écran allumé (*Wake Lock API*) et pavé de saisie 2 actions adapté automatiquement au sport du match.
  - Nouveau catalogue public filtrable (`/[locale]/tournaments`) par discipline, format et recherche, ainsi qu'un bandeau *Live Matchday Ticker* sur chaque portail tournoi.

### Sécurité, Fiabilité & Qualité

- **Durcissement API 100 % PostgreSQL** : en-têtes sécurisés Helmet, limitation de débit distribuée stockée dans PostgreSQL (`PgThrottlerStorage`, zéro Redis), réponses d'erreur standardisées **RFC 7807 (`application/problem+json`)** avec corrélation `x-request-id`, reprise des flux SSE via `Last-Event-ID` et contrôle d'exposition de la documentation Scalar (`ENABLE_API_DOCS`).
- **Intégration continue GitHub Actions** : pipeline automatisé vérifiant build, typage strict, lint, fraîcheur OpenAPI, tests unitaires, tests d'intégration PostgreSQL 18 (Testcontainers) et suite E2E Playwright Chromium.

---

## [1.0.0] — 2026-12-20

Version initiale complète (MVP) de la plateforme multilingue (`fr` / `en`) de gestion de tournois et de ligues Sport & E-sport, 100 % centrée sur PostgreSQL 18 (zéro Redis).

### Nouvelles fonctionnalités

- **Portail public SEO & fiches compétitions (`/[locale]/tournaments/[slug]`)** : consultation publique des tournois sans compte avec classements officiels, calendrier des matchs, arbre éliminatoire interactif, classement des buteurs/passeurs et indice ELO. Inclut les fiches dédiées équipes et joueurs, le rendu SSR/ISR avec revalidation immédiate à chaque fin de match, les balises multilingues `hreflang` et un `/sitemap.xml` dynamique.
- **Back-office organisateur (`/[locale]/dashboard`)** : création et bascule d'organisations/ligues, création de tournois avec tableau paginé, filtré et trié côté serveur (TanStack Table v9), invitations d'arbitres/capitaines/organisateurs par e-mail localisé, inscription des équipes et effectifs, génération automatique de calendriers, assignation des arbitres, gestion des litiges post-clôture et centre de téléchargement PDF.
- **Arbitrage mobile-first hors-ligne PWA (`/[locale]/referee/match/[id]`)** : saisie rapide des faits de match en 2 actions avec mises à jour optimistes instantanées, Service Worker Serwist installable sur smartphone, file locale IndexedDB FIFO en cas de coupure 4G et synchronisation automatique idempotente sans doublon au retour du réseau.
- **Temps réel & revalidation instantanée** : diffusion des scores, événements de match et disponibilité des documents en direct via Server-Sent Events (SSE) adossés à PostgreSQL `LISTEN/NOTIFY`, et rafraîchissement automatique du cache public Next.js dès la clôture d'un match ou la création d'un tournoi.
- **Documents officiels PDF multilingues (`fr` / `en`)** : génération asynchrone via `pg-boss` et téléchargement de feuilles de match officielles signées, licences joueurs et arbres de tournoi imprimables au format PDF.
- **Moteur de compétitions & classements SQL** : algorithmes de génération *Round-Robin* (aller simple ou aller-retour) et d'arbres à élimination directe avec têtes de série (*seeding*), calcul d'indice ELO, et classements complets (points, différence de buts, confrontations directes, forme des 5 derniers matchs, meilleurs buteurs/passeurs) exécutés directement par *Window Functions* PostgreSQL.
- **Traçabilité, litiges & audit** : scores officiels strictement dérivés de la chronologie horodatée `match_events`, gestion des contestations (`DISPUTED`) et journalisation immuable de toute correction post-clôture dans `audit_logs`.
- **Authentification, RBAC & multilingue (`fr` / `en`)** : connexion par mot de passe ou lien magique mobile via Better Auth (rôles `organizer`, `referee`, `captain` et super-administration plateforme isolée), bascule de langue `FR` / `EN` sans texte codé en dur, et propagation de la locale jusqu'aux e-mails et PDF.

### Architecture & Fiabilité

- **100 % PostgreSQL 18, zéro Redis** : base relationnelle Drizzle ORM (`public`) avec contraintes `CHECK` natives, files de tâches transactionnelles `pg-boss` isolées dans le schéma `pgboss`, et stockage binaire des PDF dans PostgreSQL.
- **Contrats d'API typés de bout en bout** : documentation interactive Scalar (`/docs`) et client HTTP typé auto-généré (`openapi-typescript` + `openapi-fetch`) partagé entre NestJS 12 et Next.js 16.
- **Couverture automatisée complète** : tests unitaires (94 tests), tests d'intégration sur conteneur PostgreSQL 18 réel (Testcontainers sur Podman rootless) et tests E2E Playwright Chromium couvrant le parcours organisateur, la bascule `fr`/`en`, l'arbitrage mobile hors-ligne Serwist, la génération PDF et la revalidation publique.
