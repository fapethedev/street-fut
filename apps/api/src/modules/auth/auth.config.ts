import { apiKey } from '@better-auth/api-key';
import { organizationAc, organizationRoles } from '@street-fut/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins/admin';
import { magicLink } from 'better-auth/plugins/magic-link';
import { organization } from 'better-auth/plugins/organization';
import { resolveRequestLocale } from '../../common/locale.util.js';
import type { AppEnv } from '../../config/env.schema.js';
import type { Database } from '../../database/database.module.js';
import { parseTrustedOrigins } from '../../database/pg-connection.util.js';
import * as schema from '../../database/schema/index.js';
import type { JobsService } from '../jobs/jobs.service.js';

export interface CreateAuthOptions {
  db: Database;
  env: Pick<
    AppEnv,
    | 'NODE_ENV'
    | 'BETTER_AUTH_SECRET'
    | 'BETTER_AUTH_URL'
    | 'WEB_APP_URL'
    | 'PORT'
    | 'TRUSTED_ORIGINS'
  >;
  jobsService?: Pick<JobsService, 'enqueueEmail'>;
}

export interface BetterAuthApiKeyRecord {
  id: string;
  configId: string;
  name: string | null;
  start: string | null;
  prefix: string | null;
  referenceId: string;
  enabled: boolean;
  expiresAt: Date | null;
  lastRequest: Date | null;
  createdAt: Date;
  updatedAt: Date;
  metadata: unknown;
  permissions?: Record<string, string[]> | null;
}

export interface BetterAuthInstance {
  handler: (request: Request) => Promise<Response>;
  api: {
    createApiKey: (input: {
      body: {
        name?: string;
        userId?: string;
        prefix?: string;
        expiresIn?: number | null;
        metadata?: Record<string, unknown>;
        rateLimitEnabled?: boolean;
        rateLimitMax?: number;
        rateLimitTimeWindow?: number;
      };
    }) => Promise<BetterAuthApiKeyRecord & { key: string }>;
    verifyApiKey: (input: {
      body: { key: string };
    }) => Promise<{
      valid: boolean;
      error: { message?: string; code?: string } | null;
      key: BetterAuthApiKeyRecord | null;
    }>;
  };
  [key: string]: unknown;
}

export function createBetterAuth({
  db,
  env,
  jobsService,
}: CreateAuthOptions): BetterAuthInstance {
  const isProd = env.NODE_ENV === 'production';
  const apiLocalOrigin = `http://localhost:${env.PORT}`;

  return betterAuth({
    appName: 'Street-Fut',
    basePath: '/api/auth',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: Array.from(
      new Set([
        env.BETTER_AUTH_URL,
        env.WEB_APP_URL,
        apiLocalOrigin,
        ...parseTrustedOrigins(env.TRUSTED_ORIGINS),
      ]),
    ),
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
    },
    rateLimit: {
      enabled: isProd,
      storage: 'database',
      window: 10,
      max: 100,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      disableCSRFCheck: false,
      useSecureCookies: isProd,
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      },
    },
    plugins: [
      organization({
        ac: organizationAc,
        roles: organizationRoles,
        creatorRole: 'organizer',
        invitationExpiresIn: 60 * 60 * 24 * 7,
        sendInvitationEmail: async (data, request) => {
          if (!jobsService) return;
          const locale = resolveRequestLocale(
            request?.headers?.get('accept-language'),
          );
          const acceptUrl = `${env.WEB_APP_URL}/${locale}/auth/accept-invitation?id=${encodeURIComponent(data.id)}`;
          await jobsService.enqueueEmail(
            {
              template: 'organization-invitation',
              to: data.email,
              locale,
              organizationName: data.organization.name,
              inviterName: data.inviter.user.name,
              role: data.role,
              acceptUrl,
            },
            `org-invite:${data.id}`,
          );
        },
      }),
      admin({
        defaultRole: 'user',
        adminRoles: ['admin'],
      }),
      magicLink({
        expiresIn: 60 * 15,
        sendMagicLink: async ({ email, url, token }, ctx) => {
          if (!jobsService) return;
          const locale = resolveRequestLocale(
            ctx?.headers?.get('accept-language'),
          );
          await jobsService.enqueueEmail(
            {
              template: 'magic-link',
              to: email,
              locale,
              url,
            },
            `magic-link:${token}`,
          );
        },
      }),
      apiKey({
        defaultPrefix: 'sfk_',
        enableMetadata: true,
        enableSessionForAPIKeys: false,
        requireName: true,
        minimumNameLength: 2,
        maximumNameLength: 80,
        rateLimit: {
          enabled: isProd,
          timeWindow: 60 * 60 * 1000,
          maxRequests: 1000,
        },
      }),
    ],
  }) as unknown as BetterAuthInstance;
}
