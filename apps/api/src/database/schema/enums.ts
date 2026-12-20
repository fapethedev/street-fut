import { pgEnum } from 'drizzle-orm/pg-core';
import {
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  LOCALES,
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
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
