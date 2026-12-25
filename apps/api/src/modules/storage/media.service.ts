import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MAX_MEDIA_SIZE_BYTES,
  type AllowedImageMimeType,
  type MediaPurpose,
  type UploadMediaInput,
} from '@street-fut/shared';
import type { MediaAssetDto } from './dto/media.dto.js';
import {
  STORAGE_ADAPTER,
  type RetrievedMediaAsset,
  type StorageAdapter,
} from './storage.adapter.js';

export function verifyImageMagicBytes(
  buffer: Buffer,
  mimeType: AllowedImageMimeType,
): boolean {
  if (buffer.byteLength < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

@Injectable()
export class MediaService {
  constructor(
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  async uploadImage(
    organizationId: string,
    userId: string,
    input: UploadMediaInput,
  ): Promise<MediaAssetDto> {
    const cleanedBase64 = input.dataBase64.replace(
      /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
      '',
    );
    const buffer = Buffer.from(cleanedBase64, 'base64');

    if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_SIZE_BYTES) {
      throw new BadRequestException(
        `Image size must be between 1 byte and ${MAX_MEDIA_SIZE_BYTES} bytes`,
      );
    }

    if (!verifyImageMagicBytes(buffer, input.mimeType)) {
      throw new BadRequestException(
        `Binary signature does not match declared MIME type "${input.mimeType}"`,
      );
    }

    const sha256 = createHash('sha256').update(buffer).digest('hex');
    const stored = await this.storage.put({
      organizationId,
      purpose: input.purpose,
      fileName: input.fileName.replace(/[^\w.-]/g, '_'),
      mimeType: input.mimeType,
      buffer,
      sha256,
      uploadedByUserId: userId,
    });

    return {
      id: stored.id,
      organizationId: stored.organizationId,
      purpose: stored.purpose as MediaPurpose,
      fileName: stored.fileName,
      mimeType: stored.mimeType as AllowedImageMimeType,
      sizeBytes: stored.sizeBytes,
      storageDriver: stored.storageDriver,
      url: `/api/media/${stored.id}`,
      createdAt: stored.createdAt.toISOString(),
    };
  }

  async getBinary(id: string): Promise<RetrievedMediaAsset> {
    const asset = await this.storage.get(id);
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }
    return asset;
  }

  async assertOwnedByOrganization(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const exists = await this.storage.existsForOrganization(id, organizationId);
    if (!exists) {
      throw new BadRequestException(
        'Referenced logoMediaId does not belong to the active organization',
      );
    }
  }
}
