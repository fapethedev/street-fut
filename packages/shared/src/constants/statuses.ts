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
} as const;

export type JobQueueName = (typeof JOB_QUEUES)[keyof typeof JOB_QUEUES];
