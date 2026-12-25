import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createMatchSignatureSchema,
  uuidParamSchema,
  type CreateMatchSignatureInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { MatchSignatureDto } from './dto/signature.dto.js';
import { SignaturesService } from './signatures.service.js';

@ApiTags('signatures')
@Controller(API_PREFIX)
export class SignaturesController {
  constructor(private readonly signaturesService: SignaturesService) {}

  @Get('matches/:id/signatures')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listMatchSignatures',
    summary: 'List digital signatures recorded on a match sheet',
  })
  @ApiOkResponse({ type: [MatchSignatureDto] })
  listByMatch(
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchSignatureDto[]> {
    return this.signaturesService.listByMatch(id);
  }

  @Post('matches/:id/signatures')
  @OrgRoles(['organizer', 'referee', 'captain'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'recordMatchSignature',
    summary:
      'Record a tactile PNG signature with SHA-256 score integrity hash on a match sheet',
  })
  @ApiCreatedResponse({ type: MatchSignatureDto })
  @ApiBadRequestResponse({ description: 'Invalid PNG signature payload' })
  @ApiForbiddenResponse({ description: 'Not authorized for this signer role' })
  @ApiConflictResponse({ description: 'Match is still SCHEDULED' })
  record(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: createMatchSignatureSchema })
    body: CreateMatchSignatureInput,
  ): Promise<MatchSignatureDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.signaturesService.recordSignature(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }
}
