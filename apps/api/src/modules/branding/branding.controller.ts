import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { updateBrandingSchema, type UpdateBrandingInput } from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { BrandingService } from './branding.service.js';
import { OrganizationBrandingDto } from './dto/branding.dto.js';

@ApiTags('branding')
@Controller(`${API_PREFIX}/organizations`)
export class BrandingController {
  constructor(private readonly brandingService: BrandingService) {}

  @Get(':organizationId/branding')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getOrganizationBranding',
    summary:
      'Retrieve white-label palette and logo for an organization (defaults to official Street-Fut brand)',
  })
  @ApiOkResponse({ type: OrganizationBrandingDto })
  @ApiNotFoundResponse({ description: 'Organization not found' })
  getForOrganization(
    @Param('organizationId') organizationId: string,
  ): Promise<OrganizationBrandingDto> {
    return this.brandingService.getForOrganization(organizationId);
  }

  @Patch('branding')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateOrganizationBranding',
    summary:
      'Configure custom white-label colors, logo and tagline for the active organization',
  })
  @ApiOkResponse({ type: OrganizationBrandingDto })
  @ApiBadRequestResponse({ description: 'Invalid hex color or logoMediaId' })
  update(
    @Session() session: UserSession,
    @Body({ schema: updateBrandingSchema }) body: UpdateBrandingInput,
  ): Promise<OrganizationBrandingDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.brandingService.updateForOrganization(organizationId, body);
  }
}
