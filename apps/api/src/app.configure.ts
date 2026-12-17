import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * Applies shared HTTP configuration used identically by `main.ts` and Supertest suites.
 */
export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
