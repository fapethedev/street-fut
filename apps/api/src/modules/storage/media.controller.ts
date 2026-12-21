import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  uploadMediaSchema,
  uuidParamSchema,
  type UploadMediaInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { MediaAssetDto } from './dto/media.dto.js';
import { MediaService } from './media.service.js';

@ApiTags('media')
@Controller(`${API_PREFIX}/media`)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'uploadMediaAsset',
    summary:
      'Upload a validated PNG/JPEG/WebP image asset via the configured StorageAdapter',
  })
  @ApiCreatedResponse({ type: MediaAssetDto })
  @ApiBadRequestResponse({ description: 'Invalid image payload or magic bytes' })
  upload(
    @Session() session: UserSession,
    @Body({ schema: uploadMediaSchema }) body: UploadMediaInput,
  ): Promise<MediaAssetDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.mediaService.uploadImage(organizationId, session.user.id, body);
  }

  @Get(':id')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMediaAssetBinary',
    summary: 'Stream a stored organization logo or media image asset',
  })
  @ApiOkResponse({ description: 'Binary image stream (PNG/JPEG/WebP)' })
  @ApiNotFoundResponse({ description: 'Media asset not found' })
  async getBinary(
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const asset = await this.mediaService.getBinary(id);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('ETag', `"${asset.sha256}"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return new StreamableFile(asset.buffer);
  }
}
