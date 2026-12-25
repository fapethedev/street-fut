import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { PgStorageAdapter } from './pg-storage.adapter.js';
import { S3StorageAdapter } from './s3-storage.adapter.js';
import { STORAGE_ADAPTER, type StorageAdapter } from './storage.adapter.js';

@Global()
@Module({
  controllers: [MediaController],
  providers: [
    PgStorageAdapter,
    S3StorageAdapter,
    {
      provide: STORAGE_ADAPTER,
      inject: [ConfigService, PgStorageAdapter, S3StorageAdapter],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        pgAdapter: PgStorageAdapter,
        s3Adapter: S3StorageAdapter,
      ): StorageAdapter => {
        const driver = config.get('STORAGE_DRIVER', { infer: true });
        return driver === 's3' ? s3Adapter : pgAdapter;
      },
    },
    MediaService,
  ],
  exports: [STORAGE_ADAPTER, MediaService],
})
export class StorageModule {}
