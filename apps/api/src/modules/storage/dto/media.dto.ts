import { ApiProperty } from '@nestjs/swagger';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MEDIA_PURPOSES,
  type AllowedImageMimeType,
  type MediaPurpose,
} from '@street-fut/shared';

export class MediaAssetDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ enum: MEDIA_PURPOSES, example: 'ORG_LOGO' })
  purpose: MediaPurpose;

  @ApiProperty({ example: 'club-logo.png' })
  fileName: string;

  @ApiProperty({ enum: ALLOWED_IMAGE_MIME_TYPES, example: 'image/png' })
  mimeType: AllowedImageMimeType;

  @ApiProperty({ example: 24512 })
  sizeBytes: number;

  @ApiProperty({ example: 'postgres' })
  storageDriver: string;

  @ApiProperty({ example: '/api/media/01950000-0000-7000-8000-000000000001' })
  url: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}
