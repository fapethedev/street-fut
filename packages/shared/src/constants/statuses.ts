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
  'GOAL',
  'ASSIST',
  'YELLOW_CARD',
  'RED_CARD',
  'PENALTY_SCORED',
  'PENALTY_MISSED',
  'OWN_GOAL',
  'PERIOD_START',
  'PERIOD_END',
  'MATCH_START',
  'MATCH_END',
  'CUSTOM',
] as const;
export type MatchEventType = (typeof MATCH_EVENT_TYPES)[number];

export const ORG_ROLES = ['organizer', 'referee', 'captain'] as const;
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
