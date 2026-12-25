import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mediaAssets } from '../../database/schema/index.js';
import type {
  PutMediaParams,
  RetrievedMediaAsset,
  StorageAdapter,
  StoredMediaMetadata,
} from './storage.adapter.js';

@Injectable()
export class PgStorageAdapter implements StorageAdapter {
  readonly driver = 'postgres' as const;

  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async put(params: PutMediaParams): Promise<StoredMediaMetadata> {
    const storageKey = `pg/${params.organizationId}/${params.purpose.toLowerCase()}/${params.sha256.slice(0, 16)}`;
    const [inserted] = await this.db
      .insert(mediaAssets)
      .values({
        organizationId: params.organizationId,
        purpose: params.purpose,
        fileName: params.fileName,
        mimeType: params.mimeType,
        sizeBytes: params.buffer.byteLength,
        storageDriver: 'postgres',
        storageKey,
        content: params.buffer,
        sha256: params.sha256,
        uploadedByUserId: params.uploadedByUserId,
      })
      .returning({
        id: mediaAssets.id,
        organizationId: mediaAssets.organizationId,
        purpose: mediaAssets.purpose,
        fileName: mediaAssets.fileName,
        mimeType: mediaAssets.mimeType,
        sizeBytes: mediaAssets.sizeBytes,
        storageDriver: mediaAssets.storageDriver,
        sha256: mediaAssets.sha256,
        createdAt: mediaAssets.createdAt,
      });

    return inserted!;
  }

  async get(id: string): Promise<RetrievedMediaAsset | null> {
    const [row] = await this.db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);

    if (!row || !row.content) {
      return null;
    }

    return {
      id: row.id,
      organizationId: row.organizationId,
      purpose: row.purpose,
      fileName: row.fileName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      storageDriver: row.storageDriver,
      sha256: row.sha256,
      createdAt: row.createdAt,
      buffer: row.content,
    };
  }

  async existsForOrganization(
    id: string,
    organizationId: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, id),
          eq(mediaAssets.organizationId, organizationId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async delete(id: string, organizationId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, id),
          eq(mediaAssets.organizationId, organizationId),
        ),
      )
      .returning({ id: mediaAssets.id });
    return deleted.length > 0;
  }
}
