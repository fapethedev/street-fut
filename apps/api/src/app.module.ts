import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter.js';
import { envSchema } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BrandingModule } from './modules/branding/branding.module.js';
import { CommentaryModule } from './modules/commentary/commentary.module.js';
import { DisciplineModule } from './modules/discipline/discipline.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { FanEngagementModule } from './modules/fan-engagement/fan-engagement.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ImportExportModule } from './modules/import-export/import-export.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { MatchesModule } from './modules/matches/matches.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { RsvpModule } from './modules/rsvp/rsvp.module.js';
import { SecurityModule } from './modules/security/security.module.js';
import { SignaturesModule } from './modules/signatures/signatures.module.js';
import { SponsorsModule } from './modules/sponsors/sponsors.module.js';
import { StandingsModule } from './modules/standings/standings.module.js';
import { StorageModule } from './modules/storage/storage.module.js';
import { TicketingModule } from './modules/ticketing/ticketing.module.js';
import { TournamentsModule } from './modules/tournaments/tournaments.module.js';
import { ObserveModule } from './observe.js';

@Module({
  imports: [
    ObserveModule.forRoot({
      enabled:
        process.env.NODE_ENV === 'production' &&
        Boolean(process.env.OBSERVE_APP_KEY),
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      serviceId: 'street-fut-api',
      http: {
        ignore: ['/api/health', '/api/ready'],
      },
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      validate: (raw) => envSchema.parse(raw),
    }),
    DatabaseModule,
    StorageModule,
    JobsModule,
    AuthModule,
    // Imported strictly AFTER AuthModule so per-user rate limiting can read req.session/req.user
    SecurityModule,
    HealthModule,
    AdminModule,
    BrandingModule,
    TournamentsModule,
    MatchesModule,
    RsvpModule,
    DisciplineModule,
    SignaturesModule,
    SponsorsModule,
    TicketingModule,
    NotificationsModule,
    FanEngagementModule,
    AiModule,
    ImportExportModule,
    CommentaryModule,
    StandingsModule,
    RealtimeModule,
    DocumentsModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
  ],
})
export class AppModule {}
