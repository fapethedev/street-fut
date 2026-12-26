import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../config/env.schema.js';
import {
  computeEmailIdempotencyKey,
  emailJobPayloadSchema,
  EmailWorker,
  renderLocalizedEmail,
  resolveEmailDriver,
} from './email.worker.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeConfig(overrides: Partial<AppEnv>): ConfigService<AppEnv, true> {
  const defaults: Partial<AppEnv> = {
    EMAIL_DRIVER: 'auto',
    EMAIL_FROM: 'Street-Fut <noreply@street-fut.example>',
    EMAIL_REPLY_TO: undefined,
    RESEND_API_KEY: undefined,
    RESEND_API_URL: 'https://api.resend.com/emails',
    SMTP_HOST: 'localhost',
    SMTP_PORT: 1025,
    SMTP_FROM: 'no-reply@street-fut.local',
    SMTP_USER: undefined,
    SMTP_PASS: undefined,
    SMTP_SECURE: undefined,
    ...overrides,
  };
  return {
    get: (key: keyof AppEnv) => defaults[key],
  } as unknown as ConfigService<AppEnv, true>;
}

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

  it('auto-selects Resend when RESEND_API_KEY is set and SMTP/Mailpit otherwise', () => {
    expect(resolveEmailDriver('auto', undefined)).toBe('smtp');
    expect(resolveEmailDriver('auto', '   ')).toBe('smtp');
    expect(resolveEmailDriver('auto', 're_live_12345')).toBe('resend');
    expect(resolveEmailDriver('smtp', 're_live_12345')).toBe('smtp');
    expect(resolveEmailDriver('resend', undefined)).toBe('resend');
  });

  it('dispatches localized emails via Resend REST API with Idempotency-Key', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe('POST');
      const headers = init?.headers as Record<string, string>;
      expect(headers.authorization).toBe('Bearer re_test_key');
      expect(headers['idempotency-key']).toHaveLength(48);
      const rawBody = typeof init?.body === 'string' ? init.body : '';
      const body = JSON.parse(rawBody) as Record<string, unknown>;
      expect(body.from).toBe('Street-Fut <noreply@street-fut.example>');
      expect(body.reply_to).toBe('support@street-fut.example');
      expect(body.to).toEqual(['ref@street-fut.local']);
      return new Response(JSON.stringify({ id: 'em_123' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const worker = new EmailWorker(
      makeConfig({
        EMAIL_DRIVER: 'auto',
        RESEND_API_KEY: 're_test_key',
        EMAIL_REPLY_TO: 'support@street-fut.example',
      }),
    );
    expect(worker.getActiveDriver()).toBe('resend');

    const payload = {
      template: 'magic-link' as const,
      to: 'ref@street-fut.local',
      locale: 'fr' as const,
      url: 'https://street-fut.example/api/auth/magic-link/verify?token=abc',
    };
    await worker.process(payload);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(computeEmailIdempotencyKey(payload)).toBe(
      computeEmailIdempotencyKey(payload),
    );
  });

  it('throws on Resend 5xx so pg-boss retries the job', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('rate limit', { status: 500 })),
    );

    const worker = new EmailWorker(
      makeConfig({
        EMAIL_DRIVER: 'resend',
        RESEND_API_KEY: 're_test_key',
      }),
    );

    await expect(
      worker.process({
        template: 'magic-link',
        to: 'ref@street-fut.local',
        locale: 'en',
        url: 'https://street-fut.example/api/auth/magic-link/verify?token=xyz',
      }),
    ).rejects.toThrow(/Resend API failed \(500\)/);
  });
});
