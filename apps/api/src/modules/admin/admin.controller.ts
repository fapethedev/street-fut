import { Controller, Get } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { AdminService } from './admin.service.js';
import { AdminOverviewDto } from './dto/admin.dto.js';

@ApiTags('admin')
@ApiCookieAuth('better-auth.session_token')
@Controller(`${API_PREFIX}/admin`)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @Roles(['admin'])
  @ApiOperation({
    operationId: 'getAdminPlatformOverview',
    summary:
      'Return platform-wide metrics and pg-boss queue summary (super-admin only)',
  })
  @ApiOkResponse({ type: AdminOverviewDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Platform admin role required' })
  getOverview(): Promise<AdminOverviewDto> {
    return this.adminService.getOverview();
  }
}
