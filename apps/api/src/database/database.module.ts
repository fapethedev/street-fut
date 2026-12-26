import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { AppEnv } from '../config/env.schema.js';
import { DRIZZLE_DB, PG_POOL } from './database.constants.js';
import { buildPgPoolConfig } from './pg-connection.util.js';
import * as schema from './schema/index.js';

export type Database = NodePgDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => {
        const pool = new Pool(
          buildPgPoolConfig(config.get('DATABASE_URL', { infer: true }), {
            max: 20,
            idleTimeoutMillis: 30_000,
            connectionTimeoutMillis: 10_000,
            sslMode: config.get('PG_SSL', { infer: true }),
            sslRejectUnauthorized: config.get('PG_SSL_REJECT_UNAUTHORIZED', {
              infer: true,
            }),
          }),
        );
        return pool;
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
  ],
  exports: [PG_POOL, DRIZZLE_DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    this.logger.log('Closing PostgreSQL connection pool');
    await this.pool.end();
  }
}
