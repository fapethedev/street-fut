import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { PgStorageAdapter } from './pg-storage.adapter.js';
import { S3StorageAdapter } from './s3-storage.adapter.js';
import { STORAGE_ADAPTER, type StorageAdapter } from './storage.adapter.js';
import { VercelBlobStorageAdapter } from './vercel-blob-storage.adapter.js';

@Global()
@Module({
  controllers: [MediaController],
  providers: [
    PgStorageAdapter,
    S3StorageAdapter,
    VercelBlobStorageAdapter,
    {
      provide: STORAGE_ADAPTER,
      inject: [
        ConfigService,
        PgStorageAdapter,
        S3StorageAdapter,
        VercelBlobStorageAdapter,
      ],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        pgAdapter: PgStorageAdapter,
        s3Adapter: S3StorageAdapter,
        vercelBlobAdapter: VercelBlobStorageAdapter,
      ): StorageAdapter => {
        const driver = config.get('STORAGE_DRIVER', { infer: true });
        if (driver === 's3') return s3Adapter;
        if (driver === 'vercel-blob') return vercelBlobAdapter;
        return pgAdapter;
      },
    },
    MediaService,
  ],
  exports: [STORAGE_ADAPTER, MediaService],
})
export class StorageModule {}
