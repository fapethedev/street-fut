import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  /**
   * CRITICAL: Restrict Drizzle Kit strictly to the `public` schema so it never
   * introspects, modifies or drops tables owned by `pg-boss` in the `pgboss` schema.
   */
  schemaFilter: ['public'],
  dbCredentials: {
    url:
      process.env.DATABASE_DIRECT_URL ||
      process.env.DATABASE_URL ||
      'postgresql://postgres:postgres@localhost:5432/street_fut',
  },
  strict: true,
  verbose: true,
});
