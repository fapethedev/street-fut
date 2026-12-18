import { describe, expect, it } from 'vitest';
import { PDF_MESSAGES } from './i18n/pdf-messages.js';
import { PdfRendererService } from './pdf-renderer.service.js';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj)
    .flatMap(([key, value]) => {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return collectKeys(value as Record<string, unknown>, fullKey);
      }
      return [fullKey];
    })
    .sort();
}

describe('PdfRendererService & i18n messages', () => {
  const service = new PdfRendererService();

  it('maintains strict key parity between fr and en PDF dictionaries', () => {
    expect(
      collectKeys(PDF_MESSAGES.fr as unknown as Record<string, unknown>),
    ).toEqual(
      collectKeys(PDF_MESSAGES.en as unknown as Record<string, unknown>),
    );
  });

  it.each(['fr', 'en'] as const)(
    'renders a valid official match sheet PDF buffer in %s',
    async (locale) => {
      const pdf = await service.renderMatchSheet({
        documentId: '01950000-0000-7000-8000-000000000001',
        locale,
        generatedAt: new Date('2026-12-18T14:00:00.000Z'),
        organizationName: 'Ligue Urbaine Paris',
        tournamentName: 'Street Cup 2026',
        sportOrGame: 'Football 5v5',
        matchId: '01950000-0000-7000-8000-000000000010',
        round: 1,
        leg: 1,
        status: 'FINISHED',
        homeTeamName: 'FC Belleville',
        awayTeamName: 'Olympique Nation',
        homeScore: 2,
        awayScore: 1,
        winnerTeamName: 'FC Belleville',
        refereeName: 'Alex Martin',
        refereeUserId: 'ref-user-123456',
        scheduledAt: new Date('2026-12-18T12:00:00.000Z'),
        finishedAt: new Date('2026-12-18T13:05:00.000Z'),
        homePlayers: [
          { id: 'p1', displayName: 'Karim B.', jerseyNumber: 10 },
          { id: 'p2', displayName: 'Lucas D.', jerseyNumber: 7 },
        ],
        awayPlayers: [{ id: 'p3', displayName: 'Nabil K.', jerseyNumber: 9 }],
        events: [
          {
            id: 'e1',
            type: 'GOAL',
            minute: 14,
            teamName: 'FC Belleville',
            playerName: 'Karim B.',
            assistPlayerName: 'Lucas D.',
            occurredAt: new Date('2026-12-18T12:14:00.000Z'),
          },
          {
            id: 'e2',
            type: 'YELLOW_CARD',
            minute: 27,
            teamName: 'Olympique Nation',
            playerName: 'Nabil K.',
            assistPlayerName: null,
            occurredAt: new Date('2026-12-18T12:27:00.000Z'),
          },
        ],
        auditEntries: [],
      });

      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.byteLength).toBeGreaterThan(1000);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.includes('%%EOF')).toBe(true);
    },
  );

  it.each(['fr', 'en'] as const)(
    'renders a valid player license PDF buffer in %s',
    async (locale) => {
      const pdf = await service.renderPlayerLicense({
        documentId: '01950000-0000-7000-8000-000000000002',
        locale,
        generatedAt: new Date('2026-12-18T14:00:00.000Z'),
        organizationName: 'Ligue Urbaine Paris',
        tournamentName: 'Street Cup 2026',
        sportOrGame: 'Football 5v5',
        teamName: 'FC Belleville',
        playerId: '01950000-0000-7000-8000-000000000020',
        displayName: 'Karim B.',
        jerseyNumber: 10,
        licenseCode: 'SF-2026-0010',
      });

      expect(pdf.byteLength).toBeGreaterThan(1000);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.includes('%%EOF')).toBe(true);
    },
  );

  it.each(['fr', 'en'] as const)(
    'renders a valid tournament bracket PDF buffer in %s',
    async (locale) => {
      const pdf = await service.renderTournamentBracket({
        documentId: '01950000-0000-7000-8000-000000000003',
        locale,
        generatedAt: new Date('2026-12-18T14:00:00.000Z'),
        organizationName: 'Ligue Urbaine Paris',
        tournamentName: 'Street Knockout 2026',
        sportOrGame: 'Rocket League',
        rounds: [
          {
            round: 1,
            matches: [
              {
                id: 'm1',
                bracketSlot: 1,
                homeTeamName: 'Team Alpha',
                awayTeamName: 'Team Beta',
                homeScore: 3,
                awayScore: 1,
                winnerTeamName: 'Team Alpha',
                status: 'FINISHED',
              },
              {
                id: 'm2',
                bracketSlot: 2,
                homeTeamName: 'Team Gamma',
                awayTeamName: 'Team Delta',
                homeScore: 2,
                awayScore: 4,
                winnerTeamName: 'Team Delta',
                status: 'FINISHED',
              },
            ],
          },
          {
            round: 2,
            matches: [
              {
                id: 'm3',
                bracketSlot: 1,
                homeTeamName: 'Team Alpha',
                awayTeamName: 'Team Delta',
                homeScore: 0,
                awayScore: 0,
                winnerTeamName: null,
                status: 'SCHEDULED',
              },
            ],
          },
        ],
      });

      expect(pdf.byteLength).toBeGreaterThan(1000);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.includes('%%EOF')).toBe(true);
    },
  );
});
