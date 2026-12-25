import { apiKeyClient } from '@better-auth/api-key/client';
import { organizationAc, organizationRoles } from '@street-fut/shared';
import {
  adminClient,
  magicLinkClient,
  organizationClient,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  /**
   * Same-origin relative path proxied to NestJS via `next.config.ts` rewrites
   * (`/api/:path*` -> `${API_INTERNAL_URL}/api/:path*`).
   */
  basePath: '/api/auth',
  plugins: [
    organizationClient({
      ac: organizationAc,
      roles: organizationRoles,
    }),
    adminClient(),
    magicLinkClient(),
    apiKeyClient(),
  ],
});
