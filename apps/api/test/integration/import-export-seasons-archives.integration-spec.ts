import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { strFromU8, unzipSync } from 'fflate';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildXlsxBuffer } from '../../src/modules/import-export/parsers/spreadsheet.util.js';
import { JobsService } from '../../src/modules/jobs/jobs.service.js';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

interface ResendCapture {
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}

describe('Bulk CSV/XLSX Import, Seasons, Roster Cloning, ZIP Archives, Resend & Cron Drain', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;
  let resendServer: Server;
  let resendPort = 0;
  const resendCalls: ResendCapture[] = [];
  const cronSecret = 'test-cron-secret-with-enough-length';

  beforeAll(async () => {
    resendServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        resendCalls.push({
          headers: req.headers,
          body: JSON.parse(raw) as Record<string, unknown>,
        });
        res.statusCode = 200;
        res.setHeader('content-type', 'application/json');
        res.end('{"id":"re_msg_1"}');
      });
    });
    await new Promise<void>((resolve) => {
      resendServer.listen(0, '127.0.0.1', () => {
        const addr = resendServer.address();
        if (addr && typeof addr === 'object') resendPort = addr.port;
        resolve();
      });
    });

    process.env.EMAIL_DRIVER = 'resend';
    process.env.RESEND_API_KEY = 're_integration_key';
    process.env.RESEND_API_URL = `http://127.0.0.1:${resendPort}/emails`;
    process.env.EMAIL_FROM = 'Street-Fut <noreply@street-fut.example>';
    process.env.CRON_SECRET = cronSecret;

    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
    });
  });

  afterAll(async () => {
    delete process.env.EMAIL_DRIVER;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_URL;
    delete process.env.EMAIL_FROM;
    delete process.env.CRON_SECRET;

    await app?.close();
    await harness?.stop();
    await new Promise<void>((resolve) => resendServer?.close(() => resolve()));
  });

  it('validates & commits CSV/XLSX imports, clones rosters resetting SUSPENDED, builds ZIP archives, dispatches Resend emails and protects /internal/jobs/drain', async () => {
    const suffix = randomUUID().slice(0, 8);
    const organizer = await signUpTestUser(app, {
      name: 'Orga P9',
      email: `p9-org-${suffix}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: `Fede P9 ${suffix}`,
      slug: `fede-p9-${suffix}`,
    });

    // 1. Season creation + 2 tournaments attached
    const season = (
      await request(app.getHttpServer())
        .post('/api/seasons')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: `Saison 2026 ${suffix}`, slug: `saison-2026-${suffix}` })
        .expect(201)
    ).body as { id: string };

    const srcTour = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: `Tournoi Source ${suffix}`,
          slug: `src-${suffix}`,
          seasonId: season.id,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body as { id: string; slug: string; seasonId: string };
    expect(srcTour.seasonId).toBe(season.id);

    const dstTour = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: `Tournoi Cible ${suffix}`,
          slug: `dst-${suffix}`,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body as { id: string; slug: string };

    // 2. French semicolon CSV import with BOM, 1 formula team name test, 1 duplicate, 1 Zod error
    const csvRaw = [
      'equipe;sigle;elo;joueur;maillot;licence',
      '=SUM(1,2);FRM;1250;Yanis Moreau;9;LIC-1',
      'FC Nord;NRD;1120;Nadia Benali;10;LIC-2',
      'FC Nord;NRD;1120;Nadia Benali;10;LIC-2',
      'FC Nord;NRD;1120;Bad Jersey;-3;LIC-3',
    ].join('\r\n');
    const csvBase64 = Buffer.from(`\uFEFF${csvRaw}`, 'utf8').toString('base64');

    const preview = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${srcTour.id}/import/preview`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          target: 'TEAMS_AND_PLAYERS',
          format: 'CSV',
          fileName: 'ligue-fr.csv',
          dataBase64: csvBase64,
          mode: 'UPSERT',
          skipInvalidRows: false,
        })
        .expect(200)
    ).body as {
      summary: {
        totalRows: number;
        validRows: number;
        duplicateRows: number;
        errorRows: number;
      };
    };
    expect(preview.summary.totalRows).toBe(4);
    expect(preview.summary.validRows).toBe(2);
    expect(preview.summary.duplicateRows).toBe(1);
    expect(preview.summary.errorRows).toBe(1);

    // Strict commit must reject (400)
    await request(app.getHttpServer())
      .post(`/api/tournaments/${srcTour.id}/import/commit`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        target: 'TEAMS_AND_PLAYERS',
        format: 'CSV',
        fileName: 'ligue-fr.csv',
        dataBase64: csvBase64,
        mode: 'UPSERT',
        skipInvalidRows: false,
      })
      .expect(400);

    // Commit skipping invalid rows succeeds atomically
    const commitRes = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${srcTour.id}/import/commit`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          target: 'TEAMS_AND_PLAYERS',
          format: 'CSV',
          fileName: 'ligue-fr.csv',
          dataBase64: csvBase64,
          mode: 'UPSERT',
          skipInvalidRows: true,
        })
        .expect(200)
    ).body as {
      teamsCreated: number;
      playersCreated: number;
      rowsSkipped: number;
    };
    expect(commitRes.teamsCreated).toBe(2);
    expect(commitRes.playersCreated).toBe(2);
    expect(commitRes.rowsSkipped).toBe(2);

    // 3. Real XLSX import
    const xlsxBuf = await buildXlsxBuffer([
      {
        name: 'Import',
        headers: ['teamName', 'shortName', 'displayName', 'jerseyNumber'],
        rows: [['AS Sud', 'SUD', 'Lina Haddad', 7]],
      },
    ]);
    await request(app.getHttpServer())
      .post(`/api/tournaments/${srcTour.id}/import/commit`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        target: 'TEAMS_AND_PLAYERS',
        format: 'XLSX',
        fileName: 'as-sud.xlsx',
        dataBase64: xlsxBuf.toString('base64'),
        mode: 'UPSERT',
        skipInvalidRows: false,
      })
      .expect(200);

    // 4. Roster export CSV neutralizes formula injection & XLSX has PK magic header
    const csvExport = await request(app.getHttpServer())
      .get(`/api/tournaments/${srcTour.id}/export/roster?format=CSV`)
      .set('Cookie', org.cookie)
      .expect(200);
    expect(csvExport.text).toContain("'=SUM(1,2)");

    const xlsxExport = await request(app.getHttpServer())
      .get(`/api/tournaments/${srcTour.id}/export/roster?format=XLSX`)
      .set('Cookie', org.cookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const xlsxBytes = xlsxExport.body as Buffer;
    expect(Array.from(xlsxBytes.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);

    // 5. Mark a player SUSPENDED in source, then clone to dst (preserveElo: true) -> must become AVAILABLE
    await harness.pool.query(
      `UPDATE players SET availability_status = 'SUSPENDED' WHERE display_name = 'Nadia Benali'`,
    );

    const cloneRes = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${dstTour.id}/clone-rosters`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ sourceTournamentId: srcTour.id, preserveElo: true })
        .expect(200)
    ).body as { teamsCloned: number; playersCloned: number };
    expect(cloneRes.teamsCloned).toBe(3);
    expect(cloneRes.playersCloned).toBe(3);

    const clonedPlayer = await harness.pool.query<{
      availability_status: string;
    }>(
      `SELECT p.availability_status
       FROM players p
       INNER JOIN teams t ON p.team_id = t.id
       WHERE t.tournament_id = $1 AND p.display_name = 'Nadia Benali'`,
      [dstTour.id],
    );
    expect(clonedPlayer.rows[0]?.availability_status).toBe('AVAILABLE');

    const clonedTeam = await harness.pool.query<{ elo_rating: number }>(
      `SELECT elo_rating FROM teams WHERE tournament_id = $1 AND name = 'FC Nord'`,
      [dstTour.id],
    );
    expect(clonedTeam.rows[0]?.elo_rating).toBe(1120);

    // 6. Request full SEASON archive ZIP & wait for pg-boss worker
    const archReq = (
      await request(app.getHttpServer())
        .post('/api/archives')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ scope: 'SEASON', seasonId: season.id, locale: 'fr' })
        .expect(201)
    ).body as { id: string };

    let ready = false;
    for (let i = 0; i < 30; i += 1) {
      const listRes = (
        await request(app.getHttpServer())
          .get('/api/archives')
          .set('Cookie', org.cookie)
          .expect(200)
      ).body as Array<{ id: string; status: string }>;
      const found = listRes.find((a) => a.id === archReq.id);
      if (found?.status === 'READY') {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(ready).toBe(true);

    const zipRes = await request(app.getHttpServer())
      .get(`/api/archives/${archReq.id}/download`)
      .set('Cookie', org.cookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const unzipped = unzipSync(new Uint8Array(zipRes.body as Buffer));
    const entryNames = Object.keys(unzipped);
    expect(entryNames).toContain('manifest.json');
    expect(entryNames).toContain('snapshot.json');
    expect(entryNames).toContain(`csv/${srcTour.slug}-teams.csv`);
    expect(entryNames).toContain(`xlsx/${srcTour.slug}-summary.xlsx`);
    const manifest = JSON.parse(strFromU8(unzipped['manifest.json']!)) as {
      version: string;
    };
    expect(manifest.version).toBe('1.5.0');

    // 7. Resend email dispatch via pg-boss mock HTTP server
    const jobsService = app.get(JobsService);
    await jobsService.enqueueEmail(
      {
        template: 'magic-link',
        to: 'referee@street-fut.local',
        locale: 'fr',
        url: 'https://street-fut.example/api/auth/magic-link/verify?token=t1',
      },
      `resend-test-${suffix}`,
    );

    for (let i = 0; i < 25 && resendCalls.length === 0; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(resendCalls.length).toBe(1);
    expect(resendCalls[0]!.headers.authorization).toBe(
      'Bearer re_integration_key',
    );
    expect(resendCalls[0]!.headers['idempotency-key']).toBeTruthy();
    expect(resendCalls[0]!.body.from).toBe(
      'Street-Fut <noreply@street-fut.example>',
    );

    // 8. Serverless Vercel Cron drain endpoint security check
    await request(app.getHttpServer())
      .post('/api/internal/jobs/drain')
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/internal/jobs/drain')
      .set('Authorization', `Bearer ${cronSecret}`)
      .expect(200);
  });
});
