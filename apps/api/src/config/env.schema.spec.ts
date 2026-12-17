import { describe, expect, it } from 'vitest';
import { envSchema } from './env.schema.js';

describe('envSchema', () => {
  it('applies safe development defaults', () => {
    const parsed = envSchema.parse({});
    expect(parsed.PORT).toBe(4000);
    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PGBOSS_ENABLED).toBe(true);
    expect(parsed.BETTER_AUTH_URL).toBe('http://localhost:3000');
  });

  it('rejects secrets shorter than 32 characters', () => {
    const result = envSchema.safeParse({ BETTER_AUTH_SECRET: 'short' });
    expect(result.success).toBe(false);
  });

  it('coerces PORT and PGBOSS_ENABLED cleanly', () => {
    const parsed = envSchema.parse({
      PORT: '4500',
      PGBOSS_ENABLED: 'false',
    });
    expect(parsed.PORT).toBe(4500);
    expect(parsed.PGBOSS_ENABLED).toBe(false);
  });
});
