import type { MatchEventType } from '../constants/statuses.js';
import type { PeriodScore, SportRulesConfig } from './schemas.js';

export interface ScoringEventLike {
  type: MatchEventType;
  teamId: string | null;
  voidedAt?: string | Date | null;
}

export interface ComputedMatchScore {
  homeScore: number;
  awayScore: number;
  periodScores: PeriodScore[];
}

function getEventScoreDelta(
  type: MatchEventType,
  scoringMode: SportRulesConfig['scoringMode'],
): { points: number; creditOpponent: boolean } {
  if (scoringMode === 'POINTS') {
    switch (type) {
      case 'FREE_THROW_1PT':
        return { points: 1, creditOpponent: false };
      case 'FIELD_GOAL_2PT':
        return { points: 2, creditOpponent: false };
      case 'THREE_POINTER_3PT':
        return { points: 3, creditOpponent: false };
      default:
        return { points: 0, creditOpponent: false };
    }
  }

  if (scoringMode === 'SETS') {
    switch (type) {
      case 'POINT_SCORED':
      case 'ACE':
      case 'BLOCK_POINT':
      case 'ATTACK_KILL':
      case 'GOAL':
      case 'SEVEN_METER_SCORED':
        return { points: 1, creditOpponent: false };
      case 'DOUBLE_GOAL_2PT':
        return { points: 2, creditOpponent: false };
      case 'SERVICE_ERROR':
      case 'OWN_GOAL':
        return { points: 1, creditOpponent: true };
      default:
        return { points: 0, creditOpponent: false };
    }
  }

  // Default: GOALS (Football & Handball)
  switch (type) {
    case 'GOAL':
    case 'PENALTY_SCORED':
    case 'SEVEN_METER_SCORED':
      return { points: 1, creditOpponent: false };
    case 'DOUBLE_GOAL_2PT':
      return { points: 2, creditOpponent: false };
    case 'OWN_GOAL':
      return { points: 1, creditOpponent: true };
    default:
      return { points: 0, creditOpponent: false };
  }
}

function isSetTargetReached(
  homePoints: number,
  awayPoints: number,
  setNumber: number,
  rules: SportRulesConfig,
): boolean {
  const isDecidingSet =
    rules.setsToWin !== null && setNumber >= rules.setsToWin * 2 - 1;
  const target =
    isDecidingSet && rules.tieBreakTargetScore !== null
      ? rules.tieBreakTargetScore
      : rules.targetScore;

  if (target === null) {
    return false;
  }

  const maxScore = Math.max(homePoints, awayPoints);
  if (maxScore < target) {
    return false;
  }
  if (rules.winByTwo && Math.abs(homePoints - awayPoints) < 2) {
    return false;
  }
  return homePoints !== awayPoints;
}

/**
 * Pure multi-sport score & period/set computation engine shared identically between
 * NestJS (official PostgreSQL score derivation) and Next.js (offline optimistic UI).
 */
export function computeMatchScoreFromEvents(
  events: readonly ScoringEventLike[],
  homeTeamId: string | null,
  awayTeamId: string | null,
  rules: SportRulesConfig,
): ComputedMatchScore {
  if (!homeTeamId || !awayTeamId) {
    return { homeScore: 0, awayScore: 0, periodScores: [] };
  }

  const activeEvents = events.filter((ev) => !ev.voidedAt);
  const periods: PeriodScore[] = [
    { period: 1, home: 0, away: 0, completed: false },
  ];

  const getCurrentPeriod = () => periods[periods.length - 1]!;

  const advancePeriod = () => {
    const current = getCurrentPeriod();
    current.completed = true;
    periods.push({
      period: current.period + 1,
      home: 0,
      away: 0,
      completed: false,
    });
  };

  for (const event of activeEvents) {
    if (event.type === 'SET_END' || event.type === 'PERIOD_END') {
      const current = getCurrentPeriod();
      if (current.home > 0 || current.away > 0 || event.type === 'SET_END') {
        advancePeriod();
      }
      continue;
    }

    const { points, creditOpponent } = getEventScoreDelta(
      event.type,
      rules.scoringMode,
    );
    if (points <= 0 || !event.teamId) {
      continue;
    }

    const current = getCurrentPeriod();
    if (event.teamId === homeTeamId) {
      if (creditOpponent) current.away += points;
      else current.home += points;
    } else if (event.teamId === awayTeamId) {
      if (creditOpponent) current.home += points;
      else current.away += points;
    } else {
      continue;
    }

    if (
      rules.scoringMode === 'SETS' &&
      isSetTargetReached(current.home, current.away, current.period, rules)
    ) {
      advancePeriod();
    }
  }

  // Drop trailing untouched empty period beyond period 1
  if (
    periods.length > 1 &&
    periods[periods.length - 1]!.home === 0 &&
    periods[periods.length - 1]!.away === 0 &&
    !periods[periods.length - 1]!.completed
  ) {
    periods.pop();
  }

  if (rules.scoringMode === 'SETS') {
    let homeSets = 0;
    let awaySets = 0;
    for (const p of periods) {
      if (!p.completed) continue;
      if (p.home > p.away) homeSets += 1;
      else if (p.away > p.home) awaySets += 1;
    }
    return {
      homeScore: homeSets,
      awayScore: awaySets,
      periodScores: periods,
    };
  }

  let homeTotal = 0;
  let awayTotal = 0;
  for (const p of periods) {
    homeTotal += p.home;
    awayTotal += p.away;
  }

  return {
    homeScore: homeTotal,
    awayScore: awayTotal,
    periodScores: periods,
  };
}
