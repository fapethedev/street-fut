import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { configureApp } from './app.configure.js';
import { AppModule } from './app.module.js';
import type { AppEnv } from './config/env.schema.js';
import { parseTrustedOrigins } from './database/pg-connection.util.js';

let cachedHandler:
  | ((req: Request, res: Response) => void | Promise<void>)
  | null = null;
let bootstrapPromise: Promise<
  (req: Request, res: Response) => void | Promise<void>
> | null = null;

async function createServerlessHandler() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  configureApp(app);

  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const webAppUrl = config.get('WEB_APP_URL', { infer: true });
  const trustedOrigins = parseTrustedOrigins(
    config.get('TRUSTED_ORIGINS', { infer: true }),
  );
  app.enableCors({
    origin: Array.from(new Set([webAppUrl, ...trustedOrigins])),
    credentials: true,
  });

  await app.init();
  const expressInstance = app.getHttpAdapter().getInstance() as (
    req: Request,
    res: Response,
  ) => void | Promise<void>;
  return expressInstance;
}

/**
 * Vercel Fluid Compute serverless entrypoint for NestJS 12.
 * Reuses the initialized Nest DI container across concurrent invocations.
 */
export default async function handler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!cachedHandler) {
    bootstrapPromise ??= createServerlessHandler().then((instance) => {
      cachedHandler = instance;
      return instance;
    });
    cachedHandler = await bootstrapPromise;
  }
  await cachedHandler(req, res);
}
