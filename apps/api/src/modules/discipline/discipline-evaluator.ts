import type { DisciplinaryRules, MatchEventType } from '@street-fut/shared';

export interface DisciplineEventInput {
  playerId: string | null;
  type: MatchEventType;
}

export interface ProposedSuspension {
  playerId: string;
  matchesTotal: number;
  reason: string;
}

/**
 * Pure multi-sport disciplinary evaluator.
 * Evaluates active events from a finished match against the tournament's JSONB disciplinary rules
 * and cumulative yellow cards earned prior to (and including) this match.
 */
export function evaluateMatchDiscipline(params: {
  rules: DisciplinaryRules;
  matchEvents: readonly DisciplineEventInput[];
  /** Total non-voided YELLOW_CARD count for each player across the tournament BEFORE this match. */
  priorYellowCardCounts: ReadonlyMap<string, number>;
}): ProposedSuspension[] {
  const { rules, matchEvents, priorYellowCardCounts } = params;
  const proposals: ProposedSuspension[] = [];

  const redCards = new Set<string>();
  const blueCards = new Set<string>();
  const matchYellows = new Map<string, number>();
  const matchTwoMinutes = new Map<string, number>();

  for (const event of matchEvents) {
    if (!event.playerId) continue;

    switch (event.type) {
      case 'RED_CARD':
        redCards.add(event.playerId);
        break;
      case 'BLUE_CARD':
        blueCards.add(event.playerId);
        break;
      case 'YELLOW_CARD':
        matchYellows.set(
          event.playerId,
          (matchYellows.get(event.playerId) ?? 0) + 1,
        );
        break;
      case 'TWO_MINUTE_SUSPENSION':
        matchTwoMinutes.set(
          event.playerId,
          (matchTwoMinutes.get(event.playerId) ?? 0) + 1,
        );
        break;
      default:
        break;
    }
  }

  for (const playerId of redCards) {
    proposals.push({
      playerId,
      matchesTotal: Math.max(1, rules.directRedSuspensionMatches),
      reason: 'DIRECT_RED_CARD',
    });
  }

  if (rules.blueCardSuspensionMatches !== null) {
    for (const playerId of blueCards) {
      proposals.push({
        playerId,
        matchesTotal: Math.max(1, rules.blueCardSuspensionMatches),
        reason: 'BLUE_CARD',
      });
    }
  }

  if (rules.twoMinuteExclusionsForRed !== null) {
    for (const [playerId, count] of matchTwoMinutes.entries()) {
      if (count >= rules.twoMinuteExclusionsForRed && !redCards.has(playerId)) {
        proposals.push({
          playerId,
          matchesTotal: Math.max(1, rules.directRedSuspensionMatches),
          reason: `THREE_TWO_MIN_EXCLUSIONS_${count}`,
        });
      }
    }
  }

  if (rules.yellowCardsForSuspension !== null) {
    const threshold = rules.yellowCardsForSuspension;
    for (const [playerId, added] of matchYellows.entries()) {
      const prior = priorYellowCardCounts.get(playerId) ?? 0;
      const beforeBuckets = Math.floor(prior / threshold);
      const afterBuckets = Math.floor((prior + added) / threshold);
      const crossed = afterBuckets - beforeBuckets;
      if (crossed > 0) {
        proposals.push({
          playerId,
          matchesTotal: crossed,
          reason: `YELLOW_CARD_ACCUMULATION_${prior + added}`,
        });
      }
    }
  }

  return proposals;
}
