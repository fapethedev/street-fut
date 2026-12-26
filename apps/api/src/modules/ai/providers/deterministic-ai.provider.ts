import type { AppLocale, MatchEventType } from '@street-fut/shared';
import {
  EMBEDDING_DIMENSIONS,
  type AiProvider,
  type GeneratedRecapResult,
  type MatchRecapSourceData,
} from './ai-provider.interface.js';

const SCORING_POINTS: Partial<Record<MatchEventType, number>> = {
  GOAL: 1,
  PENALTY_SCORED: 1,
  OWN_GOAL: 1,
  FREE_THROW_1PT: 1,
  FIELD_GOAL_2PT: 2,
  THREE_POINTER_3PT: 3,
  POINT_SCORED: 1,
  ACE: 1,
  BLOCK_POINT: 1,
  ATTACK_KILL: 1,
  DOUBLE_GOAL_2PT: 2,
  SEVEN_METER_SCORED: 1,
};

function hashToken32(token: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Produces a deterministic L2-normalized 384-dimension vector using hashed word unigrams
 * and character trigrams so PostgreSQL cosine similarity works 100% offline.
 */
export function deterministicEmbed384(text: string): number[] {
  const vec = new Float32Array(EMBEDDING_DIMENSIONS);
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();

  if (!normalized) {
    vec[0] = 1;
    return Array.from(vec);
  }

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 2);
  for (const token of tokens) {
    const idx = hashToken32(token) % EMBEDDING_DIMENSIONS;
    const sign = (hashToken32(token, 1315423911) & 1) === 0 ? 1 : -1;
    vec[idx]! += sign * 2;
    if (token.length >= 3) {
      for (let i = 0; i <= token.length - 3; i++) {
        const tri = token.slice(i, i + 3);
        const triIdx = hashToken32(tri, 2654435761) % EMBEDDING_DIMENSIONS;
        vec[triIdx]! += sign * 0.5;
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
    normSq += vec[i]! * vec[i]!;
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) {
    vec[0] = 1;
  } else {
    for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
      vec[i]! /= norm;
    }
  }

  return Array.from(vec);
}

export class DeterministicAiProvider implements AiProvider {
  readonly name = 'deterministic' as const;

  async generateMatchRecap(
    source: MatchRecapSourceData,
    locale: AppLocale,
  ): Promise<GeneratedRecapResult> {
    const isFr = locale === 'fr';
    const halfMinute = Math.max(
      1,
      Math.round((source.periodDurationMinutes * source.periodsCount) / 2),
    );

    let runningHome = 0;
    let runningAway = 0;
    let homeMaxDeficit = 0;
    let awayMaxDeficit = 0;
    let firstHalfScoring = 0;
    let secondHalfScoring = 0;
    let yellowCards = 0;
    let redCards = 0;
    const scorerCounts = new Map<string, number>();

    for (const ev of source.events) {
      const pts = SCORING_POINTS[ev.type] ?? 0;
      if (pts > 0) {
        const isOwnGoal = ev.type === 'OWN_GOAL';
        if (ev.teamId === source.homeTeamId) {
          if (isOwnGoal) runningAway += pts;
          else runningHome += pts;
        } else if (ev.teamId === source.awayTeamId) {
          if (isOwnGoal) runningHome += pts;
          else runningAway += pts;
        }
        const diff = runningHome - runningAway;
        if (diff < 0) homeMaxDeficit = Math.max(homeMaxDeficit, -diff);
        if (diff > 0) awayMaxDeficit = Math.max(awayMaxDeficit, diff);

        if ((ev.minute ?? 0) <= halfMinute) firstHalfScoring += pts;
        else secondHalfScoring += pts;

        if (ev.playerName && !isOwnGoal) {
          scorerCounts.set(
            ev.playerName,
            (scorerCounts.get(ev.playerName) ?? 0) + pts,
          );
        }
      }
      if (ev.type === 'YELLOW_CARD') yellowCards += 1;
      if (ev.type === 'RED_CARD' || ev.type === 'BLUE_CARD') redCards += 1;
    }

    const winnerName =
      source.homeScore > source.awayScore
        ? source.homeTeamName
        : source.awayScore > source.homeScore
          ? source.awayTeamName
          : null;
    const comeback =
      (source.homeScore > source.awayScore && homeMaxDeficit >= 1) ||
      (source.awayScore > source.homeScore && awayMaxDeficit >= 1);

    const topScorer = [...scorerCounts.entries()].sort((a, b) => b[1] - a[1])[0];

    const headline = winnerName
      ? comeback
        ? isFr
          ? `Remontée décisive : ${winnerName} s'impose ${source.homeScore}–${source.awayScore}`
          : `Statement comeback: ${winnerName} prevails ${source.homeScore}–${source.awayScore}`
        : isFr
          ? `${winnerName} remporte le duel ${source.homeScore}–${source.awayScore}`
          : `${winnerName} takes the win ${source.homeScore}–${source.awayScore}`
      : isFr
        ? `Match nul accroché entre ${source.homeTeamName} et ${source.awayTeamName} (${source.homeScore}–${source.awayScore})`
        : `Tight draw between ${source.homeTeamName} and ${source.awayTeamName} (${source.homeScore}–${source.awayScore})`;

    const sentences: string[] = [];
    sentences.push(
      isFr
        ? `Dans le cadre de ${source.tournamentName}, ${source.homeTeamName} et ${source.awayTeamName} ont livré une rencontre rythmée conclue sur le score de ${source.homeScore}–${source.awayScore}.`
        : `In ${source.tournamentName}, ${source.homeTeamName} and ${source.awayTeamName} played out a competitive clash finishing ${source.homeScore}–${source.awayScore}.`,
    );
    if (comeback && winnerName) {
      sentences.push(
        isFr
          ? `${winnerName} a su renverser la rencontre après avoir été mené au tableau d'affichage.`
          : `${winnerName} turned the contest around after trailing earlier in the match.`,
      );
    }
    if (firstHalfScoring + secondHalfScoring > 0) {
      sentences.push(
        isFr
          ? `Répartition offensive : ${firstHalfScoring} unité(s) avant la ${halfMinute}e minute et ${secondHalfScoring} après la pause.`
          : `Scoring split: ${firstHalfScoring} before minute ${halfMinute} and ${secondHalfScoring} after the break.`,
      );
    }
    if (topScorer) {
      sentences.push(
        isFr
          ? `Meilleur réalisateur du match : ${topScorer[0]} (${topScorer[1]}).`
          : `Top performer on the scoresheet: ${topScorer[0]} (${topScorer[1]}).`,
      );
    }
    if (yellowCards + redCards > 0) {
      sentences.push(
        isFr
          ? `Discipline : ${yellowCards} carton(s) jaune(s) et ${redCards} exclusion(s).`
          : `Discipline: ${yellowCards} yellow card(s) and ${redCards} dismissal(s).`,
      );
    }

    const highlights: string[] = [];
    if (comeback && winnerName) {
      highlights.push(
        isFr
          ? `Renversement de situation réussi par ${winnerName}`
          : `Comeback victory completed by ${winnerName}`,
      );
    }
    if (topScorer) {
      highlights.push(
        isFr
          ? `Impact décisif : ${topScorer[0]} (${topScorer[1]})`
          : `Key finisher: ${topScorer[0]} (${topScorer[1]})`,
      );
    }
    highlights.push(
      isFr
        ? `Efficacité : ${firstHalfScoring} (1re partie) / ${secondHalfScoring} (2e partie)`
        : `Efficiency: ${firstHalfScoring} (first half) / ${secondHalfScoring} (second half)`,
    );
    if (redCards > 0) {
      highlights.push(
        isFr
          ? `Fait disciplinaire : ${redCards} carton(s) rouge(s)/bleu(s)`
          : `Disciplinary flashpoint: ${redCards} red/blue card(s)`,
      );
    }
    if (source.mvpName) {
      highlights.push(
        isFr
          ? `Homme du Match (MVP) : ${source.mvpName}`
          : `Man of the Match (MVP): ${source.mvpName}`,
      );
    }
    for (const note of source.commentaryHighlights.slice(0, 2)) {
      highlights.push(note);
    }

    return {
      locale,
      headline,
      summary: sentences.join(' '),
      highlights,
      provider: 'deterministic',
      modelName: 'deterministic-v1',
    };
  }

  async embedText(text: string): Promise<number[]> {
    return deterministicEmbed384(text);
  }
}
