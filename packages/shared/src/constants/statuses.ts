export const MATCH_STATUSES = ['SCHEDULED', 'LIVE', 'FINISHED', 'DISPUTED'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const TOURNAMENT_FORMATS = ['LEAGUE', 'KNOCKOUT'] as const;
export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export const TOURNAMENT_STATUSES = [
  'DRAFT',
  'REGISTRATION',
  'IN_PROGRESS',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

export const MATCH_EVENT_TYPES = [
  // Shared & Football
  'GOAL',
  'ASSIST',
  'YELLOW_CARD',
  'RED_CARD',
  'PENALTY_SCORED',
  'PENALTY_MISSED',
  'OWN_GOAL',
  'SUBSTITUTION',
  'PERIOD_START',
  'PERIOD_END',
  'MATCH_START',
  'MATCH_END',
  'TIMEOUT',
  'CUSTOM',
  // Basketball
  'FREE_THROW_1PT',
  'FIELD_GOAL_2PT',
  'THREE_POINTER_3PT',
  'REBOUND',
  'STEAL',
  'BLOCK',
  'PERSONAL_FOUL',
  'TECHNICAL_FOUL',
  'UNSPORTSMANLIKE_FOUL',
  // Volleyball
  'POINT_SCORED',
  'ACE',
  'BLOCK_POINT',
  'ATTACK_KILL',
  'SERVICE_ERROR',
  'SET_END',
  // Handball
  'DOUBLE_GOAL_2PT',
  'SEVEN_METER_SCORED',
  'SEVEN_METER_MISSED',
  'TWO_MINUTE_SUSPENSION',
  'BLUE_CARD',
] as const;
export type MatchEventType = (typeof MATCH_EVENT_TYPES)[number];

export const ORG_ROLES = [
  'organizer',
  'referee',
  'captain',
  'player',
  'commentator',
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const PLATFORM_ROLES = ['admin', 'user'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const DOCUMENT_TYPES = [
  'MATCH_SHEET',
  'PLAYER_LICENSE',
  'TOURNAMENT_BRACKET',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const JOB_QUEUES = {
  SEND_EMAIL: 'email.send',
  GENERATE_PDF: 'document.generate-pdf',
  RECOMPUTE_ELO: 'standings.recompute-elo',
  REVALIDATE_CACHE: 'web.revalidate-cache',
  EVALUATE_DISCIPLINE: 'discipline.evaluate-match',
  DISPATCH_NOTIFICATION: 'notification.dispatch',
  GENERATE_MATCH_RECAP: 'ai.generate-match-recap',
  BUILD_ARCHIVE: 'archive.build-bundle',
} as const;

export type JobQueueName = (typeof JOB_QUEUES)[keyof typeof JOB_QUEUES];

export const PLAYER_AVAILABILITY_STATUSES = [
  'AVAILABLE',
  'INJURED',
  'UNAVAILABLE',
  'SUSPENDED',
] as const;
export type PlayerAvailabilityStatus =
  (typeof PLAYER_AVAILABILITY_STATUSES)[number];

export const RSVP_STATUSES = ['PENDING', 'CONFIRMED', 'DECLINED'] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];

export const LINEUP_ROLES = ['STARTER', 'SUBSTITUTE'] as const;
export type LineupRole = (typeof LINEUP_ROLES)[number];

export const SIGNATURE_ROLES = [
  'HOME_CAPTAIN',
  'AWAY_CAPTAIN',
  'REFEREE',
] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];

export const COMMENTARY_KINDS = [
  'TEXT',
  'TACTICAL_SUB',
  'PHOTO',
  'HIGHLIGHT',
] as const;
export type CommentaryKind = (typeof COMMENTARY_KINDS)[number];

export const SPONSOR_TIERS = ['TITLE', 'GOLD', 'SILVER', 'PARTNER'] as const;
export type SponsorTier = (typeof SPONSOR_TIERS)[number];

export const TICKET_PAYMENT_STATUSES = [
  'FREE',
  'PAY_AT_GATE',
  'PAID',
  'CANCELLED',
] as const;
export type TicketPaymentStatus = (typeof TICKET_PAYMENT_STATUSES)[number];

export const TICKET_STATUSES = ['VALID', 'CHECKED_IN', 'REVOKED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const CHECKIN_RESULTS = [
  'ACCEPTED',
  'ALREADY_CHECKED_IN',
  'INVALID_SIGNATURE',
  'REVOKED',
  'UNKNOWN_TICKET',
] as const;
export type CheckinResult = (typeof CHECKIN_RESULTS)[number];

export const NOTIFICATION_CHANNEL_TYPES = [
  'DISCORD',
  'TELEGRAM',
  'WHATSAPP',
  'CUSTOM_WEBHOOK',
] as const;
export type NotificationChannelType =
  (typeof NOTIFICATION_CHANNEL_TYPES)[number];

export const NOTIFICATION_EVENT_TYPES = [
  'SCHEDULE_PUBLISHED',
  'MATCH_STARTED',
  'GOAL_SCORED',
  'MATCH_FINISHED',
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

export const NOTIFICATION_DELIVERY_STATUSES = [
  'SENT',
  'SKIPPED',
  'FAILED',
] as const;
export type NotificationDeliveryStatus =
  (typeof NOTIFICATION_DELIVERY_STATUSES)[number];

export const AI_PROVIDERS = [
  'deterministic',
  'gemini',
  'openai',
  'ollama',
] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

export const EMBEDDING_SOURCE_TYPES = [
  'MATCH_RECAP',
  'COMMENTARY',
  'MATCH_SUMMARY',
] as const;
export type EmbeddingSourceType = (typeof EMBEDDING_SOURCE_TYPES)[number];

export const ANALYTICS_INTENTS = [
  'GOALS_CONCEDED_AFTER_MINUTE',
  'GOALS_SCORED_BY_PERIOD',
  'TEAM_RECENT_FORM',
  'PLAYERS_AT_SUSPENSION_RISK',
  'DISCIPLINE_BY_TEAM',
  'TOP_SCORERS_AND_ASSISTS',
  'HOME_AWAY_EFFICIENCY',
  'SEMANTIC_RECAP_SEARCH',
] as const;
export type AnalyticsIntent = (typeof ANALYTICS_INTENTS)[number];

export const API_KEY_SCOPES = ['read', 'organizer'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const SEASON_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

export const ARCHIVE_SCOPES = ['TOURNAMENT', 'SEASON'] as const;
export type ArchiveScope = (typeof ARCHIVE_SCOPES)[number];

export const ARCHIVE_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type ArchiveStatus = (typeof ARCHIVE_STATUSES)[number];

export const IMPORT_TARGETS = [
  'TEAMS',
  'PLAYERS',
  'TEAMS_AND_PLAYERS',
] as const;
export type ImportTarget = (typeof IMPORT_TARGETS)[number];

export const IMPORT_FORMATS = ['CSV', 'XLSX'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export const IMPORT_MODES = ['CREATE_ONLY', 'UPSERT'] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

export const IMPORT_ROW_STATUSES = ['VALID', 'DUPLICATE', 'ERROR'] as const;
export type ImportRowStatus = (typeof IMPORT_ROW_STATUSES)[number];
