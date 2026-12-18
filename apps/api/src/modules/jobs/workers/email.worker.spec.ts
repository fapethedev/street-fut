import { describe, expect, it } from 'vitest';
import {
  emailJobPayloadSchema,
  renderLocalizedEmail,
} from './email.worker.js';

describe('EmailWorker localized rendering', () => {
  it('renders magic-link emails in both fr and en', () => {
    const fr = renderLocalizedEmail({
      template: 'magic-link',
      to: 'ref@street-fut.local',
      locale: 'fr',
      url: 'http://localhost:3000/api/auth/magic-link/verify?token=abc',
    });
    const en = renderLocalizedEmail({
      template: 'magic-link',
      to: 'ref@street-fut.local',
      locale: 'en',
      url: 'http://localhost:3000/api/auth/magic-link/verify?token=abc',
    });

    expect(fr.subject).toContain('connexion');
    expect(en.subject).toContain('sign-in');
  });

  it('escapes HTML entities in organization invitations and dispute reasons', () => {
    const email = renderLocalizedEmail({
      template: 'match-disputed',
      to: 'org@street-fut.local',
      locale: 'en',
      tournamentName: 'Cup <2026>',
      matchLabel: 'A vs B',
      reason: '<script>alert("xss")</script>',
      matchUrl: 'http://localhost:3000/en/referee/match/123',
    });

    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('validates match-sheet-ready payload schema strictly', () => {
    const parsed = emailJobPayloadSchema.parse({
      template: 'match-sheet-ready',
      to: 'captain@street-fut.local',
      locale: 'fr',
      tournamentName: 'Ligue 5v5',
      matchLabel: 'FC A vs FC B',
      downloadUrl: 'http://localhost:3000/api/documents/123/download',
    });

    expect(parsed.template).toBe('match-sheet-ready');
    const rendered = renderLocalizedEmail(parsed);
    expect(rendered.subject).toContain('Feuille de match');
  });
});
