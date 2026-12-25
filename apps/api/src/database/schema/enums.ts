import { pgEnum } from 'drizzle-orm/pg-core';
import {
  COMMENTARY_KINDS,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  LINEUP_ROLES,
  LOCALES,
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  PLAYER_AVAILABILITY_STATUSES,
  RSVP_STATUSES,
  SIGNATURE_ROLES,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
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
