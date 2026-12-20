# Changelog — Street-Fut

Toutes les évolutions notables de **Street-Fut** sont documentées dans ce fichier, organisées en notes de version orientées produit et mises à jour à la clôture de chaque jalon avant fusion vers `master`.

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
