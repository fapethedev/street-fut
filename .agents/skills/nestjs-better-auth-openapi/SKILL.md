---
name: nestjs-better-auth-openapi
description: Conventions backend NestJS 12 ESM, authentification/RBAC Better Auth (@thallesp/nestjs-better-auth), validation Zod, Swagger/Scalar et génération automatique du client OpenAPI dans packages/shared. À lire obligatoirement avant de créer ou modifier un contrôleur, DTO, guard ou module NestJS.
---

# NestJS 12, Better Auth & Contrat OpenAPI -> `@street-fut/shared`

## Better Auth sur NestJS (`@thallesp/nestjs-better-auth`)

1. **`bodyParser: false` obligatoire dans `apps/api/src/main.ts`**
   - `NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, ... })` — `@thallesp/nestjs-better-auth` gère le parsing pour les routes non-auth et laisse Better Auth consommer le flux brut sur `/api/auth/*`.
2. **Protection par défaut (Global `AuthGuard`)**
   - Toutes les routes NestJS exigent une session valide par défaut.
   - Route publique (portail tournoi, health/ready) : ajouter **`@AllowAnonymous()`**.
   - Route avec session optionnelle : ajouter **`@OptionalAuth()`**.
   - Extraction de session dans un handler : **`@Session() session: UserSession`**.
3. **Séparation stricte des rôles plateforme vs organisation**
   - **Rôle plateforme (plugin `admin`)** : utiliser **`@Roles(['admin'])`** pour la super-administration plateforme uniquement (ex. `GET /api/admin/overview`).
   - **Rôles d'organisation (plugin `organization`, `creatorRole: 'organizer'`)** : utiliser **`@OrgRoles(['organizer'])`**, **`@OrgRoles(['organizer', 'referee'])`**, **`@OrgRoles(['captain', 'organizer'])`** ou **`@MemberHasPermission({ match: ['officiate'] })`**.
   - Les définitions `ac`, `organizationRoles` (`organizer`, `referee`, `captain`, `player`, `commentator`) et `computeRoleCapabilities(...)` sont source unique de vérité dans `@street-fut/shared` (`packages/shared/src/auth/permissions.ts`).
   - `GET /api/auth-context/me` retourne le contexte complet (`user`, `session` enrichie avec `activeOrganizationRole`, `memberships` et `capabilities`) utilisé par l'interface cloisonnée `/dashboard/*`.
4. **Durcissement sécurité, RFC 7807 & Rate-Limiting PostgreSQL**
   - `SecurityModule` (`APP_GUARD` `UserOrIpThrottlerGuard` + `PgThrottlerStorage`) doit impérativement être importé **APRÈS `AuthModule`** dans `AppModule` afin d'identifier les utilisateurs authentifiés par `userId`.
   - `ProblemDetailsFilter` formate toutes les erreurs en **RFC 7807 (`application/problem+json`)** avec `requestId` (`x-request-id` propagé via `AsyncLocalStorage`) et compatibilité descendante `statusCode`/`message`, tout en traduisant les erreurs PostgreSQL (`23505`, `23514`, `23503`, `22P02`).
   - `Helmet`, `ENABLE_API_DOCS` (désactivable en production) et `@SkipThrottle()` sur `/api/health`, `/api/ready` et les flux SSE `/api/realtime/*`.
   - `StorageModule` expose `StorageAdapter` (`PgStorageAdapter` par défaut, `S3StorageAdapter` SigV4 natif si `STORAGE_DRIVER=s3`) avec validation stricte des octets magiques image. Les `commentator` peuvent uploader uniquement `purpose: 'MATCH_PHOTO'`.
   - **Modules terrain & média** : `RsvpModule` (`PUT /matches/:id/rsvp`, `PATCH /players/:id/availability`, `PUT /matches/:id/lineup` bloquant HTTP `409` sur joueur `SUSPENDED`), `DisciplineModule` (`GET /tournaments/:id/suspensions`, `GET /matches/:id/absences`), `SignaturesModule` (`POST /matches/:id/signatures` PNG + SHA-256), `CommentaryModule` (`POST/DELETE /matches/:id/commentary` diffusé SSE).
   - **Sponsors, billetterie & notifications** : `SponsorsModule` (`@OptionalAuth()` filtrant `includeInactive` aux seuls `organizer`), `TicketingModule` (Ed25519 `SF1.*`, `PaymentProvider`, `pass.pdf` autorisé par token signé en temps constant, `checkin-manifest` + `checkins/sync` idempotent `FOR UPDATE`), `NotificationsModule` (Web Push VAPID, webhooks Discord/Telegram/WhatsApp/HMAC avec garde SSRF).
   - **Piège Node 24 ESM avec `web-push`** : importer `import * as webpush from 'web-push'` (jamais d'import `default`, absent du paquet CJS en ESM strict).
   - **Clés API `@better-auth/api-key` & serveur MCP (`apps/mcp`)** :
     - Aligner exactement la version patch de `better-auth` et `@better-auth/api-key` (`1.7.32`) dans `packages/shared`, `apps/api` et `apps/web` afin d'éviter deux copies de `@better-auth/core`.
     - Typer explicitement `BetterAuthInstance` en retour de `createBetterAuth()` et sur `auth.cli.ts` pour éviter **`TS7056`** (limite de sérialisation TypeScript avec le plugin `apiKey`).
     - Toujours conserver `enableSessionForAPIKeys: false` ; exposer `GET/POST/DELETE /api/api-keys` (plafonner `commentator` à `scope: 'read'`) et `POST /api/auth-context/verify-api-key` (`@AllowAnonymous()`, re-vérifiant l'appartenance active dans `member`).
     - Pour les routes hybrides cookie OU `x-api-key` (`POST /api/analytics/ask`, `POST /api/tournaments/:id/generate-schedule`), utiliser `@OptionalAuth()`, `ApiKeysService.resolveOrgAccess(...)`, et lire `x-api-key` / `authorization` via **`@Req() req: Request`** (plutôt que `@Headers('authorization')`, qui rend l'en-tête obligatoire dans `openapi-typescript` et casse les appels cookie du navigateur).
     - `apps/mcp` (`@street-fut/mcp`) repose sur `xmcp` 1.17.0 + `@xmcp-dev/compiler` (transports Streamable HTTP `:4200/mcp` et STDIO, `.xmcp/` dans `.gitignore`), avec middleware `AsyncLocalStorage` et contrôle strict `requireOrganizerScope(ctx)` sur tout outil d'écriture.
   - **Fan Engagement & IA** : `FanEngagementModule` (Pick'em verrouillé dès `LIVE`, scoring auto `3/1/0`, Window Functions `RANK()`/`DENSE_RANK()`, fenêtre MVP 10 min avant fin / 15 min après `FINISHED`, SSE `match.mvp_voted`) et `AiModule` (provider `deterministic` par défaut / `gemini` / `openai` / `ollama` en fallback automatique, zéro SQL brut généré par LLM — union finie `analyticsQueryIntentSchema`).
   - **Import/Export, Saisons & Déploiement 3 modes** : `ImportExportModule` (parseur CSV RFC 4180 `,`/`;` + `read-excel-file` / `write-excel-file` sans SheetJS, protection CSV-injection, `fflate` ZIP, clonage inter-saisons remettant `availability_status` à `AVAILABLE`), `VercelBlobStorageAdapter` (`STORAGE_DRIVER=vercel-blob`), `TRUSTED_ORIGINS` fusionné dans Better Auth + CORS, et entrypoint **`apps/api/src/vercel.ts`** pour Vercel Fluid Compute.
5. **Cookies same-origin & `basePath`**
   - Better Auth écoute sur `basePath: '/api/auth'`, avec `baseURL: BETTER_AUTH_URL` (`http://localhost:3000` en dev) car le navigateur appelle Next.js qui proxifie `/api/*` vers NestJS.
   - Ne jamais activer `app.setGlobalPrefix('api')` sans vérifier l'absence de double préfixe sur `/api/auth`. Convention projet : déclarer les contrôleurs avec `@Controller(\`${API_PREFIX}/...\`)` (ex. `@Controller(\`${API_PREFIX}/tournaments\`)`), tandis que Scalar reste sur `/docs` et la spécification brute sur `/openapi.json`.
   - Rate-limiting Better Auth stocké dans PostgreSQL (`storage: 'database'`), jamais Redis.

## Validation, Swagger & Régénération OpenAPI

1. **Validation NestJS 12 (`StandardSchemaValidationPipe` + Zod 4)**
   - Pipe global enregistré dans `main.ts` : `app.useGlobalPipes(new StandardSchemaValidationPipe())`.
   - Valider chaque entrée avec un schéma Zod importé de `@street-fut/shared` ou du module : `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })`.
   - `@nestjs/swagger` v12 convertit nativement les schémas Zod 4.2+ (Standard JSON Schema) pour les paramètres/corps.
2. **Documentation explicite des réponses pour `openapi-typescript`**
   - Toujours annoter chaque endpoint avec `@ApiOperation`, `@ApiTags`, et `@ApiOkResponse` / `@ApiCreatedResponse` (via une classe DTO annotée `@ApiProperty()` ou un schéma OpenAPI dérivé de Zod) ainsi que les statuts d'erreur (`@ApiUnauthorizedResponse`, `@ApiForbiddenResponse`, `@ApiNotFoundResponse`, `@ApiConflictResponse`).
   - Un endpoint sans type de réponse OpenAPI génère `unknown`/`never` côté frontend : ne jamais omettre le décorateur de réponse.
   - Ne jamais renvoyer une ligne brute Drizzle (risque de fuite de champs internes) ; toujours mapper vers un objet de réponse explicite.
3. **Pipeline de régénération obligatoire**
   - Après **toute** modification de contrôleur, route, paramètre ou DTO :
     ```bash
     pnpm openapi:generate
     pnpm typecheck
     ```
   - `pnpm openapi:generate` exécute `apps/api/src/openapi/emit-openapi.ts` (sans nécessiter PostgreSQL actif), génère `packages/shared/src/openapi/schema.d.ts` via `openapi-typescript`, puis rebuilde `@street-fut/shared`.
   - Documentation interactive disponible sur `GET /docs` (Scalar) et JSON sur `GET /openapi.json`.

## Pièges ESM & NestJS 12 à éviter

- `apps/api` est en `"type": "module"` (`NodeNext`) : tous les imports relatifs se terminent en **`.js`** (ex. `import { JobsService } from '../jobs/jobs.service.js'`).
- **Ne jamais utiliser `import type`** pour une classe injectée par constructeur NestJS (efface la métadonnée DI au runtime -> `Nest can't resolve dependencies`). À l'inverse, utiliser `import type` pour les types purs (`Request`, `Response`, `UserSession`) requis par `isolatedModules`.
- Ne pas exécuter le serveur avec `tsx` (pas d'émission de `emitDecoratorMetadata`) ; utiliser `nest start` / `nest build`.
- Consulter aussi les skills complémentaires `nestjs`, `nestjs-feature`, `better-auth-best-practices` et `organization-best-practices`.
