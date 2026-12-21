import { createHash, createHmac, randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Dependency-free S3 / Cloudflare R2 / MinIO StorageAdapter using AWS SigV4.
 * Activated via `STORAGE_DRIVER=s3` + `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
 */
@Injectable()
export class S3StorageAdapter implements StorageAdapter {
  readonly driver = 's3' as const;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private getS3Config() {
    const endpoint = this.config.get('S3_ENDPOINT', { infer: true });
    const bucket = this.config.get('S3_BUCKET', { infer: true });
    const region = this.config.get('S3_REGION', { infer: true });
    const accessKeyId = this.config.get('S3_ACCESS_KEY_ID', { infer: true });
    const secretAccessKey = this.config.get('S3_SECRET_ACCESS_KEY', {
      infer: true,
    });

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new ServiceUnavailableException(
        'S3 storage driver selected but S3_ENDPOINT/S3_BUCKET/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY are incomplete',
      );
    }

    return {
      endpoint: endpoint.replace(/\/$/, ''),
      bucket,
      region,
      accessKeyId,
      secretAccessKey,
    };
  }

  private async signedFetch(
    method: 'GET' | 'PUT' | 'DELETE',
    objectKey: string,
    body?: Buffer,
    contentType?: string,
  ): Promise<Response> {
    const cfg = this.getS3Config();
    const url = new URL(`${cfg.endpoint}/${cfg.bucket}/${objectKey}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(body ?? '');

    const headers: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    if (contentType) {
      headers['content-type'] = contentType;
    }

    const sortedKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedKeys
      .map((k) => `${k}:${headers[k]}\n`)
      .join('');
    const signedHeaders = sortedKeys.join(';');

    const canonicalRequest = [
      method,
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, cfg.region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    headers.authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(10_000),
    };
    if (body && method === 'PUT') {
      init.body = new Uint8Array(body);
    }
    return fetch(url.toString(), init);
  }

  async put(params: PutMediaParams): Promise<StoredMediaMetadata> {
    const ext =
      params.mimeType === 'image/png'
        ? 'png'
        : params.mimeType === 'image/webp'
          ? 'webp'
          : 'jpg';
    const storageKey = `${params.organizationId}/${params.purpose.toLowerCase()}/${randomUUID()}.${ext}`;

    const res = await this.signedFetch(
      'PUT',
      storageKey,
      params.buffer,
      params.mimeType,
    );
    if (!res.ok) {
      throw new ServiceUnavailableException(
        `S3 upload failed with status ${res.status}`,
      );
    }

    const [inserted] = await this.db
      .insert(mediaAssets)
      .values({
        organizationId: params.organizationId,
        purpose: params.purpose,
        fileName: params.fileName,
        mimeType: params.mimeType,
        sizeBytes: params.buffer.byteLength,
        storageDriver: 's3',
        storageKey,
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

    const res = await this.signedFetch('GET', row.storageKey);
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
    if (row.storageDriver === 's3') {
      await this.signedFetch('DELETE', row.storageKey).catch(() => undefined);
    }
    return true;
  }
}
