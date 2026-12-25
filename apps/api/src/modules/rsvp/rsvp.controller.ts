import { Body, Controller, Get, Param, Patch, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  updatePlayerAvailabilitySchema,
  upsertMatchLineupSchema,
  upsertRsvpSchema,
  uuidParamSchema,
  type UpdatePlayerAvailabilityInput,
  type UpsertMatchLineupInput,
  type UpsertRsvpInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  MatchLineupsResponseDto,
  MatchRsvpDto,
  PlayerAvailabilityResponseDto,
} from './dto/rsvp.dto.js';
import { RsvpService } from './rsvp.service.js';

@ApiTags('rsvp')
@Controller(API_PREFIX)
export class RsvpController {
  constructor(private readonly rsvpService: RsvpService) {}

  @Get('matches/:id/lineups')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchLineups',
    summary:
      'Retrieve team lineups, RSVP statuses, availability and suspended players for a match',
  })
  @ApiOkResponse({ type: MatchLineupsResponseDto })
  @ApiNotFoundResponse({ description: 'Match not found' })
  getLineups(
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchLineupsResponseDto> {
    return this.rsvpService.getMatchLineups(id);
  }

  @Put('matches/:id/rsvp')
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'upsertMatchRsvp',
    summary:
      'Confirm or decline pre-match attendance (player self, team captain, or organizer)',
  })
  @ApiOkResponse({ type: MatchRsvpDto })
  @ApiForbiddenResponse({ description: 'Not allowed to update this RSVP' })
  @ApiConflictResponse({ description: 'Match is no longer SCHEDULED' })
  upsertRsvp(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: upsertRsvpSchema }) body: UpsertRsvpInput,
  ): Promise<MatchRsvpDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.rsvpService.upsertRsvp(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Patch('players/:id/availability')
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updatePlayerAvailability',
    summary:
      'Update player availability status (INJURED/UNAVAILABLE/AVAILABLE; SUSPENDED reserved to organizers/discipline)',
  })
  @ApiOkResponse({ type: PlayerAvailabilityResponseDto })
  @ApiForbiddenResponse({
    description: 'Cannot update availability or lift active suspension',
  })
  updateAvailability(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updatePlayerAvailabilitySchema })
    body: UpdatePlayerAvailabilityInput,
  ): Promise<PlayerAvailabilityResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.rsvpService.updatePlayerAvailability(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Put('matches/:id/lineup')
  @OrgRoles(['organizer', 'captain'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'upsertMatchLineup',
    summary:
      'Save match starters and substitutes for a team (strictly blocks SUSPENDED players with HTTP 409)',
  })
  @ApiOkResponse({ type: MatchLineupsResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid lineup or exceeds max count' })
  @ApiConflictResponse({
    description: 'Suspended player selected or match already closed',
  })
  upsertLineup(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: upsertMatchLineupSchema }) body: UpsertMatchLineupInput,
  ): Promise<MatchLineupsResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.rsvpService.upsertLineup(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }
}
