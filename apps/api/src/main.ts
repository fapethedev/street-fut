import { ConsoleLogger, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { Request, Response } from 'express';
import { configureApp } from './app.configure.js';
import { AppModule } from './app.module.js';
import type { AppEnv } from './config/env.schema.js';
import { parseTrustedOrigins } from './database/pg-connection.util.js';
import { ObserveInstrument } from './observe.js';
import { buildOpenApiDocument } from './openapi/build-openapi.js';

async function bootstrap(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Required by @thallesp/nestjs-better-auth so Better Auth handles raw request bodies
    bodyParser: false,
    instrument: ObserveInstrument,
    logger: isProd
      ? new ConsoleLogger({
          json: true,
          logLevels: ['log', 'warn', 'error', 'fatal'],
          redact: ['password', 'authorization', 'cookie'],
        })
      : undefined,
  });

  configureApp(app);

  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });
  const webAppUrl = config.get('WEB_APP_URL', { infer: true });
  const explicitDocsFlag = config.get('ENABLE_API_DOCS', { infer: true });
  const enableApiDocs = explicitDocsFlag ?? !isProd;

  const trustedOrigins = parseTrustedOrigins(
    config.get('TRUSTED_ORIGINS', { infer: true }),
  );
  app.enableCors({
    origin: Array.from(new Set([webAppUrl, ...trustedOrigins])),
    credentials: true,
  });

  if (enableApiDocs) {
    const openApiDocument = buildOpenApiDocument(app);

    app.use('/openapi.json', (_req: Request, res: Response) => {
      res.json(openApiDocument);
    });

    app.use(
      '/docs',
      apiReference({
        content: openApiDocument,
        theme: 'default',
      }),
    );
  }

  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log(`Street-Fut API listening on http://localhost:${port}`);
  if (enableApiDocs) {
    logger.log(`Scalar API Reference available at http://localhost:${port}/docs`);
  }
}

await bootstrap();
