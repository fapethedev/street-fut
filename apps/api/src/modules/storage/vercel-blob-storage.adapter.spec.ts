import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../config/env.schema.js';
import type { Database } from '../../database/database.module.js';
import { VercelBlobStorageAdapter } from './vercel-blob-storage.adapter.js';

vi.mock('@vercel/blob', () => ({
  put: vi.fn(async (pathname: string) => ({
    url: `https://blob.vercel-storage.com/${pathname}`,
  })),
  del: vi.fn(async () => undefined),
}));

function makeConfig(overrides: Partial<AppEnv>): ConfigService<AppEnv, true> {
  return {
    get: (key: keyof AppEnv) => overrides[key],
  } as unknown as ConfigService<AppEnv, true>;
}

describe('VercelBlobStorageAdapter', () => {
  it('fails explicitly when BLOB_READ_WRITE_TOKEN is missing', async () => {
    const adapter = new VercelBlobStorageAdapter(
      {} as Database,
      makeConfig({ BLOB_READ_WRITE_TOKEN: undefined, VERCEL_BLOB_ACCESS: 'public' }),
    );
    await expect(
      adapter.put({
        organizationId: 'org-1',
        purpose: 'ORG_LOGO',
        fileName: 'logo.png',
        mimeType: 'image/png',
        buffer: Buffer.from([1, 2, 3]),
        sha256: 'a'.repeat(64),
        uploadedByUserId: 'usr-1',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('uploads via @vercel/blob and stores URL metadata with content=null', async () => {
    let insertedValues: Record<string, unknown> | undefined;
    const fakeDb = {
      insert: () => ({
        values: (vals: Record<string, unknown>) => {
          insertedValues = vals;
          return {
            returning: async () => [
              {
                id: 'media-1',
                organizationId: vals.organizationId,
                purpose: vals.purpose,
                fileName: vals.fileName,
                mimeType: vals.mimeType,
                sizeBytes: vals.sizeBytes,
                storageDriver: vals.storageDriver,
                sha256: vals.sha256,
                createdAt: new Date(),
              },
            ],
          };
        },
      }),
    } as unknown as Database;

    const adapter = new VercelBlobStorageAdapter(
      fakeDb,
      makeConfig({
        BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_test',
        VERCEL_BLOB_ACCESS: 'public',
      }),
    );

    const saved = await adapter.put({
      organizationId: 'org-1',
      purpose: 'ORG_LOGO',
      fileName: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from([1, 2, 3, 4]),
      sha256: 'b'.repeat(64),
      uploadedByUserId: 'usr-1',
    });

    expect(saved.storageDriver).toBe('vercel-blob');
    expect(insertedValues?.content).toBeNull();
    expect(String(insertedValues?.storageKey)).toContain(
      'https://blob.vercel-storage.com/street-fut/org-1/org_logo/',
    );
  });
});
