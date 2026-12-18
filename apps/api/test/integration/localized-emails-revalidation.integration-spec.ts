import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { createServer as createTcpServer, type Server as TcpServer } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JOB_QUEUES } from '@street-fut/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JobsService } from '../../src/modules/jobs/jobs.service.js';
import {
  createIntegrationApp,
  startPostgresTestHarness,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

function startFakeSmtpSink(): Promise<{
  server: TcpServer;
  port: number;
  messages: string[];
}> {
  const messages: string[] = [];
  return new Promise((resolve) => {
    const server = createTcpServer((socket) => {
      let inData = false;
      let currentData = '';
      socket.write('220 street-fut-test-smtp Ready\r\n');

      socket.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        if (inData) {
          currentData += text;
          if (currentData.includes('\r\n.\r\n')) {
            messages.push(currentData.split('\r\n.\r\n')[0] ?? '');
            currentData = '';
            inData = false;
            socket.write('250 OK\r\n');
          }
          return;
        }

        for (const line of text.split('\r\n')) {
          const upper = line.toUpperCase();
          if (!upper) continue;
          if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
            socket.write('250-street-fut-test-smtp\r\n250 OK\r\n');
          } else if (
            upper.startsWith('MAIL FROM') ||
            upper.startsWith('RCPT TO')
          ) {
            socket.write('250 OK\r\n');
          } else if (upper.startsWith('DATA')) {
            inData = true;
            socket.write('354 Start mail input\r\n');
          } else if (upper.startsWith('QUIT')) {
            socket.write('221 Bye\r\n');
            socket.end();
          }
        }
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, port, messages });
    });
  });
}

describe('Localized e-mails & Next.js revalidation workers via pg-boss v12', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;
  let smtpSink: { server: TcpServer; port: number; messages: string[] };
  let revalidateServer: HttpServer;
  const revalidatedBatches: Array<{ secret: string | undefined; tags: string[] }> = [];

  beforeAll(async () => {
    smtpSink = await startFakeSmtpSink();

    revalidateServer = createHttpServer((req, res) => {
      if (req.method === 'POST' && req.url === '/internal/revalidate') {
        let raw = '';
        req.on('data', (chunk: Buffer) => {
          raw += chunk.toString('utf8');
        });
        req.on('end', () => {
          const body = JSON.parse(raw) as { tags: string[] };
          revalidatedBatches.push({
            secret: req.headers['x-revalidate-secret'] as string | undefined,
            tags: body.tags,
          });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ revalidated: true, tags: body.tags }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) =>
      revalidateServer.listen(0, '127.0.0.1', resolve),
    );
    const httpAddr = revalidateServer.address();
    const httpPort = typeof httpAddr === 'object' && httpAddr ? httpAddr.port : 0;

    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
      realtimeEnabled: false,
      webAppUrl: `http://127.0.0.1:${httpPort}`,
      revalidateSecret: 'secret-for-revalidation-integration',
      smtpHost: '127.0.0.1',
      smtpPort: smtpSink.port,
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
    await new Promise<void>((resolve) =>
      revalidateServer?.close(() => resolve()),
    );
    await new Promise<void>((resolve) => smtpSink?.server.close(() => resolve()));
  });

  it('dispatches localized fr/en emails over SMTP and invokes /internal/revalidate with tags', async () => {
    const jobs = app.get(JobsService);

    await jobs.enqueueEmail(
      {
        template: 'magic-link',
        to: 'ref-fr@street-fut.local',
        locale: 'fr',
        url: 'http://localhost:3000/api/auth/magic-link/verify?token=fr-tok',
      },
      `test-fr-${randomUUID()}`,
    );

    await jobs.enqueueEmail(
      {
        template: 'organization-invitation',
        to: 'ref-en@street-fut.local',
        locale: 'en',
        organizationName: 'London Street League',
        inviterName: 'Alex Martin',
        role: 'referee',
        acceptUrl: 'http://localhost:3000/en/auth/accept-invitation?id=inv-1',
      },
      `test-en-${randomUUID()}`,
    );

    const tournamentId = randomUUID();
    const matchId = randomUUID();
    await jobs.send(
      JOB_QUEUES.REVALIDATE_CACHE,
      {
        tournamentSlug: 'winter-cup-2026',
        tournamentId,
        matchId,
      },
      { singletonKey: `revalidate:${tournamentId}` },
    );

    const deadline = Date.now() + 12_000;
    while (
      (smtpSink.messages.length < 2 || revalidatedBatches.length < 1) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    expect(smtpSink.messages.length).toBeGreaterThanOrEqual(2);
    const combinedMail = smtpSink.messages.join('\n');
    expect(combinedMail).toContain('Votre lien de connexion Street-Fut');
    expect(combinedMail).toContain(
      'Invitation to join London Street League on Street-Fut',
    );

    expect(revalidatedBatches).toHaveLength(1);
    expect(revalidatedBatches[0]?.secret).toBe(
      'secret-for-revalidation-integration',
    );
    expect(revalidatedBatches[0]?.tags).toEqual([
      'tournaments',
      'tournament:winter-cup-2026',
      `tournament-id:${tournamentId}`,
      `match:${matchId}`,
    ]);
  });
});
