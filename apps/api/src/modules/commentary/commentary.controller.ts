import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createCommentarySchema,
  uuidParamSchema,
  type CreateCommentaryInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { CommentaryService } from './commentary.service.js';
import { MatchCommentaryDto } from './dto/commentary.dto.js';

@ApiTags('commentary')
@Controller(API_PREFIX)
export class CommentaryController {
  constructor(private readonly commentaryService: CommentaryService) {}

  @Get('matches/:id/commentary')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'listMatchCommentary',
    summary: 'List editorial Play-by-Play commentary and field photos for a match',
  })
  @ApiOkResponse({ type: [MatchCommentaryDto] })
  listByMatch(
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<MatchCommentaryDto[]> {
    return this.commentaryService.listByMatch(id);
  }

  @Post('matches/:id/commentary')
  @OrgRoles(['organizer', 'commentator'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'postMatchCommentary',
    summary:
      'Publish an editorial Play-by-Play update (comment, tactical sub, highlight or photo) to SSE live stream',
  })
  @ApiCreatedResponse({ type: MatchCommentaryDto })
  @ApiNotFoundResponse({ description: 'Match not found' })
  postCommentary(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: createCommentarySchema }) body: CreateCommentaryInput,
  ): Promise<MatchCommentaryDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.commentaryService.postCommentary(
      id,
      organizationId,
      session.user.id,
      body,
    );
  }

  @Delete('matches/:id/commentary/:commentaryId')
  @OrgRoles(['organizer', 'commentator'])
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deleteMatchCommentary',
    summary: 'Delete an editorial Play-by-Play entry',
  })
  @ApiNoContentResponse({ description: 'Commentary deleted' })
  @ApiForbiddenResponse({ description: 'Not allowed to delete this entry' })
  deleteCommentary(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Param('commentaryId', { schema: uuidParamSchema }) commentaryId: string,
  ): Promise<void> {
    const organizationId = requireActiveOrganizationId(session);
    return this.commentaryService.deleteCommentary(
      id,
      commentaryId,
      organizationId,
      session.user.id,
    );
  }
}
