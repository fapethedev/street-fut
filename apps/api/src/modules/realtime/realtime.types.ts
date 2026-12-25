import type { MatchStatus } from '@street-fut/shared';

export const PG_LIVE_CHANNEL = 'street_fut_live';

export type LiveNotificationType =
  | 'match.started'
  | 'match.event_recorded'
  | 'match.event_voided'
  | 'match.finished'
  | 'match.disputed'
  | 'match.corrected'
  | 'match.signature_recorded'
  | 'match.commentary_posted'
  | 'match.commentary_deleted'
  | 'match.mvp_voted'
  | 'document.ready';

export interface LiveNotificationPayload {
  type: LiveNotificationType;
  tournamentId: string;
  matchId: string | null;
  status?: MatchStatus;
  homeScore?: number;
  awayScore?: number;
  eventId?: string;
  documentId?: string;
  updatedAt: string;
}
