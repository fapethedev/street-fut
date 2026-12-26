import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  JOB_QUEUES,
  TEAM_REQUIRED_SCORING_EVENTS,
  type CorrectMatchInput,
  type CreateMatchEventInput,
  type DisputeMatchInput,
  type FinishMatchInput,
  type ListMatchesQuery,
} from '@street-fut/shared';
import { FanEngagementService } from '../fan-engagement/fan-engagement.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type {
  AssignedMatchSummaryDto,
  AuditLogDto,
  FinishMatchResponseDto,
  MatchDetailDto,
  MatchDto,
  MatchEventDto,
  RecordEventResponseDto,
} from './dto/match.dto.js';
import {
  MatchesRepository,
  type AuditLogRow,
  type MatchContext,
  type MatchEventRow,
  type MatchRow,
} from './matches.repository.js';

export function toMatchDto(row: MatchRow): MatchDto {
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    homeTeamId: row.homeTeamId,
    awayTeamId: row.awayTeamId,
    winnerTeamId: row.winnerTeamId,
    refereeUserId: row.refereeUserId,
    round: row.round,
    leg: row.leg,
    bracketSlot: row.bracketSlot,
    nextMatchId: row.nextMatchId,
    nextMatchSlot:
      row.nextMatchSlot === 'HOME' || row.nextMatchSlot === 'AWAY'
        ? row.nextMatchSlot
        : null,
    status: row.status,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    periodScores: row.periodScores ?? [],
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMatchEventDto(row: MatchEventRow): MatchEventDto {
  return {
    id: row.id,
    matchId: row.matchId,
    clientEventId: row.clientEventId,
    teamId: row.teamId,
    playerId: row.playerId,
    assistPlayerId: row.assistPlayerId,
    refereeUserId: row.refereeUserId,
    type: row.type,
    minute: row.minute,
    payload: row.payload ?? {},
    voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
    occurredAt: row.occurredAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function toAuditLogDto(row: AuditLogRow): AuditLogDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    actorUserId: row.actorUserId,
    entityType: row.entityType,
    entityId: row.entityId,
    action: row.action,
    beforeState: row.beforeState,
    afterState: row.afterState,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  };
}

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

@Injectable()
export class MatchesService {
  constructor(
    private readonly repository: MatchesRepository,
    private readonly jobsService: JobsService,
    private readonly realtimeService: RealtimeService,
    @Optional() private readonly fanEngagementService?: FanEngagementService,
  ) {}

  async listByTournament(
    tournamentId: string,
    query: ListMatchesQuery,
  ): Promise<MatchDto[]> {
    const exists = await this.repository.tournamentExists(tournamentId);
    if (!exists) {
      throw new NotFoundException('Tournament not found');
    }

    const rows = await this.repository.listByTournament(tournamentId, query);
    return rows.map(toMatchDto);
  }

  async listAssignedToMe(
    organizationId: string,
    userId: string,
  ): Promise<AssignedMatchSummaryDto[]> {
    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizer = hasRole(memberRole, 'organizer');
    const rows = await this.repository.listAssignedToUser(
      organizationId,
      userId,
      isOrganizer,
    );
    return rows.map((row) => ({
      id: row.match.id,
      tournamentId: row.match.tournamentId,
      tournamentName: row.tournamentName,
      tournamentSlug: row.tournamentSlug,
      sportCategory: row.sportCategory,
      sportVariant: row.sportVariant,
      round: row.match.round,
      leg: row.match.leg,
      status: row.match.status,
      homeTeamName: row.homeTeamName,
      homeTeamShortName: row.homeTeamShortName,
      awayTeamName: row.awayTeamName,
      awayTeamShortName: row.awayTeamShortName,
      homeScore: row.match.homeScore,
      awayScore: row.match.awayScore,
      refereeUserId: row.match.refereeUserId,
      assignedDirectly: row.match.refereeUserId === userId,
      scheduledAt: row.match.scheduledAt
        ? row.match.scheduledAt.toISOString()
        : null,
      startedAt: row.match.startedAt ? row.match.startedAt.toISOString() : null,
    }));
  }

  async getDetail(matchId: string): Promise<MatchDetailDto> {
    const context = await this.repository.findMatchContext(matchId);
    if (!context) {
      throw new NotFoundException('Match not found');
    }

    const [events, participants] = await Promise.all([
      this.repository.listEventsForMatch(matchId),
      this.repository.findMatchParticipants(context.match),
    ]);
    const dto = toMatchDto(context.match);
    return Object.assign(dto, {
      tournamentName: context.tournamentName,
      tournamentSlug: context.tournamentSlug,
      tournamentFormat: context.tournamentFormat,
      sportCategory: context.sportCategory,
      sportVariant: context.sportVariant,
      rulesConfig: context.rulesConfig,
      refereeName: participants.refereeName,
      homeTeam: participants.homeTeam,
      awayTeam: participants.awayTeam,
      events: events.map(toMatchEventDto),
    });
  }

  async assignReferee(
    matchId: string,
    organizationId: string,
    refereeUserId: string | null,
  ): Promise<MatchDto> {
    const context = await this.requireMatchInOrganization(
      matchId,
      organizationId,
    );
    if (context.match.status === 'FINISHED') {
      throw new ConflictException(
        'Cannot reassign referee on an already finished match',
      );
    }

    const updated = await this.repository.assignReferee(matchId, refereeUserId);
    if (!updated) {
      throw new NotFoundException('Match not found');
    }
    return toMatchDto(updated);
  }

  async startMatch(
    matchId: string,
    organizationId: string,
    userId: string,
  ): Promise<MatchDto> {
    const context = await this.requireOfficiatingAccess(
      matchId,
      organizationId,
      userId,
    );

    if (context.match.status !== 'SCHEDULED') {
      throw new ConflictException(
        `Match cannot be started from status "${context.match.status}"`,
      );
    }
    if (!context.match.homeTeamId || !context.match.awayTeamId) {
      throw new BadRequestException(
        'Both home and away teams must be assigned before starting the match',
      );
    }

    const started = await this.repository.startMatch(matchId, userId);
    const participants = await this.repository.findMatchParticipants(started);
    await Promise.all([
      this.realtimeService.publish({
        type: 'match.started',
        tournamentId: started.tournamentId,
        matchId: started.id,
        status: started.status,
        homeScore: started.homeScore,
        awayScore: started.awayScore,
        updatedAt: started.updatedAt.toISOString(),
      }),
      this.jobsService.send(
        JOB_QUEUES.DISPATCH_NOTIFICATION,
        {
          eventType: 'MATCH_STARTED',
          tournamentId: started.tournamentId,
          tournamentSlug: context.tournamentSlug,
          tournamentName: context.tournamentName,
          matchId: started.id,
          homeTeamName: participants.homeTeam?.name ?? null,
          awayTeamName: participants.awayTeam?.name ?? null,
          homeScore: started.homeScore,
          awayScore: started.awayScore,
        },
        { singletonKey: `notify:start:${started.id}` },
      ),
    ]);
    return toMatchDto(started);
  }

  async recordEvent(
    matchId: string,
    organizationId: string,
    userId: string,
    input: CreateMatchEventInput,
  ): Promise<RecordEventResponseDto> {
    const context = await this.requireOfficiatingAccess(
      matchId,
      organizationId,
      userId,
    );

    if (context.match.status !== 'LIVE') {
      throw new ConflictException(
        `Match events can only be recorded while LIVE (current status: "${context.match.status}")`,
      );
    }

    if (
      context.rulesConfig?.allowedEvents &&
      !context.rulesConfig.allowedEvents.includes(input.type)
    ) {
      throw new BadRequestException(
        `Event type "${input.type}" is not enabled for sport variant "${context.sportVariant}"`,
      );
    }

    if (input.teamId) {
      if (
        input.teamId !== context.match.homeTeamId &&
        input.teamId !== context.match.awayTeamId
      ) {
        throw new BadRequestException(
          'Event teamId must belong to one of the two teams playing this match',
        );
      }
    } else if (TEAM_REQUIRED_SCORING_EVENTS.has(input.type)) {
      throw new BadRequestException(
        `Event type "${input.type}" requires a teamId`,
      );
    }

    const result = await this.repository.recordEventIdempotent(
      context,
      userId,
      input,
    );

    if (!result.deduplicated) {
      await this.realtimeService.publish({
        type: 'match.event_recorded',
        tournamentId: result.match.tournamentId,
        matchId: result.match.id,
        status: result.match.status,
        homeScore: result.match.homeScore,
        awayScore: result.match.awayScore,
        eventId: result.event.id,
        updatedAt: result.match.updatedAt.toISOString(),
      });
      if (TEAM_REQUIRED_SCORING_EVENTS.has(input.type)) {
        const participants = await this.repository.findMatchParticipants(
          result.match,
        );
        await this.jobsService.send(
          JOB_QUEUES.DISPATCH_NOTIFICATION,
          {
            eventType: 'GOAL_SCORED',
            tournamentId: result.match.tournamentId,
            tournamentSlug: context.tournamentSlug,
            tournamentName: context.tournamentName,
            matchId: result.match.id,
            homeTeamName: participants.homeTeam?.name ?? null,
            awayTeamName: participants.awayTeam?.name ?? null,
            homeScore: result.match.homeScore,
            awayScore: result.match.awayScore,
          },
          { singletonKey: `notify:event:${result.event.id}` },
        );
      }
    }

    return {
      event: toMatchEventDto(result.event),
      match: toMatchDto(result.match),
      deduplicated: result.deduplicated,
    };
  }

  async voidEvent(
    matchId: string,
    eventId: string,
    organizationId: string,
    userId: string,
    reason?: string,
  ): Promise<MatchDto> {
    const context = await this.requireOfficiatingAccess(
      matchId,
      organizationId,
      userId,
    );

    const isPostClosure =
      context.match.status === 'FINISHED' ||
      context.match.status === 'DISPUTED';

    if (context.match.status !== 'LIVE' && !isPostClosure) {
      throw new ConflictException(
        `Events cannot be voided when match status is "${context.match.status}"`,
      );
    }

    if (isPostClosure) {
      const memberRole = await this.repository.getOrganizationMemberRole(
        organizationId,
        userId,
      );
      if (!hasRole(memberRole, 'organizer')) {
        throw new ForbiddenException(
          'Only organizers can void events after match closure',
        );
      }
      if (!reason || reason.trim().length < 5) {
        throw new BadRequestException(
          'A reason of at least 5 characters is required for post-closure event voiding',
        );
      }
    }

    const result = await this.repository.voidEvent(
      context,
      eventId,
      isPostClosure ? { actorUserId: userId, reason: reason!.trim() } : undefined,
    );
    if (!result) {
      throw new NotFoundException('Active match event not found');
    }

    await this.realtimeService.publish({
      type: 'match.event_voided',
      tournamentId: result.match.tournamentId,
      matchId: result.match.id,
      status: result.match.status,
      homeScore: result.match.homeScore,
      awayScore: result.match.awayScore,
      eventId,
      updatedAt: result.match.updatedAt.toISOString(),
    });

    return toMatchDto(result.match);
  }

  async disputeMatch(
    matchId: string,
    organizationId: string,
    userId: string,
    input: DisputeMatchInput,
  ): Promise<MatchDto> {
    const context = await this.requireMatchInOrganization(
      matchId,
      organizationId,
    );

    if (context.match.status !== 'FINISHED') {
      throw new ConflictException(
        `Only FINISHED matches can be disputed (current status: "${context.match.status}")`,
      );
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    if (!hasRole(memberRole, 'organizer')) {
      const isParticipantCaptain =
        hasRole(memberRole, 'captain') &&
        (await this.repository.isUserCaptainOfMatchTeam(context.match, userId));
      if (!isParticipantCaptain) {
        throw new ForbiddenException(
          'Only organizers or a participating team captain can dispute a finished match',
        );
      }
    }

    const disputed = await this.repository.disputeMatch(
      context,
      userId,
      input.reason,
    );
    await this.realtimeService.publish({
      type: 'match.disputed',
      tournamentId: disputed.tournamentId,
      matchId: disputed.id,
      status: disputed.status,
      homeScore: disputed.homeScore,
      awayScore: disputed.awayScore,
      updatedAt: disputed.updatedAt.toISOString(),
    });
    return toMatchDto(disputed);
  }

  async correctMatch(
    matchId: string,
    organizationId: string,
    userId: string,
    input: CorrectMatchInput,
  ): Promise<MatchDto> {
    const context = await this.requireMatchInOrganization(
      matchId,
      organizationId,
    );

    if (
      context.match.status !== 'FINISHED' &&
      context.match.status !== 'DISPUTED'
    ) {
      throw new ConflictException(
        'Post-closure corrections are only allowed on FINISHED or DISPUTED matches',
      );
    }

    if (
      input.winnerTeamId &&
      input.winnerTeamId !== context.match.homeTeamId &&
      input.winnerTeamId !== context.match.awayTeamId
    ) {
      throw new BadRequestException(
        'winnerTeamId must be either homeTeamId or awayTeamId',
      );
    }

    let resolvedWinner: string | null = null;
    if (input.homeScore > input.awayScore) {
      resolvedWinner = context.match.homeTeamId;
    } else if (input.awayScore > input.homeScore) {
      resolvedWinner = context.match.awayTeamId;
    } else if (input.winnerTeamId) {
      resolvedWinner = input.winnerTeamId;
    } else if (
      context.tournamentFormat === 'KNOCKOUT' &&
      input.status === 'FINISHED'
    ) {
      throw new BadRequestException(
        'Knockout match draw correction requires an explicit winnerTeamId',
      );
    }

    const corrected = await this.repository.correctMatchPostClosure(
      context,
      userId,
      input,
      resolvedWinner,
    );

    if (corrected.status === 'FINISHED') {
      await this.fanEngagementService?.scoreMatchPredictions(
        corrected.id,
        corrected.homeScore,
        corrected.awayScore,
      );
    }

    await this.jobsService.send(
      JOB_QUEUES.REVALIDATE_CACHE,
      {
        tournamentSlug: context.tournamentSlug,
        tournamentId: context.match.tournamentId,
        matchId: context.match.id,
      },
      { singletonKey: `revalidate:tournament:${context.tournamentSlug}` },
    );

    await this.realtimeService.publish({
      type: 'match.corrected',
      tournamentId: corrected.tournamentId,
      matchId: corrected.id,
      status: corrected.status,
      homeScore: corrected.homeScore,
      awayScore: corrected.awayScore,
      updatedAt: corrected.updatedAt.toISOString(),
    });

    return toMatchDto(corrected);
  }

  async listAuditLogs(
    matchId: string,
    organizationId: string,
  ): Promise<AuditLogDto[]> {
    await this.requireMatchInOrganization(matchId, organizationId);
    const logs = await this.repository.listAuditLogsForMatch(matchId);
    return logs.map(toAuditLogDto);
  }

  async finishMatch(
    matchId: string,
    organizationId: string,
    userId: string,
    input: FinishMatchInput,
  ): Promise<FinishMatchResponseDto> {
    const context = await this.requireOfficiatingAccess(
      matchId,
      organizationId,
      userId,
    );

    if (context.match.status !== 'LIVE') {
      throw new ConflictException(
        `Match cannot be finished from status "${context.match.status}"`,
      );
    }

    if (
      input.winnerTeamId &&
      input.winnerTeamId !== context.match.homeTeamId &&
      input.winnerTeamId !== context.match.awayTeamId
    ) {
      throw new BadRequestException(
        'winnerTeamId must be either homeTeamId or awayTeamId',
      );
    }

    const drawDisallowed =
      context.tournamentFormat === 'KNOCKOUT' ||
      context.rulesConfig?.allowDraw === false;

    if (
      drawDisallowed &&
      context.match.homeScore === context.match.awayScore &&
      !input.winnerTeamId
    ) {
      throw new BadRequestException(
        'A match that cannot end in a draw requires an explicit winnerTeamId',
      );
    }

    const result = await this.repository.finishMatch(
      context,
      userId,
      input.winnerTeamId,
    );

    await this.fanEngagementService?.scoreMatchPredictions(
      result.match.id,
      result.match.homeScore,
      result.match.awayScore,
    );

    // Enqueue cache revalidation + automatic disciplinary evaluation outside transaction
    const participants = await this.repository.findMatchParticipants(
      result.match,
    );
    await Promise.all([
      this.jobsService.send(
        JOB_QUEUES.REVALIDATE_CACHE,
        {
          tournamentSlug: context.tournamentSlug,
          tournamentId: context.match.tournamentId,
          matchId: context.match.id,
        },
        { singletonKey: `revalidate:tournament:${context.tournamentSlug}` },
      ),
      this.jobsService.send(
        JOB_QUEUES.EVALUATE_DISCIPLINE,
        {
          matchId: context.match.id,
        },
        { singletonKey: `discipline:match:${context.match.id}` },
      ),
      this.jobsService.send(
        JOB_QUEUES.GENERATE_MATCH_RECAP,
        {
          matchId: context.match.id,
        },
        { singletonKey: `ai:recap:${context.match.id}` },
      ),
      this.jobsService.send(
        JOB_QUEUES.DISPATCH_NOTIFICATION,
        {
          eventType: 'MATCH_FINISHED',
          tournamentId: result.match.tournamentId,
          tournamentSlug: context.tournamentSlug,
          tournamentName: context.tournamentName,
          matchId: result.match.id,
          homeTeamName: participants.homeTeam?.name ?? null,
          awayTeamName: participants.awayTeam?.name ?? null,
          homeScore: result.match.homeScore,
          awayScore: result.match.awayScore,
        },
        { singletonKey: `notify:finish:${result.match.id}` },
      ),
    ]);

    await this.realtimeService.publish({
      type: 'match.finished',
      tournamentId: result.match.tournamentId,
      matchId: result.match.id,
      status: result.match.status,
      homeScore: result.match.homeScore,
      awayScore: result.match.awayScore,
      updatedAt: result.match.updatedAt.toISOString(),
    });

    return {
      match: toMatchDto(result.match),
      promotedToMatchId: result.promotedToMatchId,
      homeEloDelta: result.homeEloDelta,
      awayEloDelta: result.awayEloDelta,
    };
  }

  async requireMatchInOrganization(
    matchId: string,
    organizationId: string,
  ): Promise<MatchContext> {
    const context = await this.repository.findMatchContext(matchId);
    if (!context || context.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }
    return context;
  }

  async requireOfficiatingAccess(
    matchId: string,
    organizationId: string,
    userId: string,
  ): Promise<MatchContext> {
    const context = await this.requireMatchInOrganization(
      matchId,
      organizationId,
    );
    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );

    if (hasRole(memberRole, 'organizer')) {
      return context;
    }

    if (
      hasRole(memberRole, 'referee') &&
      (!context.match.refereeUserId || context.match.refereeUserId === userId)
    ) {
      return context;
    }

    throw new ForbiddenException(
      'Only organizers or the assigned match referee can officiate this match',
    );
  }
}
