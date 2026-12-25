import { describe, expect, it } from 'vitest';
import { parseNaturalLanguageQuestion } from './nl-query-parser.js';
import {
  DeterministicAiProvider,
  deterministicEmbed384,
} from './providers/deterministic-ai.provider.js';

describe('AI Provider & NL Query Compiler', () => {
  it('generates L2-normalized 384-dimension deterministic embeddings', () => {
    const vec = deterministicEmbed384('Remontée incroyable du FC Belleville');
    expect(vec).toHaveLength(384);
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it('produces bilingual comeback recaps with highlights', async () => {
    const provider = new DeterministicAiProvider();
    const source = {
      matchId: 'm-1',
      tournamentName: 'Cup Paris',
      sportVariant: 'football_5v5',
      homeTeamId: 'h',
      awayTeamId: 'a',
      homeTeamName: 'FC Belleville',
      awayTeamName: 'AS Bastille',
      homeScore: 2,
      awayScore: 1,
      periodDurationMinutes: 20,
      periodsCount: 2,
      events: [
        {
          type: 'GOAL' as const,
          minute: 10,
          teamId: 'a',
          teamName: 'AS Bastille',
          playerName: 'Leo',
          assistPlayerName: null,
        },
        {
          type: 'GOAL' as const,
          minute: 30,
          teamId: 'h',
          teamName: 'FC Belleville',
          playerName: 'Karim',
          assistPlayerName: null,
        },
        {
          type: 'GOAL' as const,
          minute: 38,
          teamId: 'h',
          teamName: 'FC Belleville',
          playerName: 'Karim',
          assistPlayerName: null,
        },
      ],
      commentaryHighlights: ['Superbe ambiance'],
      mvpName: 'Karim',
    };

    const fr = await provider.generateMatchRecap(source, 'fr');
    const en = await provider.generateMatchRecap(source, 'en');
    expect(fr.headline).toContain('Remontée');
    expect(en.headline).toContain('comeback');
    expect(fr.highlights.some((h) => h.includes('MVP'))).toBe(true);
  });

  it('parses FR and EN natural-language analytics questions safely into Zod intents', () => {
    expect(
      parseNaturalLanguageQuestion(
        'Quelle équipe encaisse le plus de buts après la 75e minute ?',
      ),
    ).toMatchObject({
      intent: 'GOALS_CONCEDED_AFTER_MINUTE',
      minuteThreshold: 75,
    });

    expect(
      parseNaturalLanguageQuestion(
        'List players at suspension risk before the final',
      ),
    ).toMatchObject({ intent: 'PLAYERS_AT_SUSPENSION_RISK' });

    expect(
      parseNaturalLanguageQuestion(
        'Résume la forme des 5 derniers matchs',
      ),
    ).toMatchObject({ intent: 'TEAM_RECENT_FORM', recentMatchesCount: 5 });

    expect(
      parseNaturalLanguageQuestion('Raconte la finale incroyable de Belleville'),
    ).toMatchObject({ intent: 'SEMANTIC_RECAP_SEARCH' });
  });
});
