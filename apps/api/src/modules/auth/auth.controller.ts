import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  verifyApiKeySchema,
  type VerifyApiKeyInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { ApiKeysService } from './api-keys.service.js';
import { AuthContextService } from './auth-context.service.js';
import { VerifyApiKeyResponseDto } from './dto/api-key.dto.js';
import {
  AuthContextResponseDto,
  RoleCheckResponseDto,
} from './dto/auth-context.dto.js';

@ApiTags('auth-context')
@ApiCookieAuth('better-auth.session_token')
@Controller(`${API_PREFIX}/auth-context`)
export class AuthContextController {
  constructor(
    private readonly authContextService: AuthContextService,
    private readonly apiKeysService: ApiKeysService,
  ) {}

  @Get('me')
  @ApiOperation({
    operationId: 'getAuthContext',
    summary:
      'Return current authenticated user, active organization, memberships, capabilities and locale',
  })
  @ApiOkResponse({ type: AuthContextResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  getMe(
    @Session() session: UserSession,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<AuthContextResponseDto> {
    return this.authContextService.buildAuthContext(session, acceptLanguage);
  }

  @Get('admin-check')
  @Roles(['admin'])
  @ApiOperation({
    operationId: 'checkPlatformAdminAccess',
    summary: 'Verify platform-level super-admin role (isolated from org roles)',
  })
  @ApiOkResponse({ type: RoleCheckResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Platform admin role required' })
  checkAdmin(): RoleCheckResponseDto {
    return { authorized: true, scope: 'platform:admin' };
  }

  @Get('organizer-check')
  @OrgRoles(['organizer'])
  @ApiOperation({
    operationId: 'checkOrganizerAccess',
    summary: 'Verify organizer role within the active organization',
  })
  @ApiOkResponse({ type: RoleCheckResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Organization organizer role required' })
  checkOrganizer(): RoleCheckResponseDto {
    return { authorized: true, scope: 'organization:organizer' };
  }

  @Post('verify-api-key')
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'verifyApiKey',
    summary:
      'Validate a Better Auth API key and return active org membership & effective MCP scope',
  })
  @ApiOkResponse({ type: VerifyApiKeyResponseDto })
  verifyApiKey(
    @Body({ schema: verifyApiKeySchema }) body: VerifyApiKeyInput,
  ): Promise<VerifyApiKeyResponseDto> {
    return this.apiKeysService.verifyRawKey(body.apiKey);
  }
}
