import type { AllowedImageMimeType, MediaPurpose } from '@street-fut/shared';

export const STORAGE_ADAPTER = Symbol('STORAGE_ADAPTER');

export interface PutMediaParams {
  organizationId: string;
  purpose: MediaPurpose;
  fileName: string;
  mimeType: AllowedImageMimeType;
  buffer: Buffer;
  sha256: string;
  uploadedByUserId: string | null;
}

export interface StoredMediaMetadata {
  id: string;
  organizationId: string;
  purpose: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageDriver: string;
  sha256: string;
  createdAt: Date;
}

export interface RetrievedMediaAsset extends StoredMediaMetadata {
  buffer: Buffer;
}

export interface StorageAdapter {
  readonly driver: 'postgres' | 's3' | 'vercel-blob';
  put(params: PutMediaParams): Promise<StoredMediaMetadata>;
  get(id: string): Promise<RetrievedMediaAsset | null>;
  existsForOrganization(id: string, organizationId: string): Promise<boolean>;
  delete(id: string, organizationId: string): Promise<boolean>;
}
