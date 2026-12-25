import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { envSchema } from '../../config/env.schema.js';
import * as schema from '../../database/schema/index.js';
import { createBetterAuth, type BetterAuthInstance } from './auth.config.js';

const env = envSchema.parse(process.env);
const pool = new Pool({ connectionString: env.DATABASE_URL });
const db = drizzle(pool, { schema });

/**
 * Static Better Auth export for CLI tooling (`npx @better-auth/cli`).
 */
export const auth: BetterAuthInstance = createBetterAuth({ db, env });
