import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

interface ReceivedWebhook {
  headers: IncomingMessage['headers'];
  rawBody: string;
}

describe('Sponsors, Ed25519 QR Ticketing & Multi-channel Notifications (pg-boss)', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;
  let mockServer: Server;
  let mockPort = 0;
  const receivedWebhooks: ReceivedWebhook[] = [];

  beforeAll(async () => {
    mockServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        receivedWebhooks.push({
          headers: req.headers,
          rawBody: Buffer.concat(chunks).toString('utf8'),
        });
        res.statusCode = 200;
        res.setHeader('content-type', 'application/json');
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((resolve) => {
      mockServer.listen(0, '127.0.0.1', () => {
        const addr = mockServer.address();
        if (addr && typeof addr === 'object') mockPort = addr.port;
        resolve();
      });
    });

    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
    await new Promise<void>((resolve) => mockServer?.close(() => resolve()));
  });

  it('manages sponsors + PDF footer, enforces ticket capacity & Ed25519 anti-duplicate check-in, and delivers HMAC webhook via pg-boss', async () => {
    const organizer = await signUpTestUser(app, {
      name: 'Event Organizer',
      email: `p7-org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'Urban Arena Org',
      slug: `urban-arena-${randomUUID().slice(0, 8)}`,
    });

    const tour = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Arena Cup 2026',
          slug: `arena-cup-${randomUUID().slice(0, 8)}`,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body as { id: string; slug: string };

    // 1. Upload sponsor logo & create sponsor
    const media = (
      await request(app.getHttpServer())
        .post('/api/media/upload')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          fileName: 'partner.png',
          mimeType: 'image/png',
          purpose: 'SPONSOR_LOGO',
          dataBase64: VALID_PNG_BASE64,
        })
        .expect(201)
    ).body as { id: string };

    const sponsor = (
      await request(app.getHttpServer())
        .post('/api/sponsors')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          tournamentId: tour.id,
          name: 'SportEquip Pro',
          tier: 'TITLE',
          websiteUrl: 'https://sportequip.example',
          logoMediaId: media.id,
          displayOrder: 0,
        })
        .expect(201)
    ).body as { id: string };

    // Inactive sponsor should stay hidden from anonymous callers
    await request(app.getHttpServer())
      .post('/api/sponsors')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        tournamentId: tour.id,
        name: 'Hidden Draft Partner',
        tier: 'PARTNER',
        isActive: false,
      })
      .expect(201);

    const anonSponsors = (
      await request(app.getHttpServer())
        .get(`/api/tournaments/${tour.id}/sponsors?includeInactive=true`)
        .expect(200)
    ).body as Array<{ name: string }>;
    expect(anonSponsors).toHaveLength(1);
    expect(anonSponsors[0]!.name).toBe('SportEquip Pro');

    // 2. Ticket tier capacity=1, public claim, sold-out 409, pass.pdf, manifest & sync idempotence
    const tier = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/ticket-tiers`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Tribune Nord',
          priceCents: 0,
          currency: 'EUR',
          capacity: 1,
          isPublic: true,
          isActive: true,
        })
        .expect(201)
    ).body as { id: string };

    const ticket = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/tickets/claim`)
        .send({
          tierId: tier.id,
          holderName: 'Camille Fan',
          holderEmail: 'camille@example.com',
        })
        .expect(201)
    ).body as { id: string; qrToken: string; qrTokenHash: string; passPdfUrl: string };

    expect(ticket.qrToken.startsWith('SF1.')).toBe(true);

    // Second claim hits atomic capacity limit -> 409 Conflict
    await request(app.getHttpServer())
      .post(`/api/tournaments/${tour.id}/tickets/claim`)
      .send({
        tierId: tier.id,
        holderName: 'Overflow Fan',
        holderEmail: 'overflow@example.com',
      })
      .expect(409);

    // Ticket PDF pass embeds QR PNG + sponsor footer
    const pdfRes = await request(app.getHttpServer())
      .get(ticket.passPdfUrl)
      .set('Accept-Language', 'fr')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((pdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe(
      '%PDF-',
    );

    // Manifest returns Ed25519 public key + SHA-256 hash
    const manifest = (
      await request(app.getHttpServer())
        .get(`/api/tournaments/${tour.id}/checkin-manifest`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .expect(200)
    ).body as {
      publicKeyPem: string;
      tickets: Array<{ tokenHash: string; status: string }>;
    };
    expect(manifest.publicKeyPem).toContain('BEGIN PUBLIC KEY');
    expect(manifest.tickets[0]?.tokenHash).toBe(ticket.qrTokenHash);

    // Batch sync: ACCEPTED -> duplicate clientScanId deduplicated -> second scan ALREADY_CHECKED_IN -> tampered INVALID_SIGNATURE
    const scan1Id = randomUUID();
    const scan2Id = randomUUID();
    const scan3Id = randomUUID();
    const nowIso = new Date().toISOString();

    const syncRes = (
      await request(app.getHttpServer())
        .post('/api/tickets/checkins/sync')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          tournamentId: tour.id,
          scans: [
            { clientScanId: scan1Id, token: ticket.qrToken, scannedAt: nowIso },
            { clientScanId: scan1Id, token: ticket.qrToken, scannedAt: nowIso },
            { clientScanId: scan2Id, token: ticket.qrToken, scannedAt: nowIso },
            {
              clientScanId: scan3Id,
              token: `${ticket.qrToken.slice(0, -2)}ZZ`,
              scannedAt: nowIso,
            },
          ],
        })
        .expect(201)
    ).body as {
      results: Array<{ result: string; deduplicated: boolean }>;
    };

    expect(syncRes.results[0]).toMatchObject({
      result: 'ACCEPTED',
      deduplicated: false,
    });
    expect(syncRes.results[1]).toMatchObject({
      result: 'ACCEPTED',
      deduplicated: true,
    });
    expect(syncRes.results[2]).toMatchObject({
      result: 'ALREADY_CHECKED_IN',
      deduplicated: false,
    });
    expect(syncRes.results[3]).toMatchObject({
      result: 'INVALID_SIGNATURE',
      deduplicated: false,
    });

    // 3. Configure custom HMAC webhook & trigger test notification via pg-boss
    const signingSecret = 'integration-webhook-secret';
    const channel = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/notification-channels`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Local Test Hook',
          type: 'CUSTOM_WEBHOOK',
          webhookUrl: `http://127.0.0.1:${mockPort}/hook`,
          signingSecret,
          locale: 'fr',
          events: ['MATCH_STARTED', 'GOAL_SCORED', 'MATCH_FINISHED'],
        })
        .expect(201)
    ).body as { id: string };

    await request(app.getHttpServer())
      .post(`/api/notification-channels/${channel.id}/test`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(201);

    const deadline = Date.now() + 10_000;
    while (receivedWebhooks.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    expect(receivedWebhooks.length).toBeGreaterThanOrEqual(1);
    const hook = receivedWebhooks[0]!;
    const expectedSig = `sha256=${createHmac('sha256', signingSecret).update(hook.rawBody).digest('hex')}`;
    expect(hook.headers['x-street-fut-signature']).toBe(expectedSig);

    const deliveries = (
      await request(app.getHttpServer())
        .get(`/api/tournaments/${tour.id}/notification-deliveries`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .expect(200)
    ).body as Array<{ status: string; httpStatus: number }>;
    expect(deliveries.some((d) => d.status === 'SENT' && d.httpStatus === 200)).toBe(
      true,
    );

    // Clean up sponsor delete works
    await request(app.getHttpServer())
      .delete(`/api/sponsors/${sponsor.id}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);
  });
});
