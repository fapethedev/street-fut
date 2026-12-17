import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Street-Fut API')
    .setDescription(
      'Multilingual Sports & E-Sports Tournament and League Management API (100% PostgreSQL).',
    )
    .setVersion('0.1.0')
    .addCookieAuth('better-auth.session_token', {
      type: 'apiKey',
      in: 'cookie',
      name: 'better-auth.session_token',
    })
    .addTag('health', 'Liveness and readiness probes')
    .addTag('auth-context', 'Authenticated session and RBAC checks')
    .addTag('tournaments', 'Tournaments, teams and schedules')
    .addTag('matches', 'Match officiating, events and audit logs')
    .addTag('standings', 'PostgreSQL Window Function rankings and ELO')
    .addTag('documents', 'Multilingual PDF match sheets and brackets')
    .build();

  return SwaggerModule.createDocument(app, config);
}
