import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  JOB_QUEUES,
  type CreateTournamentInput,
  type GenerateScheduleInput,
  type ListTournamentsQuery,
  type UpdateTournamentInput,
} from '@street-fut/shared';
import { JobsService } from '../jobs/jobs.service.js';
import type {
  GeneratedMatchSummaryDto,
  GenerateScheduleResponseDto,
  PaginatedTournamentsDto,
  TournamentDetailDto,
  TournamentDto,
} from './dto/tournament.dto.js';
import { generateKnockoutBracket } from './scheduling/knockout-bracket.js';
import { generateRoundRobinSchedule } from './scheduling/round-robin.js';
import {
  TournamentsRepository,
  type MatchRow,
  type TournamentRow,
} from './tournaments.repository.js';

function toTournamentDto(row: TournamentRow): TournamentDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seasonId: row.seasonId,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sportOrGame: row.sportOrGame,
    sportCategory: row.sportCategory,
    sportVariant: row.sportVariant,
    rulesConfig: row.rulesConfig,
    format: row.format,
    status: row.status,
    defaultLocale: row.defaultLocale,
    isDoubleRoundRobin: row.isDoubleRoundRobin,
    pointsWin: row.pointsWin,
    pointsDraw: row.pointsDraw,
    pointsLoss: row.pointsLoss,
    eloKFactor: row.eloKFactor,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toGeneratedMatchDto(row: MatchRow): GeneratedMatchSummaryDto {
  return {
    id: row.id,
    round: row.round,
    leg: row.leg,
    bracketSlot: row.bracketSlot,
    homeTeamId: row.homeTeamId,
    awayTeamId: row.awayTeamId,
    nextMatchId: row.nextMatchId,
    nextMatchSlot:
      row.nextMatchSlot === 'HOME' || row.nextMatchSlot === 'AWAY'
        ? row.nextMatchSlot
        : null,
    status: row.status,
  };
}

@Injectable()
export class TournamentsService {
  constructor(
    private readonly repository: TournamentsRepository,
    @Optional() private readonly jobsService?: JobsService,
  ) {}

  private async triggerCacheRevalidation(
    tournamentId: string,
    tournamentSlug: string,
  ): Promise<void> {
    if (!this.jobsService) return;
    await this.jobsService
      .send(JOB_QUEUES.REVALIDATE_CACHE, {
        tournamentId,
        tournamentSlug,
      })
      .catch(() => undefined);
  }

  async list(query: ListTournamentsQuery): Promise<PaginatedTournamentsDto> {
    const { items, total } = await this.repository.list(query);
    return {
      items: items.map(toTournamentDto),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  async getBySlug(slug: string): Promise<TournamentDetailDto> {
    const found = await this.repository.findBySlugWithCounts(slug);
    if (!found) {
      throw new NotFoundException(`Tournament "${slug}" not found`);
    }

    const dto = toTournamentDto(found.tournament);
    return Object.assign(dto, {
      teamsCount: found.teamsCount,
      matchesCount: found.matchesCount,
    });
  }

  async create(
    organizationId: string,
    input: CreateTournamentInput,
  ): Promise<TournamentDto> {
    const created = await this.repository.create(organizationId, input);
    await this.triggerCacheRevalidation(created.id, created.slug);
    return toTournamentDto(created);
  }

  async update(
    id: string,
    organizationId: string,
    input: UpdateTournamentInput,
  ): Promise<TournamentDto> {
    const updated = await this.repository.updateForOrganization(
      id,
      organizationId,
      input,
    );
    if (!updated) {
      throw new NotFoundException('Tournament not found');
    }
    await this.triggerCacheRevalidation(updated.id, updated.slug);
    return toTournamentDto(updated);
  }

  async remove(id: string, organizationId: string): Promise<void> {
    const deleted = await this.repository.deleteForOrganization(
      id,
      organizationId,
    );
    if (!deleted) {
      throw new NotFoundException('Tournament not found');
    }
  }

  async generateSchedule(
    tournamentId: string,
    organizationId: string,
    input: GenerateScheduleInput,
  ): Promise<GenerateScheduleResponseDto> {
    const tournament = await this.repository.findByIdForOrganization(
      tournamentId,
      organizationId,
    );
    if (!tournament) {
      throw new NotFoundException('Tournament not found');
    }

    const scheduleState =
      await this.repository.getMatchScheduleState(tournamentId);
    if (scheduleState.nonScheduled > 0) {
      throw new ConflictException(
        'Cannot regenerate schedule when LIVE, FINISHED or DISPUTED matches exist',
      );
    }
    if (scheduleState.total > 0 && !input.replaceScheduled) {
      throw new ConflictException(
        'Schedule already exists; set replaceScheduled=true to replace scheduled matches',
      );
    }

    const registeredTeams =
      await this.repository.listTeamsForSchedule(tournamentId);
    if (registeredTeams.length < 2) {
      throw new BadRequestException(
        'At least 2 registered teams are required to generate a schedule',
      );
    }

    let createdMatches: MatchRow[];
    if (tournament.format === 'LEAGUE') {
      const rrSchedule = generateRoundRobinSchedule(
        registeredTeams.map((t) => t.id),
        { doubleRoundRobin: tournament.isDoubleRoundRobin },
      );
      createdMatches = await this.repository.persistRoundRobinSchedule(
        tournamentId,
        rrSchedule,
        input.replaceScheduled,
      );
    } else {
      const bracket = generateKnockoutBracket(registeredTeams);
      createdMatches = await this.repository.persistKnockoutSchedule(
        tournamentId,
        bracket,
        input.replaceScheduled,
      );
    }

    await Promise.all([
      this.triggerCacheRevalidation(tournament.id, tournament.slug),
      this.jobsService?.send(
        JOB_QUEUES.DISPATCH_NOTIFICATION,
        {
          eventType: 'SCHEDULE_PUBLISHED',
          tournamentId: tournament.id,
          tournamentSlug: tournament.slug,
          tournamentName: tournament.name,
          matchesCount: createdMatches.length,
        },
        {
          singletonKey: `notify:schedule:${tournament.id}:${createdMatches.length}`,
        },
      ),
    ]);

    return {
      tournamentId,
      format: tournament.format,
      matchesCreated: createdMatches.length,
      matches: createdMatches.map(toGeneratedMatchDto),
    };
  }
}
