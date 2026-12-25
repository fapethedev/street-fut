import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { AppEnv } from '../../config/env.schema.js';
import { PgThrottlerStorage } from './pg-throttler.storage.js';
import { UserOrIpThrottlerGuard } from './user-or-ip-throttler.guard.js';

@Module({
  providers: [PgThrottlerStorage],
  exports: [PgThrottlerStorage],
})
export class SecurityStorageModule {}

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [SecurityStorageModule],
      inject: [ConfigService, PgThrottlerStorage],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        storage: PgThrottlerStorage,
      ) => ({
        storage,
        throttlers: [
          {
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
        ],
        skipIf: () => !config.get('THROTTLE_ENABLED', { infer: true }),
      }),
    }),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: UserOrIpThrottlerGuard,
    },
  ],
})
export class SecurityModule {}
