import { randomUUID } from 'node:crypto';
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

async function waitForDocumentReady(
  app: NestExpressApplication,
  cookie: string,
  docId: string,
  timeoutMs = 15_000,
): Promise<{ status: string; sizeBytes: number; locale: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await request(app.getHttpServer())
      .get(`/api/documents/${docId}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .expect(200);
    const body = res.body as {
      status: string;
      sizeBytes: number;
      locale: string;
      errorMessage: string | null;
    };
    if (body.status === 'READY') {
      return body;
    }
    if (body.status === 'FAILED') {
      throw new Error(`Document ${docId} failed: ${body.errorMessage}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for document ${docId} to reach READY`);
}

describe('Official multilingual PDF generation via pg-boss v12 & PostgreSQL bytea storage', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;

  beforeAll(async () => {
    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
      realtimeEnabled: true,
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
  });

  it('enforces PostgreSQL CHECK constraints on public.documents and generates real fr/en PDFs via pg-boss', async () => {
    const organizer = await signUpTestUser(app, {
      name: 'PDF Organizer',
      email: `pdf-org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'PDF League',
      slug: `pdf-league-${randomUUID().slice(0, 8)}`,
    });

    // Verify native CHECK constraint: MATCH_SHEET without match_id must fail with 23514
    await expect(
      harness.pool.query(
        `INSERT INTO public.documents (organization_id, type, locale, status, file_name)
         VALUES ($1, 'MATCH_SHEET', 'fr', 'PENDING', 'invalid.pdf')`,
        [org.organizationId],
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // Verify native CHECK constraint: READY without content/size_bytes must fail with 23514
    await expect(
      harness.pool.query(
        `INSERT INTO public.documents (organization_id, tournament_id, type, locale, status, file_name)
         VALUES ($1, $2, 'TOURNAMENT_BRACKET', 'fr', 'READY', 'empty.pdf')`,
        [org.organizationId, randomUUID()],
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // Create a KNOCKOUT tournament, 2 teams, 1 player, schedule and finish a match
    const tourRes = await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        name: 'Official PDF Cup',
        slug: `official-pdf-cup-${randomUUID().slice(0, 8)}`,
        format: 'KNOCKOUT',
      })
      .expect(201);
    const tournamentId = (tourRes.body as { id: string }).id;

    const team1Res = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'Olympique Belleville', seed: 1 })
      .expect(201);
    const team1Id = (team1Res.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'AS Nation', seed: 2 })
      .expect(201);

    const playerRes = await request(app.getHttpServer())
      .post(`/api/teams/${team1Id}/players`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        displayName: 'Youssef Benali',
        jerseyNumber: 10,
        licenseCode: 'SF-2026-0010',
      })
      .expect(201);
    const playerId = (playerRes.body as { id: string }).id;

    const schedRes = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/generate-schedule`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ replaceScheduled: false })
      .expect(200);
    const matchId = (
      schedRes.body as { matches: Array<{ id: string }> }
    ).matches[0]!.id;

    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'GOAL',
        teamId: team1Id,
        playerId,
        minute: 15,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    // Request match sheet PDFs in fr and en (via Accept-Language), plus bracket and player license
    const frSheetReq = await request(app.getHttpServer())
      .post(`/api/documents/matches/${matchId}/sheet`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .set('Accept-Language', 'fr-FR,fr;q=0.9')
      .send({})
      .expect(202);
    const frSheetId = (frSheetReq.body as { id: string }).id;

    const enSheetReq = await request(app.getHttpServer())
      .post(`/api/documents/matches/${matchId}/sheet`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .set('Accept-Language', 'en-US,en;q=0.9')
      .send({})
      .expect(202);
    const enSheetId = (enSheetReq.body as { id: string }).id;

    const bracketReq = await request(app.getHttpServer())
      .post(`/api/documents/tournaments/${tournamentId}/bracket`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ locale: 'en' })
      .expect(202);
    const bracketId = (bracketReq.body as { id: string }).id;

    const licenseReq = await request(app.getHttpServer())
      .post(`/api/documents/players/${playerId}/license`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ locale: 'fr' })
      .expect(202);
    const licenseId = (licenseReq.body as { id: string }).id;

    // Wait for pg-boss DocumentPdfWorker to complete all 4 PDFs
    const [frReady, enReady, bracketReady, licenseReady] = await Promise.all([
      waitForDocumentReady(app, org.cookie, frSheetId),
      waitForDocumentReady(app, org.cookie, enSheetId),
      waitForDocumentReady(app, org.cookie, bracketId),
      waitForDocumentReady(app, org.cookie, licenseId),
    ]);

    expect(frReady.locale).toBe('fr');
    expect(enReady.locale).toBe('en');
    expect(bracketReady.sizeBytes).toBeGreaterThan(1000);
    expect(licenseReady.sizeBytes).toBeGreaterThan(1000);

    // Download each PDF and assert real %PDF- binary header and application/pdf MIME type
    for (const id of [frSheetId, enSheetId, bracketId, licenseId]) {
      const dl = await request(app.getHttpServer())
        .get(`/api/documents/${id}/download`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);

      expect(dl.headers['content-type']).toContain('application/pdf');
      expect(dl.headers['content-disposition']).toContain('attachment;');
      const pdfBuf = dl.body as Buffer;
      expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdfBuf.includes('%%EOF')).toBe(true);
    }

    // Confirm pgboss schema exists independently of public
    const schemaCheck = await harness.pool.query<{ schema_name: string }>(
      `SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'pgboss'`,
    );
    expect(schemaCheck.rows).toHaveLength(1);
  });
});
