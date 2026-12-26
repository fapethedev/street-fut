import { AsyncLocalStorage } from 'node:async_hooks';
import {
  createApiClient,
  type ApiKeyScope,
  type AppLocale,
} from '@street-fut/shared';
import type { ToolExtraArguments } from 'xmcp';

export interface McpAuthContext {
  apiKey: string;
  keyId: string;
  userId: string;
  organizationId: string;
  orgRole: string;
  scope: ApiKeyScope;
}

const mcpContextStorage = new AsyncLocalStorage<McpAuthContext>();

export function getApiBaseUrl(): string {
  return (
    process.env.API_INTERNAL_URL?.replace(/\/$/, '') || 'http://localhost:4000'
  );
}

export function extractApiKeyFromHeaders(
  headers: Record<string, string | string[] | undefined> | undefined,
): string | null {
  if (!headers) return null;
  const rawXKey = headers['x-api-key'] ?? headers['X-API-Key'];
  const xKey = Array.isArray(rawXKey) ? rawXKey[0] : rawXKey;
  if (typeof xKey === 'string' && xKey.trim().length > 0) {
    return xKey.trim();
  }

  const rawAuth = headers.authorization ?? headers.Authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return null;
}

export async function verifyApiKeyWithApi(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<McpAuthContext | null> {
  if (!apiKey || apiKey.trim().length < 10) return null;

  const res = await fetchImpl(
    `${getApiBaseUrl()}/api/auth-context/verify-api-key`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    },
  );

  if (!res.ok) return null;
  const data = (await res.json()) as {
    valid: boolean;
    keyId: string | null;
    userId: string | null;
    organizationId: string | null;
    orgRole: string | null;
    scope: ApiKeyScope | null;
  };

  if (
    !data.valid ||
    !data.keyId ||
    !data.userId ||
    !data.organizationId ||
    !data.orgRole ||
    !data.scope
  ) {
    return null;
  }

  return {
    apiKey: apiKey.trim(),
    keyId: data.keyId,
    userId: data.userId,
    organizationId: data.organizationId,
    orgRole: data.orgRole,
    scope: data.scope,
  };
}

export function runWithMcpContext<T>(ctx: McpAuthContext, fn: () => T): T {
  return mcpContextStorage.run(ctx, fn);
}

export function getActiveMcpContext(): McpAuthContext | undefined {
  return mcpContextStorage.getStore();
}

export async function resolveMcpContext(
  extra?: Partial<ToolExtraArguments>,
  fetchImpl: typeof fetch = fetch,
): Promise<McpAuthContext> {
  const stored = getActiveMcpContext();
  if (stored) return stored;

  const fromHeaders = extractApiKeyFromHeaders(extra?.requestInfo?.headers);
  const rawKey = fromHeaders ?? process.env.STREET_FUT_API_KEY?.trim() ?? null;
  if (!rawKey) {
    throw new Error(
      'Unauthorized: provide a valid Better Auth API key via x-api-key header or STREET_FUT_API_KEY env var.',
    );
  }

  const verified = await verifyApiKeyWithApi(rawKey, fetchImpl);
  if (!verified) {
    throw new Error('Unauthorized: invalid, expired, or revoked API key.');
  }
  return verified;
}

export function requireOrganizerScope(ctx: McpAuthContext): void {
  if (ctx.scope !== 'organizer') {
    throw new Error(
      'Forbidden: this tool requires an organizer-scoped API key (commentator/read keys are strictly read-only).',
    );
  }
}

export function createMcpApiClient(
  ctx: McpAuthContext,
  locale: AppLocale = 'fr',
) {
  return createApiClient({
    baseUrl: getApiBaseUrl(),
    locale,
    headers: {
      'x-api-key': ctx.apiKey,
    },
  });
}

export function formatToolJson(payload: unknown): string {
  return JSON.stringify(payload, null, 2);
}
