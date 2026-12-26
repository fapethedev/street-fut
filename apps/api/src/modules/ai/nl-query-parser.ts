import {
  analyticsQueryIntentSchema,
  type AnalyticsQueryIntent,
} from '@street-fut/shared';

function normalizeQuestion(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Safely compiles a natural-language question (FR/EN) into a strictly validated
 * finite intent schema — zero raw SQL is ever generated or executed from user input.
 */
export function parseNaturalLanguageQuestion(
  question: string,
): AnalyticsQueryIntent {
  const q = normalizeQuestion(question);
  const minuteMatch = q.match(/(?:apres|after|>=?|minute)\s*(\d{1,3})/);
  const minuteThreshold = minuteMatch
    ? Math.min(200, Number.parseInt(minuteMatch[1]!, 10))
    : undefined;

  if (
    /(encaisse|conced|against|subit)/.test(q) &&
    /(minute|min|\d{1,2}e|\d{1,2}th|fin|late|apres|after)/.test(q)
  ) {
    return analyticsQueryIntentSchema.parse({
      intent: 'GOALS_CONCEDED_AFTER_MINUTE',
      minuteThreshold: minuteThreshold ?? 75,
      limit: 10,
    });
  }

  if (/(suspend|suspens|menace|risque|risk|threat|ban)/.test(q)) {
    return analyticsQueryIntentSchema.parse({
      intent: 'PLAYERS_AT_SUSPENSION_RISK',
      limit: 20,
    });
  }

  if (/(carton|faute|discipline|jaune|rouge|card|yellow|red|fair)/.test(q)) {
    return analyticsQueryIntentSchema.parse({
      intent: 'DISCIPLINE_BY_TEAM',
      limit: 10,
    });
  }

  if (/(mi-temps|periode|half|period|efficacite)/.test(q)) {
    return analyticsQueryIntentSchema.parse({
      intent: 'GOALS_SCORED_BY_PERIOD',
      limit: 10,
    });
  }

  if (/(domicile|exterieur|home|away)/.test(q)) {
    return analyticsQueryIntentSchema.parse({
      intent: 'HOME_AWAY_EFFICIENCY',
      limit: 10,
    });
  }

  if (/(forme|dernier|recent|form|streak|serie)/.test(q)) {
    const countMatch = q.match(/(\d{1,2})\s*(?:dernier|last|recent)/);
    return analyticsQueryIntentSchema.parse({
      intent: 'TEAM_RECENT_FORM',
      recentMatchesCount: countMatch
        ? Math.min(15, Math.max(1, Number.parseInt(countMatch[1]!, 10)))
        : 5,
      limit: 12,
    });
  }

  if (/(buteur|passeur|scorer|assist|top goal|meilleur)/.test(q)) {
    return analyticsQueryIntentSchema.parse({
      intent: 'TOP_SCORERS_AND_ASSISTS',
      limit: 10,
    });
  }

  return analyticsQueryIntentSchema.parse({
    intent: 'SEMANTIC_RECAP_SEARCH',
    searchQuery: question.trim(),
    limit: 5,
  });
}
