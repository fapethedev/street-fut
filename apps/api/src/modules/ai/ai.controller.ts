import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  askAnalyticsSchema,
  matchRecapQuerySchema,
  parseAcceptLanguage,
  uuidParamSchema,
  type AskAnalyticsInput,
  type MatchRecapQuery,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import { AiService } from './ai.service.js';
import {
  AnalyticsAskResponseDto,
  MatchBroadcastBriefDto,
  MatchRecapDto,
  SuspensionRiskPlayerDto,
} from './dto/ai.dto.js';

@ApiTags('ai')
@Controller(API_PREFIX)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('matches/:id/recap')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchRecap',
    summary: 'Fetch the bilingual AI match recap for a match (nullable if pending)',
  })
  @ApiOkResponse({ type: MatchRecapDto })
  async getMatchRecap(
    @Param('id', { schema: uuidParamSchema }) matchId: string,
    @Query({ schema: matchRecapQuerySchema }) query: MatchRecapQuery,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<MatchRecapDto | null> {
    const locale = query.locale ?? parseAcceptLanguage(acceptLanguage);
    return this.aiService.getMatchRecap(matchId, locale);
  }

  @Post('matches/:id/recap/regenerate')
  @OrgRoles(['organizer', 'commentator'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'regenerateMatchRecap',
    summary: 'Regenerate bilingual FR/EN AI recap and refresh vector index',
  })
  @ApiCreatedResponse({ type: MatchRecapDto, isArray: true })
  async regenerateRecap(
    @Param('id', { schema: uuidParamSchema }) matchId: string,
  ): Promise<MatchRecapDto[]> {
    return this.aiService.generateAndStoreBilingualRecap(matchId);
  }

  @Get('tournaments/:tournamentId/suspension-risks')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getTournamentSuspensionRisks',
    summary:
      'List currently suspended players and players one yellow card away from suspension',
  })
  @ApiOkResponse({ type: SuspensionRiskPlayerDto, isArray: true })
  async getSuspensionRisks(
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<SuspensionRiskPlayerDto[]> {
    return this.aiService.getSuspensionRisks(tournamentId);
  }

  @Get('matches/:id/broadcast-brief')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getMatchBroadcastBrief',
    summary:
      'Prepare a commentator broadcast briefing (recent form, suspension risks, top scorers, recap)',
  })
  @ApiOkResponse({ type: MatchBroadcastBriefDto })
  async getBroadcastBrief(
    @Param('id', { schema: uuidParamSchema }) matchId: string,
    @Query({ schema: matchRecapQuerySchema }) query: MatchRecapQuery,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<MatchBroadcastBriefDto> {
    const locale = query.locale ?? parseAcceptLanguage(acceptLanguage);
    return this.aiService.getBroadcastBrief(matchId, locale);
  }

  @Post('analytics/ask')
  @OrgRoles(['organizer', 'commentator'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'askLeagueAnalytics',
    summary:
      'Answer a natural-language analytics question via safe Zod-validated SQL templates and vector similarity search',
  })
  @ApiCreatedResponse({ type: AnalyticsAskResponseDto })
  async askAnalytics(
    @Session() session: UserSession,
    @Body({ schema: askAnalyticsSchema }) body: AskAnalyticsInput,
  ): Promise<AnalyticsAskResponseDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.aiService.askAnalytics(organizationId, body);
  }
}
