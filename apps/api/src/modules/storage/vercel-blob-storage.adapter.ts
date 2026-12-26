import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { del, put } from '@vercel/blob';
import { and, eq } from 'drizzle-orm';
import type { AppEnv } from '../../config/env.schema.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mediaAssets } from '../../database/schema/index.js';
import type {
  PutMediaParams,
  RetrievedMediaAsset,
  StorageAdapter,
  StoredMediaMetadata,
} from './storage.adapter.js';

/**
 * Vercel Blob Storage adapter (`STORAGE_DRIVER=vercel-blob`).
 * Stores validated media objects in Vercel Blob and records their URL in `media_assets.storage_key`.
 */
@Injectable()
export class VercelBlobStorageAdapter implements StorageAdapter {
  readonly driver = 'vercel-blob' as const;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private getToken(): string {
    const token = this.config.get('BLOB_READ_WRITE_TOKEN', { infer: true });
    if (!token || token.trim().length === 0) {
      throw new ServiceUnavailableException(
        'Vercel Blob storage driver selected but BLOB_READ_WRITE_TOKEN is missing',
      );
    }
    return token.trim();
  }

  async put(params: PutMediaParams): Promise<StoredMediaMetadata> {
    const token = this.getToken();
    const access = this.config.get('VERCEL_BLOB_ACCESS', { infer: true });
    const ext =
      params.mimeType === 'image/png'
        ? 'png'
        : params.mimeType === 'image/webp'
          ? 'webp'
          : 'jpg';
    const pathname = `street-fut/${params.organizationId}/${params.purpose.toLowerCase()}/${randomUUID()}.${ext}`;

    const blob = await put(pathname, params.buffer, {
      access,
      contentType: params.mimeType,
      token,
      addRandomSuffix: false,
    });

    const [inserted] = await this.db
      .insert(mediaAssets)
      .values({
        organizationId: params.organizationId,
        purpose: params.purpose,
        fileName: params.fileName,
        mimeType: params.mimeType,
        sizeBytes: params.buffer.byteLength,
        storageDriver: 'vercel-blob',
        storageKey: blob.url,
        content: null,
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

    if (!row) return null;
    if (row.storageDriver === 'postgres' && row.content) {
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

    const token = this.config.get('BLOB_READ_WRITE_TOKEN', { infer: true });
    const access = this.config.get('VERCEL_BLOB_ACCESS', { infer: true });
    const headers: Record<string, string> = {};
    if (access === 'private' && token) {
      headers.authorization = `Bearer ${token.trim()}`;
    }

    const res = await fetch(row.storageKey, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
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
      buffer,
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
    const [row] = await this.db
      .delete(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, id),
          eq(mediaAssets.organizationId, organizationId),
        ),
      )
      .returning({
        storageDriver: mediaAssets.storageDriver,
        storageKey: mediaAssets.storageKey,
      });

    if (!row) return false;
    if (row.storageDriver === 'vercel-blob') {
      const token = this.config.get('BLOB_READ_WRITE_TOKEN', { infer: true });
      if (token) {
        await del(row.storageKey, { token: token.trim() }).catch(
          () => undefined,
        );
      }
    }
    return true;
  }
}
