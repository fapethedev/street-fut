import {
  MVP_VOTING_POST_FINISH_MINUTES,
  MVP_VOTING_WINDOW_LAST_MINUTES,
  type MatchStatus,
  type PeriodScore,
  type SportRulesConfig,
} from '@street-fut/shared';

export type MvpWindowReason =
  | 'LIVE_FINAL_WINDOW'
  | 'POST_MATCH_WINDOW'
  | 'NOT_STARTED'
  | 'TOO_EARLY'
  | 'WINDOW_CLOSED'
  | 'DISPUTED';

export interface MvpVotingWindowState {
  open: boolean;
  reason: MvpWindowReason;
  opensInMinutes: number | null;
}

export function evaluateMvpVotingWindow(input: {
  status: MatchStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  homeScore: number;
  awayScore: number;
  periodScores: PeriodScore[] | null;
  rulesConfig: SportRulesConfig | null;
  now?: Date;
}): MvpVotingWindowState {
  const now = input.now ?? new Date();

  if (input.status === 'SCHEDULED') {
    return { open: false, reason: 'NOT_STARTED', opensInMinutes: null };
  }

  if (input.status === 'DISPUTED') {
    return { open: false, reason: 'DISPUTED', opensInMinutes: null };
  }

  if (input.status === 'FINISHED') {
    if (!input.finishedAt) {
      return { open: true, reason: 'POST_MATCH_WINDOW', opensInMinutes: 0 };
    }
    const elapsedAfterFinishMin =
      (now.getTime() - input.finishedAt.getTime()) / 60_000;
    if (elapsedAfterFinishMin <= MVP_VOTING_POST_FINISH_MINUTES) {
      return { open: true, reason: 'POST_MATCH_WINDOW', opensInMinutes: 0 };
    }
    return { open: false, reason: 'WINDOW_CLOSED', opensInMinutes: null };
  }

  // LIVE match
  const rules = input.rulesConfig;
  if (rules?.scoringMode === 'SETS') {
    const setsToWin = rules.setsToWin ?? 2;
    const completedSets = input.periodScores?.length ?? 0;
    if (
      Math.max(input.homeScore, input.awayScore) >= setsToWin - 1 ||
      completedSets >= 1
    ) {
      return { open: true, reason: 'LIVE_FINAL_WINDOW', opensInMinutes: 0 };
    }
    return { open: false, reason: 'TOO_EARLY', opensInMinutes: null };
  }

  const totalDurationMinutes =
    (rules?.periodsCount ?? 2) * (rules?.periodDurationMinutes ?? 15);
  const openAtMinute = Math.max(
    0,
    totalDurationMinutes - MVP_VOTING_WINDOW_LAST_MINUTES,
  );
  if (!input.startedAt) {
    return {
      open: openAtMinute === 0,
      reason: openAtMinute === 0 ? 'LIVE_FINAL_WINDOW' : 'TOO_EARLY',
      opensInMinutes: openAtMinute,
    };
  }
  const elapsedMin = (now.getTime() - input.startedAt.getTime()) / 60_000;
  if (elapsedMin >= openAtMinute) {
    return { open: true, reason: 'LIVE_FINAL_WINDOW', opensInMinutes: 0 };
  }

  return {
    open: false,
    reason: 'TOO_EARLY',
    opensInMinutes: Math.ceil(openAtMinute - elapsedMin),
  };
}
