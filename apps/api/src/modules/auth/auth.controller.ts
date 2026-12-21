import { Controller, Get, Headers } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  OrgRoles,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { AuthContextService } from './auth-context.service.js';
import {
  AuthContextResponseDto,
  RoleCheckResponseDto,
} from './dto/auth-context.dto.js';

@ApiTags('auth-context')
@ApiCookieAuth('better-auth.session_token')
@Controller(`${API_PREFIX}/auth-context`)
export class AuthContextController {
  constructor(private readonly authContextService: AuthContextService) {}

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
}
