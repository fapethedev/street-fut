import { Inject, Injectable } from '@nestjs/common';
import { count, eq, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  matches,
  mediaAssets,
  organization,
  tournaments,
  user,
} from '../../database/schema/index.js';
import type { AdminOverviewDto, AdminQueueStatDto } from './dto/admin.dto.js';

@Injectable()
export class AdminService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async getOverview(): Promise<AdminOverviewDto> {
    const [
      [orgsRow],
      [usersRow],
      [tournamentsRow],
      [matchesRow],
      [liveMatchesRow],
      [mediaRow],
    ] = await Promise.all([
      this.db.select({ value: count() }).from(organization),
      this.db.select({ value: count() }).from(user),
      this.db.select({ value: count() }).from(tournaments),
      this.db.select({ value: count() }).from(matches),
      this.db
        .select({ value: count() })
        .from(matches)
        .where(eq(matches.status, 'LIVE')),
      this.db.select({ value: count() }).from(mediaAssets),
    ]);

    let jobQueues: AdminQueueStatDto[] = [];
    try {
      const queueRes = await this.db.execute(sql`
        SELECT name, state::text AS state, COUNT(*)::int AS count
        FROM pgboss.job
        GROUP BY name, state
        ORDER BY name ASC, state ASC
      `);
      jobQueues = (
        queueRes.rows as Array<{
          name: string;
          state: string;
          count: number | string;
        }>
      ).map((row) => ({
        name: String(row.name),
        state: String(row.state),
        count: Number(row.count),
      }));
    } catch {
      // pgboss schema may not be initialized in unit/minimal test runs
      jobQueues = [];
    }

    return {
      organizationsCount: Number(orgsRow?.value ?? 0),
      usersCount: Number(usersRow?.value ?? 0),
      tournamentsCount: Number(tournamentsRow?.value ?? 0),
      matchesCount: Number(matchesRow?.value ?? 0),
      liveMatchesCount: Number(liveMatchesRow?.value ?? 0),
      mediaAssetsCount: Number(mediaRow?.value ?? 0),
      jobQueues,
    };
  }
}
