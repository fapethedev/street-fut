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
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { organization, user } from './auth.schema.js';
import {
  appLocaleEnum,
  commentaryKindEnum,
  documentStatusEnum,
  documentTypeEnum,
  lineupRoleEnum,
  matchEventTypeEnum,
  matchStatusEnum,
  playerAvailabilityStatusEnum,
  rsvpStatusEnum,
  signatureRoleEnum,
  sportCategoryEnum,
  sportVariantEnum,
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

export const tournaments = pgTable(
  'tournaments',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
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
