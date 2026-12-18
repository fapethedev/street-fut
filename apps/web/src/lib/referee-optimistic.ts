import type { CreateMatchEventInput, components } from '@street-fut/shared';

export type MatchDetail = components['schemas']['MatchDetailDto'];
export type MatchEvent = components['schemas']['MatchEventDto'];
export type DocumentRecord = components['schemas']['DocumentDto'];

export function recomputeScoresFromEvents(
  events: MatchEvent[],
  homeTeamId: string | null,
  awayTeamId: string | null,
): { homeScore: number; awayScore: number } {
  let homeScore = 0;
  let awayScore = 0;

  if (!homeTeamId || !awayTeamId) {
    return { homeScore, awayScore };
  }

  for (const event of events) {
    if (event.voidedAt) continue;

    if (event.type === 'GOAL' || event.type === 'PENALTY_SCORED') {
      if (event.teamId === homeTeamId) homeScore += 1;
      else if (event.teamId === awayTeamId) awayScore += 1;
    } else if (event.type === 'OWN_GOAL') {
      if (event.teamId === homeTeamId) awayScore += 1;
      else if (event.teamId === awayTeamId) homeScore += 1;
    }
  }

  return { homeScore, awayScore };
}

export function applyOptimisticEvent(
  match: MatchDetail,
  input: CreateMatchEventInput,
  refereeUserId = 'local-referee',
): MatchDetail {
  const alreadyExists = match.events.some(
    (ev) => ev.clientEventId === input.clientEventId,
  );
  if (alreadyExists) {
    return match;
  }

  const nowIso = new Date().toISOString();
  const optimisticEvent: MatchEvent = {
    id: `optimistic:${input.clientEventId}`,
    matchId: match.id,
    clientEventId: input.clientEventId,
    teamId: input.teamId ?? null,
    playerId: input.playerId ?? null,
    assistPlayerId: input.assistPlayerId ?? null,
    refereeUserId,
    type: input.type,
    minute: input.minute ?? null,
    payload: {},
    voidedAt: null,
    occurredAt: input.occurredAt ?? nowIso,
    createdAt: nowIso,
  };

  const events = [...match.events, optimisticEvent];
  const { homeScore, awayScore } = recomputeScoresFromEvents(
    events,
    match.homeTeamId,
    match.awayTeamId,
  );

  return {
    ...match,
    homeScore,
    awayScore,
    events,
    updatedAt: nowIso,
  };
}

export function applyOptimisticVoidEvent(
  match: MatchDetail,
  eventId: string,
): MatchDetail {
  const events = match.events.filter((ev) => ev.id !== eventId);
  const { homeScore, awayScore } = recomputeScoresFromEvents(
    events,
    match.homeTeamId,
    match.awayTeamId,
  );

  return {
    ...match,
    homeScore,
    awayScore,
    events,
    updatedAt: new Date().toISOString(),
  };
}

export function computeElapsedMinutes(
  startedAt: string | null,
  nowMs = Date.now(),
): number {
  if (!startedAt) return 1;
  const startedMs = new Date(startedAt).getTime();
  if (Number.isNaN(startedMs)) return 1;
  const diffMinutes = Math.floor((nowMs - startedMs) / 60_000) + 1;
  return Math.max(1, Math.min(diffMinutes, 180));
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (error instanceof TypeError) {
    return true;
  }
  if (error instanceof Error && /network|fetch|offline/i.test(error.message)) {
    return true;
  }
  return false;
}
