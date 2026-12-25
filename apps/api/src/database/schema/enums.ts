import { pgEnum } from 'drizzle-orm/pg-core';
import {
  AI_PROVIDERS,
  ARCHIVE_SCOPES,
  ARCHIVE_STATUSES,
  CHECKIN_RESULTS,
  COMMENTARY_KINDS,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  EMBEDDING_SOURCE_TYPES,
  LINEUP_ROLES,
  LOCALES,
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  NOTIFICATION_CHANNEL_TYPES,
  NOTIFICATION_DELIVERY_STATUSES,
  NOTIFICATION_EVENT_TYPES,
  PLAYER_AVAILABILITY_STATUSES,
  RSVP_STATUSES,
  SEASON_STATUSES,
  SIGNATURE_ROLES,
  SPONSOR_TIERS,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
  TICKET_PAYMENT_STATUSES,
  TICKET_STATUSES,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
} from '@street-fut/shared';

export const appLocaleEnum = pgEnum('app_locale', LOCALES);
export const matchStatusEnum = pgEnum('match_status', MATCH_STATUSES);
export const tournamentFormatEnum = pgEnum(
  'tournament_format',
  TOURNAMENT_FORMATS,
);
export const tournamentStatusEnum = pgEnum(
  'tournament_status',
  TOURNAMENT_STATUSES,
);
export const sportCategoryEnum = pgEnum('sport_category', SPORT_CATEGORIES);
export const sportVariantEnum = pgEnum('sport_variant', SPORT_VARIANTS);
export const matchEventTypeEnum = pgEnum(
  'match_event_type',
  MATCH_EVENT_TYPES,
);
export const documentTypeEnum = pgEnum('document_type', DOCUMENT_TYPES);
export const documentStatusEnum = pgEnum('document_status', DOCUMENT_STATUSES);
export const playerAvailabilityStatusEnum = pgEnum(
  'player_availability_status',
  PLAYER_AVAILABILITY_STATUSES,
);
export const rsvpStatusEnum = pgEnum('rsvp_status', RSVP_STATUSES);
export const lineupRoleEnum = pgEnum('lineup_role', LINEUP_ROLES);
export const signatureRoleEnum = pgEnum('signature_role', SIGNATURE_ROLES);
export const commentaryKindEnum = pgEnum('commentary_kind', COMMENTARY_KINDS);
export const sponsorTierEnum = pgEnum('sponsor_tier', SPONSOR_TIERS);
export const ticketPaymentStatusEnum = pgEnum(
  'ticket_payment_status',
  TICKET_PAYMENT_STATUSES,
);
export const ticketStatusEnum = pgEnum('ticket_status', TICKET_STATUSES);
export const checkinResultEnum = pgEnum('checkin_result', CHECKIN_RESULTS);
export const notificationChannelTypeEnum = pgEnum(
  'notification_channel_type',
  NOTIFICATION_CHANNEL_TYPES,
);
export const notificationEventTypeEnum = pgEnum(
  'notification_event_type',
  NOTIFICATION_EVENT_TYPES,
);
export const notificationDeliveryStatusEnum = pgEnum(
  'notification_delivery_status',
  NOTIFICATION_DELIVERY_STATUSES,
);
export const aiProviderEnum = pgEnum('ai_provider', AI_PROVIDERS);
export const embeddingSourceTypeEnum = pgEnum(
  'embedding_source_type',
  EMBEDDING_SOURCE_TYPES,
);
export const seasonStatusEnum = pgEnum('season_status', SEASON_STATUSES);
export const archiveScopeEnum = pgEnum('archive_scope', ARCHIVE_SCOPES);
export const archiveStatusEnum = pgEnum('archive_status', ARCHIVE_STATUSES);
