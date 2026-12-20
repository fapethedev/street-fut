import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { sql } from 'drizzle-orm';
import { API_PREFIX } from '../../common/constants.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { JobsService } from '../jobs/jobs.service.js';
import { HealthResponseDto, ReadyResponseDto } from './dto/health.dto.js';

@ApiTags('health')
@AllowAnonymous()
@SkipThrottle()
@Controller(API_PREFIX)
export class HealthController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly jobsService: JobsService,
  ) {}

  @Get('health')
  @ApiOperation({
    operationId: 'getHealth',
    summary: 'Liveness probe (does not query external dependencies)',
  })
  @ApiOkResponse({ type: HealthResponseDto })
  getHealth(): HealthResponseDto {
    return {
      status: 'ok',
      service: 'street-fut-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({
    operationId: 'getReadiness',
    summary: 'Readiness probe checking PostgreSQL and pg-boss status',
  })
  @ApiOkResponse({ type: ReadyResponseDto })
  async getReadiness(): Promise<ReadyResponseDto> {
    let database: 'up' | 'down' = 'down';
    try {
      await this.db.execute(sql`SELECT 1`);
      database = 'up';
    } catch {
      database = 'down';
    }

    const pgBoss = this.jobsService.getStatus();
    const status =
      database === 'up' && pgBoss !== 'down' ? 'ok' : 'degraded';

    return {
      status,
      database,
      pgBoss,
      timestamp: new Date().toISOString(),
    };
  }
}
