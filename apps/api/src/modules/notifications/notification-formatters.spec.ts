import { describe, expect, it } from 'vitest';
import {
  assertSafeWebhookUrl,
  formatChannelRequest,
  signWebhookBody,
} from './notification-formatters.js';

describe('notification-formatters', () => {
  it('blocks private/loopback and non-HTTPS webhooks in production', () => {
    expect(() =>
      assertSafeWebhookUrl('http://127.0.0.1:8080/hook', true),
    ).toThrow();
    expect(() =>
      assertSafeWebhookUrl('https://localhost/hook', true),
    ).toThrow();
    expect(() =>
      assertSafeWebhookUrl('https://169.254.169.254/latest/meta-data', true),
    ).toThrow();
    expect(
      assertSafeWebhookUrl('https://discord.com/api/webhooks/1/abc', true).host,
    ).toBe('discord.com');
    expect(
      assertSafeWebhookUrl('http://127.0.0.1:9999/hook', false).hostname,
    ).toBe('127.0.0.1');
  });

  it('formats Discord embeds and signs custom webhooks with HMAC-SHA256', () => {
    const discord = formatChannelRequest({
      type: 'DISCORD',
      locale: 'fr',
      webAppUrl: 'https://street-fut.example',
      event: {
        eventType: 'GOAL_SCORED',
        tournamentId: 't-1',
        tournamentSlug: 'cup',
        tournamentName: 'Cup Paris',
        matchId: 'm-1',
        homeTeamName: 'BEL',
        awayTeamName: 'BAS',
        homeScore: 2,
        awayScore: 1,
      },
    });
    expect(Array.isArray(discord.body.embeds)).toBe(true);

    const custom = formatChannelRequest({
      type: 'CUSTOM_WEBHOOK',
      locale: 'en',
      webAppUrl: 'https://street-fut.example',
      signingSecret: 'super-secret-key',
      event: {
        eventType: 'MATCH_FINISHED',
        tournamentId: 't-1',
        tournamentSlug: 'cup',
        tournamentName: 'Cup Paris',
        matchId: 'm-1',
        homeTeamName: 'BEL',
        awayTeamName: 'BAS',
        homeScore: 2,
        awayScore: 1,
      },
    });
    const expected = signWebhookBody(
      JSON.stringify(custom.body),
      'super-secret-key',
    );
    expect(custom.headers['x-street-fut-signature']).toBe(expected);
  });
});
