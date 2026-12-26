import {
  getDefaultRulesForVariant,
  type PeriodScore,
  type SportRulesConfig,
} from '@street-fut/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { organization, user } from './auth.schema.js';
import {
  aiProviderEnum,
  appLocaleEnum,
  archiveScopeEnum,
  archiveStatusEnum,
  checkinResultEnum,
  commentaryKindEnum,
  documentStatusEnum,
  documentTypeEnum,
  embeddingSourceTypeEnum,
  lineupRoleEnum,
  matchEventTypeEnum,
  matchStatusEnum,
  notificationChannelTypeEnum,
  notificationDeliveryStatusEnum,
  notificationEventTypeEnum,
  playerAvailabilityStatusEnum,
  rsvpStatusEnum,
  seasonStatusEnum,
  signatureRoleEnum,
  sponsorTierEnum,
  sportCategoryEnum,
  sportVariantEnum,
  ticketPaymentStatusEnum,
  ticketStatusEnum,
  tournamentFormatEnum,
  tournamentStatusEnum,
} from './enums.js';

const DEFAULT_FOOTBALL_5V5_RULES: SportRulesConfig =
  getDefaultRulesForVariant('football_5v5');

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
  fromDriver(value) {
    return Buffer.isBuffer(value) ? value : Buffer.from(value);
  },
});

export const seasons = pgTable(
  'seasons',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    status: seasonStatusEnum('status').notNull().default('ACTIVE'),
    startsAt: timestamp('starts_at', { withTimezone: true, mode: 'date' }),
    endsAt: timestamp('ends_at', { withTimezone: true, mode: 'date' }),
    archivedAt: timestamp('archived_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('seasons_org_slug_uidx').on(t.organizationId, t.slug),
    index('seasons_org_status_idx').on(t.organizationId, t.status),
    check(
      'seasons_dates_order_check',
      sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`,
    ),
  ],
);

export const tournaments = pgTable(
  'tournaments',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    seasonId: uuid('season_id').references(() => seasons.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    sportOrGame: text('sport_or_game').notNull().default('football'),
    sportCategory: sportCategoryEnum('sport_category')
      .notNull()
      .default('FOOTBALL'),
    sportVariant: sportVariantEnum('sport_variant')
      .notNull()
      .default('football_5v5'),
    rulesConfig: jsonb('rules_config')
      .$type<SportRulesConfig>()
      .notNull()
      .default(DEFAULT_FOOTBALL_5V5_RULES),
    format: tournamentFormatEnum('format').notNull().default('LEAGUE'),
    status: tournamentStatusEnum('status').notNull().default('DRAFT'),
    defaultLocale: appLocaleEnum('default_locale').notNull().default('fr'),
    isDoubleRoundRobin: boolean('is_double_round_robin')
      .notNull()
      .default(false),
    pointsWin: integer('points_win').notNull().default(3),
    pointsDraw: integer('points_draw').notNull().default(1),
    pointsLoss: integer('points_loss').notNull().default(0),
    eloKFactor: integer('elo_k_factor').notNull().default(32),
    startsAt: timestamp('starts_at', { withTimezone: true, mode: 'date' }),
    endsAt: timestamp('ends_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('tournaments_org_id_idx').on(t.organizationId),
    index('tournaments_season_id_idx').on(t.seasonId),
    index('tournaments_status_idx').on(t.status),
    index('tournaments_sport_category_idx').on(t.sportCategory),
    index('tournaments_sport_variant_idx').on(t.sportVariant),
    check(
      'tournaments_points_non_negative_check',
      sql`${t.pointsWin} >= 0 AND ${t.pointsDraw} >= 0 AND ${t.pointsLoss} >= 0`,
    ),
    check('tournaments_elo_k_factor_positive_check', sql`${t.eloKFactor} > 0`),
    check(
      'tournaments_dates_order_check',
      sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`,
    ),
  ],
);

export const teams = pgTable(
  'teams',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    captainUserId: text('captain_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    shortName: text('short_name'),
    seed: integer('seed'),
    eloRating: integer('elo_rating').notNull().default(1000),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('teams_tournament_id_idx').on(t.tournamentId),
    index('teams_captain_user_id_idx').on(t.captainUserId),
    uniqueIndex('teams_tournament_name_uidx').on(t.tournamentId, t.name),
    check('teams_elo_non_negative_check', sql`${t.eloRating} >= 0`),
    check('teams_seed_positive_check', sql`${t.seed} IS NULL OR ${t.seed} > 0`),
  ],
);

export const players = pgTable(
  'players',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    displayName: text('display_name').notNull(),
    jerseyNumber: integer('jersey_number'),
    licenseCode: text('license_code'),
    availabilityStatus: playerAvailabilityStatusEnum('availability_status')
      .notNull()
      .default('AVAILABLE'),
    availabilityNote: text('availability_note'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('players_team_id_idx').on(t.teamId),
    index('players_user_id_idx').on(t.userId),
    index('players_availability_idx').on(t.availabilityStatus),
    uniqueIndex('players_team_jersey_uidx').on(t.teamId, t.jerseyNumber),
    check(
      'players_jersey_non_negative_check',
      sql`${t.jerseyNumber} IS NULL OR ${t.jerseyNumber} >= 0`,
    ),
  ],
);

export const matches = pgTable(
  'matches',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    homeTeamId: uuid('home_team_id').references(() => teams.id, {
      onDelete: 'restrict',
    }),
    awayTeamId: uuid('away_team_id').references(() => teams.id, {
      onDelete: 'restrict',
    }),
    winnerTeamId: uuid('winner_team_id').references(() => teams.id, {
      onDelete: 'set null',
    }),
    refereeUserId: text('referee_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    round: integer('round').notNull().default(1),
    leg: integer('leg').notNull().default(1),
    bracketSlot: integer('bracket_slot'),
    nextMatchId: uuid('next_match_id').references(
      (): AnyPgColumn => matches.id,
      { onDelete: 'set null' },
    ),
    nextMatchSlot: text('next_match_slot'),
    status: matchStatusEnum('status').notNull().default('SCHEDULED'),
    homeScore: integer('home_score').notNull().default(0),
    awayScore: integer('away_score').notNull().default(0),
    periodScores: jsonb('period_scores')
      .$type<PeriodScore[]>()
      .notNull()
      .default([]),
    scheduledAt: timestamp('scheduled_at', {
      withTimezone: true,
      mode: 'date',
    }),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('matches_tournament_status_idx').on(t.tournamentId, t.status),
    index('matches_tournament_round_slot_idx').on(
      t.tournamentId,
      t.round,
      t.bracketSlot,
    ),
    index('matches_home_team_id_idx').on(t.homeTeamId),
    index('matches_away_team_id_idx').on(t.awayTeamId),
    index('matches_winner_team_id_idx').on(t.winnerTeamId),
    index('matches_next_match_id_idx').on(t.nextMatchId),
    index('matches_referee_user_id_idx').on(t.refereeUserId),
    check(
      'matches_distinct_teams_check',
      sql`${t.homeTeamId} IS NULL OR ${t.awayTeamId} IS NULL OR ${t.homeTeamId} <> ${t.awayTeamId}`,
    ),
    check(
      'matches_non_negative_scores_check',
      sql`${t.homeScore} >= 0 AND ${t.awayScore} >= 0`,
    ),
    check('matches_positive_round_check', sql`${t.round} >= 1`),
    check('matches_leg_check', sql`${t.leg} IN (1, 2)`),
    check(
      'matches_next_slot_check',
      sql`${t.nextMatchSlot} IS NULL OR ${t.nextMatchSlot} IN ('HOME', 'AWAY')`,
    ),
    check(
      'matches_winner_participant_check',
      sql`${t.winnerTeamId} IS NULL OR ${t.winnerTeamId} = ${t.homeTeamId} OR ${t.winnerTeamId} = ${t.awayTeamId}`,
    ),
  ],
);

export const matchEvents = pgTable(
  'match_events',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    /** Client-generated UUID for offline Serwist idempotent replay. */
    clientEventId: uuid('client_event_id').notNull().unique(),
    teamId: uuid('team_id').references(() => teams.id, {
      onDelete: 'set null',
    }),
    playerId: uuid('player_id').references(() => players.id, {
      onDelete: 'set null',
    }),
    assistPlayerId: uuid('assist_player_id').references(() => players.id, {
      onDelete: 'set null',
    }),
    refereeUserId: text('referee_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    type: matchEventTypeEnum('type').notNull(),
    minute: integer('minute'),
    payload: jsonb('payload').$type<Record<string, unknown>>().default({}),
    voidedAt: timestamp('voided_at', { withTimezone: true, mode: 'date' }),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('match_events_match_occurred_idx').on(t.matchId, t.occurredAt),
    index('match_events_team_id_idx').on(t.teamId),
    index('match_events_player_id_idx').on(t.playerId),
    index('match_events_assist_player_id_idx').on(t.assistPlayerId),
    index('match_events_referee_user_id_idx').on(t.refereeUserId),
    check(
      'match_events_minute_non_negative_check',
      sql`${t.minute} IS NULL OR ${t.minute} >= 0`,
    ),
  ],
);

export const eloHistory = pgTable(
  'elo_history',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    ratingBefore: integer('rating_before').notNull(),
    ratingAfter: integer('rating_after').notNull(),
    delta: integer('delta').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('elo_history_match_team_uidx').on(t.matchId, t.teamId),
    index('elo_history_tournament_team_recorded_idx').on(
      t.tournamentId,
      t.teamId,
      t.recordedAt,
    ),
    index('elo_history_match_id_idx').on(t.matchId),
    check(
      'elo_history_ratings_non_negative_check',
      sql`${t.ratingBefore} >= 0 AND ${t.ratingAfter} >= 0`,
    ),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id').references(() => organization.id, {
      onDelete: 'set null',
    }),
    actorUserId: text('actor_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    beforeState: jsonb('before_state').$type<Record<string, unknown> | null>(),
    afterState: jsonb('after_state').$type<Record<string, unknown> | null>(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('audit_logs_org_created_idx').on(t.organizationId, t.createdAt),
    index('audit_logs_entity_idx').on(t.entityType, t.entityId),
    index('audit_logs_actor_user_id_idx').on(t.actorUserId),
  ],
);

export const documents = pgTable(
  'documents',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id').references(() => tournaments.id, {
      onDelete: 'cascade',
    }),
    matchId: uuid('match_id').references(() => matches.id, {
      onDelete: 'cascade',
    }),
    playerId: uuid('player_id').references(() => players.id, {
      onDelete: 'cascade',
    }),
    type: documentTypeEnum('type').notNull(),
    locale: appLocaleEnum('locale').notNull().default('fr'),
    status: documentStatusEnum('status').notNull().default('PENDING'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    sizeBytes: integer('size_bytes'),
    content: bytea('content'),
    errorMessage: text('error_message'),
    requestedByUserId: text('requested_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    generatedAt: timestamp('generated_at', {
      withTimezone: true,
      mode: 'date',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('documents_org_created_idx').on(t.organizationId, t.createdAt),
    index('documents_match_type_locale_idx').on(t.matchId, t.type, t.locale),
    index('documents_tournament_type_locale_idx').on(
      t.tournamentId,
      t.type,
      t.locale,
    ),
    index('documents_player_type_locale_idx').on(t.playerId, t.type, t.locale),
    index('documents_requested_by_idx').on(t.requestedByUserId),
    check(
      'documents_size_non_negative_check',
      sql`${t.sizeBytes} IS NULL OR ${t.sizeBytes} >= 0`,
    ),
    check(
      'documents_target_consistency_check',
      sql`(${t.type} = 'MATCH_SHEET' AND ${t.matchId} IS NOT NULL) OR (${t.type} = 'PLAYER_LICENSE' AND ${t.playerId} IS NOT NULL) OR (${t.type} = 'TOURNAMENT_BRACKET' AND ${t.tournamentId} IS NOT NULL)`,
    ),
    check(
      'documents_ready_payload_check',
      sql`${t.status} <> 'READY' OR (${t.content} IS NOT NULL AND ${t.sizeBytes} IS NOT NULL AND ${t.sizeBytes} > 0)`,
    ),
  ],
);

export const throttlerEntries = pgTable(
  'throttler_entries',
  {
    key: text('key').primaryKey(),
    hits: integer('hits').notNull().default(1),
    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    blockedUntil: timestamp('blocked_until', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (t) => [
    index('throttler_entries_expires_at_idx').on(t.expiresAt),
    check('throttler_entries_hits_positive_check', sql`${t.hits} >= 1`),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull().default('ORG_LOGO'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storageDriver: text('storage_driver').notNull().default('postgres'),
    storageKey: text('storage_key').notNull(),
    content: bytea('content'),
    sha256: text('sha256').notNull(),
    uploadedByUserId: text('uploaded_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('media_assets_org_purpose_idx').on(t.organizationId, t.purpose),
    check(
      'media_assets_size_bounds_check',
      sql`${t.sizeBytes} > 0 AND ${t.sizeBytes} <= 5242880`,
    ),
    check(
      'media_assets_pg_content_check',
      sql`${t.storageDriver} <> 'postgres' OR ${t.content} IS NOT NULL`,
    ),
  ],
);

export const organizationBranding = pgTable(
  'organization_branding',
  {
    organizationId: text('organization_id')
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
    primaryColor: text('primary_color').notNull().default('#4ab18b'),
    secondaryColor: text('secondary_color').notNull().default('#f6f2e8'),
    accentColor: text('accent_color').notNull().default('#c43d25'),
    logoMediaId: uuid('logo_media_id').references(() => mediaAssets.id, {
      onDelete: 'set null',
    }),
    tagline: text('tagline'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'org_branding_primary_hex_check',
      sql`${t.primaryColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    check(
      'org_branding_secondary_hex_check',
      sql`${t.secondaryColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    check(
      'org_branding_accent_hex_check',
      sql`${t.accentColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
  ],
);

export const matchRsvps = pgTable(
  'match_rsvps',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    status: rsvpStatusEnum('status').notNull().default('PENDING'),
    note: text('note'),
    respondedAt: timestamp('responded_at', {
      withTimezone: true,
      mode: 'date',
    })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_rsvps_match_player_uidx').on(t.matchId, t.playerId),
    index('match_rsvps_match_id_idx').on(t.matchId),
    index('match_rsvps_player_id_idx').on(t.playerId),
  ],
);

export const matchLineups = pgTable(
  'match_lineups',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    role: lineupRoleEnum('role').notNull().default('STARTER'),
    confirmedByUserId: text('confirmed_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_lineups_match_player_uidx').on(t.matchId, t.playerId),
    index('match_lineups_match_team_idx').on(t.matchId, t.teamId),
    index('match_lineups_player_id_idx').on(t.playerId),
    index('match_lineups_confirmed_by_idx').on(t.confirmedByUserId),
  ],
);

export const playerSuspensions = pgTable(
  'player_suspensions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    sourceMatchId: uuid('source_match_id').references(() => matches.id, {
      onDelete: 'set null',
    }),
    reason: text('reason').notNull(),
    matchesTotal: integer('matches_total').notNull().default(1),
    matchesServed: integer('matches_served').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (t) => [
    index('player_suspensions_tournament_active_idx').on(
      t.tournamentId,
      t.active,
    ),
    index('player_suspensions_player_active_idx').on(t.playerId, t.active),
    index('player_suspensions_source_match_idx').on(t.sourceMatchId),
    check(
      'player_suspensions_matches_bounds_check',
      sql`${t.matchesTotal} >= 1 AND ${t.matchesServed} >= 0 AND ${t.matchesServed} <= ${t.matchesTotal}`,
    ),
  ],
);

export const matchSignatures = pgTable(
  'match_signatures',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    signerRole: signatureRoleEnum('signer_role').notNull(),
    signerUserId: text('signer_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    signerName: text('signer_name').notNull(),
    signaturePng: bytea('signature_png').notNull(),
    scoreSha256: text('score_sha256').notNull(),
    signedAt: timestamp('signed_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_signatures_match_role_uidx').on(t.matchId, t.signerRole),
    index('match_signatures_match_id_idx').on(t.matchId),
    index('match_signatures_signer_user_idx').on(t.signerUserId),
    check(
      'match_signatures_png_size_check',
      sql`octet_length(${t.signaturePng}) > 0 AND octet_length(${t.signaturePng}) <= 262144`,
    ),
  ],
);

export const matchCommentary = pgTable(
  'match_commentary',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    authorUserId: text('author_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: commentaryKindEnum('kind').notNull().default('TEXT'),
    content: text('content').notNull(),
    minute: integer('minute'),
    mediaAssetId: uuid('media_asset_id').references(() => mediaAssets.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('match_commentary_match_created_idx').on(t.matchId, t.createdAt),
    index('match_commentary_author_idx').on(t.authorUserId),
    index('match_commentary_media_idx').on(t.mediaAssetId),
    check(
      'match_commentary_minute_non_negative_check',
      sql`${t.minute} IS NULL OR ${t.minute} >= 0`,
    ),
  ],
);

export const sponsors = pgTable(
  'sponsors',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id').references(() => tournaments.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull(),
    tier: sponsorTierEnum('tier').notNull().default('PARTNER'),
    websiteUrl: text('website_url'),
    logoMediaId: uuid('logo_media_id').references(() => mediaAssets.id, {
      onDelete: 'set null',
    }),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('sponsors_org_active_order_idx').on(
      t.organizationId,
      t.isActive,
      t.displayOrder,
    ),
    index('sponsors_tournament_active_idx').on(t.tournamentId, t.isActive),
    index('sponsors_logo_media_idx').on(t.logoMediaId),
    check('sponsors_display_order_non_negative_check', sql`${t.displayOrder} >= 0`),
  ],
);

export const ticketTiers = pgTable(
  'ticket_tiers',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    priceCents: integer('price_cents').notNull().default(0),
    currency: text('currency').notNull().default('EUR'),
    capacity: integer('capacity'),
    soldCount: integer('sold_count').notNull().default(0),
    isPublic: boolean('is_public').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('ticket_tiers_tournament_active_idx').on(t.tournamentId, t.isActive),
    index('ticket_tiers_org_idx').on(t.organizationId),
    check(
      'ticket_tiers_price_non_negative_check',
      sql`${t.priceCents} >= 0`,
    ),
    check(
      'ticket_tiers_currency_iso_check',
      sql`${t.currency} ~ '^[A-Z]{3}$'`,
    ),
    check(
      'ticket_tiers_capacity_bounds_check',
      sql`(${t.capacity} IS NULL OR (${t.capacity} >= 1 AND ${t.soldCount} <= ${t.capacity})) AND ${t.soldCount} >= 0`,
    ),
  ],
);

export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    tierId: uuid('tier_id')
      .notNull()
      .references(() => ticketTiers.id, { onDelete: 'restrict' }),
    ticketCode: text('ticket_code').notNull(),
    holderName: text('holder_name').notNull(),
    holderEmail: text('holder_email'),
    paymentStatus: ticketPaymentStatusEnum('payment_status')
      .notNull()
      .default('FREE'),
    paymentProvider: text('payment_provider').notNull().default('free_gate'),
    paymentReference: text('payment_reference'),
    status: ticketStatusEnum('status').notNull().default('VALID'),
    qrToken: text('qr_token').notNull(),
    qrTokenHash: text('qr_token_hash').notNull(),
    checkedInAt: timestamp('checked_in_at', {
      withTimezone: true,
      mode: 'date',
    }),
    issuedByUserId: text('issued_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('tickets_ticket_code_uidx').on(t.ticketCode),
    uniqueIndex('tickets_qr_token_hash_uidx').on(t.qrTokenHash),
    index('tickets_tournament_status_idx').on(t.tournamentId, t.status),
    index('tickets_tier_id_idx').on(t.tierId),
    index('tickets_org_idx').on(t.organizationId),
    index('tickets_issued_by_idx').on(t.issuedByUserId),
    check(
      'tickets_qr_token_hash_hex_check',
      sql`${t.qrTokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

export const ticketCheckins = pgTable(
  'ticket_checkins',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    ticketId: uuid('ticket_id').references(() => tickets.id, {
      onDelete: 'set null',
    }),
    clientScanId: uuid('client_scan_id').notNull(),
    scannedTokenHash: text('scanned_token_hash').notNull(),
    result: checkinResultEnum('result').notNull(),
    scannedByUserId: text('scanned_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    gateLabel: text('gate_label'),
    scannedAt: timestamp('scanned_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    syncedAt: timestamp('synced_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('ticket_checkins_client_scan_uidx').on(t.clientScanId),
    index('ticket_checkins_tournament_scanned_idx').on(
      t.tournamentId,
      t.scannedAt,
    ),
    index('ticket_checkins_ticket_idx').on(t.ticketId),
    index('ticket_checkins_scanned_by_idx').on(t.scannedByUserId),
  ],
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id').references(() => organization.id, {
      onDelete: 'cascade',
    }),
    tournamentId: uuid('tournament_id').references(() => tournaments.id, {
      onDelete: 'cascade',
    }),
    userId: text('user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    locale: appLocaleEnum('locale').notNull().default('fr'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('push_subscriptions_endpoint_uidx').on(t.endpoint),
    index('push_subscriptions_tournament_idx').on(t.tournamentId),
    index('push_subscriptions_org_idx').on(t.organizationId),
    index('push_subscriptions_user_idx').on(t.userId),
  ],
);

export const notificationChannels = pgTable(
  'notification_channels',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id').references(() => tournaments.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull(),
    type: notificationChannelTypeEnum('type').notNull(),
    webhookUrl: text('webhook_url').notNull(),
    signingSecret: text('signing_secret'),
    telegramChatId: text('telegram_chat_id'),
    whatsappPhoneNumberId: text('whatsapp_phone_number_id'),
    locale: appLocaleEnum('locale').notNull().default('fr'),
    events: text('events')
      .array()
      .notNull()
      .default(
        sql`ARRAY['SCHEDULE_PUBLISHED','MATCH_STARTED','GOAL_SCORED','MATCH_FINISHED']::text[]`,
      ),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('notification_channels_org_active_idx').on(
      t.organizationId,
      t.isActive,
    ),
    index('notification_channels_tournament_active_idx').on(
      t.tournamentId,
      t.isActive,
    ),
  ],
);

export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    channelId: uuid('channel_id').references(() => notificationChannels.id, {
      onDelete: 'set null',
    }),
    subscriptionId: uuid('subscription_id').references(
      () => pushSubscriptions.id,
      { onDelete: 'set null' },
    ),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    eventType: notificationEventTypeEnum('event_type').notNull(),
    status: notificationDeliveryStatusEnum('status').notNull(),
    attempts: integer('attempts').notNull().default(1),
    httpStatus: integer('http_status'),
    errorMessage: text('error_message'),
    payload: jsonb('payload').$type<Record<string, unknown> | null>(),
    deliveredAt: timestamp('delivered_at', {
      withTimezone: true,
      mode: 'date',
    })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('notification_deliveries_tournament_delivered_idx').on(
      t.tournamentId,
      t.deliveredAt,
    ),
    index('notification_deliveries_channel_idx').on(t.channelId),
    index('notification_deliveries_subscription_idx').on(t.subscriptionId),
    check('notification_deliveries_attempts_positive_check', sql`${t.attempts} >= 1`),
  ],
);

export const matchPredictions = pgTable(
  'match_predictions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    predictedHomeScore: integer('predicted_home_score').notNull(),
    predictedAwayScore: integer('predicted_away_score').notNull(),
    pointsAwarded: integer('points_awarded'),
    scoredAt: timestamp('scored_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_predictions_match_user_uidx').on(t.matchId, t.userId),
    index('match_predictions_tournament_user_idx').on(t.tournamentId, t.userId),
    index('match_predictions_match_id_idx').on(t.matchId),
    index('match_predictions_user_id_idx').on(t.userId),
    check(
      'match_predictions_scores_non_negative_check',
      sql`${t.predictedHomeScore} >= 0 AND ${t.predictedAwayScore} >= 0`,
    ),
    check(
      'match_predictions_points_non_negative_check',
      sql`${t.pointsAwarded} IS NULL OR ${t.pointsAwarded} >= 0`,
    ),
  ],
);

export const matchMvpVotes = pgTable(
  'match_mvp_votes',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    voterUserId: text('voter_user_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    voterFingerprint: text('voter_fingerprint'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_mvp_votes_match_user_uidx')
      .on(t.matchId, t.voterUserId)
      .where(sql`${t.voterUserId} IS NOT NULL`),
    uniqueIndex('match_mvp_votes_match_fingerprint_uidx')
      .on(t.matchId, t.voterFingerprint)
      .where(sql`${t.voterFingerprint} IS NOT NULL`),
    index('match_mvp_votes_match_player_idx').on(t.matchId, t.playerId),
    index('match_mvp_votes_tournament_idx').on(t.tournamentId),
    index('match_mvp_votes_player_idx').on(t.playerId),
    check(
      'match_mvp_votes_voter_present_check',
      sql`${t.voterUserId} IS NOT NULL OR ${t.voterFingerprint} IS NOT NULL`,
    ),
  ],
);

export const matchRecaps = pgTable(
  'match_recaps',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    locale: appLocaleEnum('locale').notNull(),
    headline: text('headline').notNull(),
    summary: text('summary').notNull(),
    highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
    provider: aiProviderEnum('provider').notNull().default('deterministic'),
    modelName: text('model_name').notNull().default('deterministic-v1'),
    generatedAt: timestamp('generated_at', {
      withTimezone: true,
      mode: 'date',
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('match_recaps_match_locale_uidx').on(t.matchId, t.locale),
    index('match_recaps_tournament_idx').on(t.tournamentId),
    index('match_recaps_match_id_idx').on(t.matchId),
  ],
);

export const analyticsEmbeddings = pgTable(
  'analytics_embeddings',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    matchId: uuid('match_id').references(() => matches.id, {
      onDelete: 'cascade',
    }),
    sourceType: embeddingSourceTypeEnum('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    locale: appLocaleEnum('locale').notNull().default('fr'),
    contentText: text('content_text').notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    /** 384-dim L2-normalized embedding stored as native PG18 real[] while awaiting pgvector image. */
    embedding: real('embedding').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('analytics_embeddings_source_uidx').on(
      t.sourceType,
      t.sourceId,
      t.locale,
    ),
    index('analytics_embeddings_tournament_idx').on(t.tournamentId, t.locale),
    index('analytics_embeddings_org_idx').on(t.organizationId),
    index('analytics_embeddings_match_idx').on(t.matchId),
    check(
      'analytics_embeddings_dimensions_check',
      sql`cardinality(${t.embedding}) = 384`,
    ),
  ],
);

export const seasonArchives = pgTable(
  'season_archives',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    seasonId: uuid('season_id').references(() => seasons.id, {
      onDelete: 'cascade',
    }),
    tournamentId: uuid('tournament_id').references(() => tournaments.id, {
      onDelete: 'cascade',
    }),
    scope: archiveScopeEnum('scope').notNull(),
    locale: appLocaleEnum('locale').notNull().default('fr'),
    status: archiveStatusEnum('status').notNull().default('PENDING'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull().default('application/zip'),
    sizeBytes: integer('size_bytes').notNull().default(0),
    storageDriver: text('storage_driver').notNull().default('postgres'),
    storageKey: text('storage_key'),
    sha256: text('sha256'),
    summarySnapshot: jsonb('summary_snapshot').$type<Record<
      string,
      unknown
    > | null>(),
    content: bytea('content'),
    errorMessage: text('error_message'),
    requestedByUserId: text('requested_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    generatedAt: timestamp('generated_at', {
      withTimezone: true,
      mode: 'date',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('season_archives_org_created_idx').on(t.organizationId, t.createdAt),
    index('season_archives_season_id_idx').on(t.seasonId),
    index('season_archives_tournament_id_idx').on(t.tournamentId),
    index('season_archives_status_idx').on(t.status),
    check('season_archives_size_non_negative_check', sql`${t.sizeBytes} >= 0`),
    check(
      'season_archives_scope_target_check',
      sql`(${t.scope} = 'TOURNAMENT' AND ${t.tournamentId} IS NOT NULL) OR (${t.scope} = 'SEASON' AND ${t.seasonId} IS NOT NULL)`,
    ),
    check(
      'season_archives_pg_ready_content_check',
      sql`${t.storageDriver} <> 'postgres' OR ${t.status} <> 'READY' OR ${t.content} IS NOT NULL`,
    ),
  ],
);
