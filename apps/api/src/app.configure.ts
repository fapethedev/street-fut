import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';

/**
 * Applies shared HTTP configuration used identically by `main.ts` and Supertest suites.
 */
export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      // Scalar API docs load inline scripts/styles; API responses remain JSON/PDF/SSE
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
