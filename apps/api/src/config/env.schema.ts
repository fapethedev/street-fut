import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/street_fut'),
  DATABASE_DIRECT_URL: z.string().optional(),
  PG_SSL: z.enum(['auto', 'true', 'false']).default('auto'),
  PG_SSL_REJECT_UNAUTHORIZED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters long')
    .default('dev-only-change-me-32-chars-minimum-secret-key'),
  BETTER_AUTH_URL: z.url().default('http://localhost:3000'),
  WEB_APP_URL: z.url().default('http://localhost:3000'),
  TRUSTED_ORIGINS: z.string().optional(),
  EMAIL_DRIVER: z.enum(['auto', 'smtp', 'resend']).default('auto'),
  EMAIL_FROM: z.string().optional(),
  EMAIL_REPLY_TO: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  RESEND_API_URL: z.url().default('https://api.resend.com/emails'),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  SMTP_FROM: z.string().min(1).default('no-reply@street-fut.local'),
  REVALIDATE_SECRET: z
    .string()
    .min(16)
    .default('dev-only-revalidate-secret-key'),
  PGBOSS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  PGBOSS_MODE: z.enum(['auto', 'worker', 'serverless']).default('auto'),
  CRON_SECRET: z.string().optional(),
  REALTIME_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  THROTTLE_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().min(1).max(10_000).default(180),
  ENABLE_API_DOCS: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  STORAGE_DRIVER: z.enum(['postgres', 's3', 'vercel-blob']).default('postgres'),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  VERCEL_BLOB_ACCESS: z.enum(['public', 'private']).default('public'),
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  TICKET_SIGNING_PRIVATE_KEY: z.string().optional(),
  TICKET_SIGNING_PUBLIC_KEY: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:no-reply@street-fut.local'),
  AI_PROVIDER: z
    .enum(['deterministic', 'gemini', 'openai', 'ollama'])
    .default('deterministic'),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  AI_EMBEDDING_MODEL: z.string().optional(),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  OBSERVE_APP_KEY: z.string().optional(),
  OBSERVE_APP_SECRET: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;
