import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import type { AppEnv } from '../../config/env.schema.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { JobsService } from '../jobs/jobs.service.js';
import { ApiKeysController } from './api-keys.controller.js';
import { ApiKeysService } from './api-keys.service.js';
import { AuthContextService } from './auth-context.service.js';
import { createBetterAuth } from './auth.config.js';
import { AuthContextController } from './auth.controller.js';

@Global()
@Module({
  imports: [
    BetterAuthModule.forRootAsync({
      isGlobal: true,
      inject: [DRIZZLE_DB, ConfigService, JobsService],
      useFactory: (
        db: Database,
        config: ConfigService<AppEnv, true>,
        jobsService: JobsService,
      ) => ({
        auth: createBetterAuth({
          db,
          env: {
            NODE_ENV: config.get('NODE_ENV', { infer: true }),
            BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', {
              infer: true,
            }),
            BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
            WEB_APP_URL: config.get('WEB_APP_URL', { infer: true }),
            PORT: config.get('PORT', { infer: true }),
            TRUSTED_ORIGINS: config.get('TRUSTED_ORIGINS', { infer: true }),
          },
          jobsService,
        }),
        bodyParser: {
          json: { limit: '2mb' },
          urlencoded: { limit: '2mb', extended: true },
        },
      }),
    }),
  ],
  controllers: [AuthContextController, ApiKeysController],
  providers: [AuthContextService, ApiKeysService],
  exports: [BetterAuthModule, AuthContextService, ApiKeysService],
})
export class AuthModule {}
