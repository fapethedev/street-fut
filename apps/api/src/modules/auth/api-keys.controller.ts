import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createApiKeySchema,
  type CreateApiKeyInput,
} from '@street-fut/shared';
import {
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { ApiKeysService } from './api-keys.service.js';
import {
  ApiKeySummaryDto,
  CreateApiKeyResponseDto,
  RevokeApiKeyResponseDto,
} from './dto/api-key.dto.js';
import { requireActiveOrganizationId } from './session.util.js';

@ApiTags('api-keys')
@ApiCookieAuth('better-auth.session_token')
@Controller(`${API_PREFIX}/api-keys`)
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @Get()
  @OrgRoles(['organizer', 'commentator'])
  @ApiOperation({
    operationId: 'listApiKeys',
    summary:
      'List MCP/automation API keys for the current user in the active organization',
  })
  @ApiOkResponse({ type: ApiKeySummaryDto, isArray: true })
  list(@Session() session: UserSession): Promise<ApiKeySummaryDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.apiKeysService.listKeysForUserAndOrg(
      session.user.id,
      organizationId,
    );
  }

  @Post()
  @OrgRoles(['organizer', 'commentator'])
  @ApiOperation({
    operationId: 'createApiKey',
    summary:
      'Create a scoped Better Auth API key (commentators are strictly restricted to read scope)',
  })
  @ApiCreatedResponse({ type: CreateApiKeyResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid API key payload' })
  @ApiForbiddenResponse({ description: 'Insufficient role or scope' })
  create(
    @Session() session: UserSession,
    @Body({ schema: createApiKeySchema }) body: CreateApiKeyInput,
  ): Promise<CreateApiKeyResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.apiKeysService.createKey({
      userId: session.user.id,
      organizationId,
      input: body,
    });
  }

  @Delete(':id')
  @OrgRoles(['organizer', 'commentator'])
  @ApiOperation({
    operationId: 'revokeApiKey',
    summary: 'Revoke an API key belonging to the current user in the active org',
  })
  @ApiOkResponse({ type: RevokeApiKeyResponseDto })
  @ApiNotFoundResponse({ description: 'API key not found' })
  revoke(
    @Session() session: UserSession,
    @Param('id') id: string,
  ): Promise<RevokeApiKeyResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.apiKeysService.revokeKey(session.user.id, organizationId, id);
  }
}
