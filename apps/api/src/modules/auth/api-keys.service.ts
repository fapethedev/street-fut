import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiKeyScope, CreateApiKeyInput } from '@street-fut/shared';
import { AuthService, type UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq } from 'drizzle-orm';
import type { AppEnv } from '../../config/env.schema.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { apikey, member } from '../../database/schema/index.js';
import type { BetterAuthInstance } from './auth.config.js';
import type {
  ApiKeySummaryDto,
  CreateApiKeyResponseDto,
  VerifyApiKeyResponseDto,
} from './dto/api-key.dto.js';
import { getActiveOrganizationId } from './session.util.js';

interface StoredKeyMetadata {
  organizationId?: string;
  scope?: ApiKeyScope;
}

export interface ResolvedOrgAccess {
  organizationId: string;
  userId: string;
  orgRole: string;
  scope: ApiKeyScope;
  viaApiKey: boolean;
}

function parseMetadata(raw: unknown): StoredKeyMetadata {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as StoredKeyMetadata)
        : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as StoredKeyMetadata) : {};
}

function parseRoleTokens(role: string | null | undefined): Set<string> {
  return new Set(
    (role ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

function isOrganizerRole(role: string | null | undefined): boolean {
  const tokens = parseRoleTokens(role);
  return (
    tokens.has('organizer') || tokens.has('owner') || tokens.has('admin')
  );
}

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly authService: AuthService<BetterAuthInstance>,
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private async getMembershipRole(
    userId: string,
    organizationId: string,
  ): Promise<string | null> {
    const [row] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, organizationId),
        ),
      )
      .limit(1);
    return row?.role ?? null;
  }

  async listKeysForUserAndOrg(
    userId: string,
    organizationId: string,
  ): Promise<ApiKeySummaryDto[]> {
    const rows = await this.db
      .select({
        id: apikey.id,
        name: apikey.name,
        start: apikey.start,
        prefix: apikey.prefix,
        enabled: apikey.enabled,
        expiresAt: apikey.expiresAt,
        lastRequest: apikey.lastRequest,
        createdAt: apikey.createdAt,
        metadata: apikey.metadata,
      })
      .from(apikey)
      .where(eq(apikey.referenceId, userId))
      .orderBy(desc(apikey.createdAt));

    const results: ApiKeySummaryDto[] = [];
    for (const row of rows) {
      const meta = parseMetadata(row.metadata);
      if (meta.organizationId !== organizationId) continue;
      results.push({
        id: row.id,
        name: row.name ?? 'MCP Key',
        start: row.start ?? null,
        prefix: row.prefix ?? 'sfk_',
        organizationId,
        scope: meta.scope === 'organizer' ? 'organizer' : 'read',
        enabled: row.enabled ?? true,
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        lastRequest: row.lastRequest ? row.lastRequest.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      });
    }
    return results;
  }

  async createKey(params: {
    userId: string;
    organizationId: string;
    input: CreateApiKeyInput;
  }): Promise<CreateApiKeyResponseDto> {
    const role = await this.getMembershipRole(
      params.userId,
      params.organizationId,
    );
    if (!role) {
      throw new ForbiddenException('Not a member of the active organization');
    }

    const canWriteOrganizer = isOrganizerRole(role);
    const tokens = parseRoleTokens(role);
    if (!canWriteOrganizer && !tokens.has('commentator')) {
      throw new ForbiddenException(
        'Only organizers and commentators can create API keys',
      );
    }

    if (params.input.scope === 'organizer' && !canWriteOrganizer) {
      throw new ForbiddenException(
        'Commentators are strictly limited to read-scoped API keys',
      );
    }

    const isProd = this.config.get('NODE_ENV', { infer: true }) === 'production';
    const expiresInSeconds =
      params.input.expiresInDays && params.input.expiresInDays > 0
        ? params.input.expiresInDays * 86_400
        : null;

    const created = await this.authService.api.createApiKey({
      body: {
        name: params.input.name,
        userId: params.userId,
        prefix: 'sfk_',
        expiresIn: expiresInSeconds,
        metadata: {
          organizationId: params.organizationId,
          scope: params.input.scope,
        },
        rateLimitEnabled: isProd,
        rateLimitMax: 1000,
        rateLimitTimeWindow: 60 * 60 * 1000,
      },
    });

    return {
      id: created.id,
      name: created.name ?? params.input.name,
      start: created.start ?? null,
      prefix: created.prefix ?? 'sfk_',
      organizationId: params.organizationId,
      scope: params.input.scope,
      enabled: created.enabled,
      expiresAt: created.expiresAt
        ? new Date(created.expiresAt).toISOString()
        : null,
      lastRequest: created.lastRequest
        ? new Date(created.lastRequest).toISOString()
        : null,
      createdAt: new Date(created.createdAt).toISOString(),
      key: created.key,
    };
  }

  async revokeKey(
    userId: string,
    organizationId: string,
    keyId: string,
  ): Promise<{ revoked: true }> {
    const [existing] = await this.db
      .select({
        id: apikey.id,
        metadata: apikey.metadata,
      })
      .from(apikey)
      .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('API key not found');
    }

    const meta = parseMetadata(existing.metadata);
    if (meta.organizationId !== organizationId) {
      throw new NotFoundException('API key not found in active organization');
    }

    await this.db
      .delete(apikey)
      .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)));

    return { revoked: true };
  }

  async verifyRawKey(rawKey: string): Promise<VerifyApiKeyResponseDto> {
    if (!rawKey || rawKey.trim().length < 10) {
      return {
        valid: false,
        keyId: null,
        userId: null,
        organizationId: null,
        orgRole: null,
        scope: null,
        reason: 'INVALID_API_KEY',
      };
    }

    const result = await this.authService.api.verifyApiKey({
      body: { key: rawKey.trim() },
    });

    if (!result.valid || !result.key) {
      return {
        valid: false,
        keyId: null,
        userId: null,
        organizationId: null,
        orgRole: null,
        scope: null,
        reason: result.error?.code ?? 'INVALID_API_KEY',
      };
    }

    const meta = parseMetadata(result.key.metadata);
    if (!meta.organizationId) {
      return {
        valid: false,
        keyId: result.key.id,
        userId: result.key.referenceId,
        organizationId: null,
        orgRole: null,
        scope: null,
        reason: 'MISSING_ORGANIZATION_METADATA',
      };
    }

    const orgRole = await this.getMembershipRole(
      result.key.referenceId,
      meta.organizationId,
    );
    if (!orgRole) {
      return {
        valid: false,
        keyId: result.key.id,
        userId: result.key.referenceId,
        organizationId: meta.organizationId,
        orgRole: null,
        scope: null,
        reason: 'MEMBERSHIP_REVOKED',
      };
    }

    const isOrgAdmin = isOrganizerRole(orgRole);
    const tokens = parseRoleTokens(orgRole);
    if (!isOrgAdmin && !tokens.has('commentator')) {
      return {
        valid: false,
        keyId: result.key.id,
        userId: result.key.referenceId,
        organizationId: meta.organizationId,
        orgRole,
        scope: null,
        reason: 'INSUFFICIENT_ROLE',
      };
    }

    const requestedScope: ApiKeyScope =
      meta.scope === 'organizer' ? 'organizer' : 'read';
    const effectiveScope: ApiKeyScope = isOrgAdmin ? requestedScope : 'read';

    return {
      valid: true,
      keyId: result.key.id,
      userId: result.key.referenceId,
      organizationId: meta.organizationId,
      orgRole,
      scope: effectiveScope,
      reason: null,
    };
  }

  extractRawApiKey(headers: {
    xApiKey?: string;
    authorization?: string;
  }): string | null {
    if (headers.xApiKey && headers.xApiKey.trim().length > 0) {
      return headers.xApiKey.trim();
    }
    if (headers.authorization) {
      const match = headers.authorization.match(/^Bearer\s+(.+)$/i);
      if (match?.[1]?.trim()) {
        return match[1].trim();
      }
    }
    return null;
  }

  async resolveOrgAccess(params: {
    session: UserSession | undefined;
    xApiKey?: string;
    authorization?: string;
    allowedRoles: readonly string[];
    requiredScope?: ApiKeyScope;
  }): Promise<ResolvedOrgAccess> {
    const rawKey = this.extractRawApiKey({
      xApiKey: params.xApiKey,
      authorization: params.authorization,
    });

    if (rawKey) {
      const verified = await this.verifyRawKey(rawKey);
      if (!verified.valid || !verified.organizationId || !verified.userId || !verified.orgRole || !verified.scope) {
        throw new UnauthorizedException(
          `Invalid API key (${verified.reason ?? 'INVALID_API_KEY'})`,
        );
      }

      const roleTokens = parseRoleTokens(verified.orgRole);
      const roleAllowed = params.allowedRoles.some((r) => roleTokens.has(r)) ||
        (params.allowedRoles.includes('organizer') && isOrganizerRole(verified.orgRole));
      if (!roleAllowed) {
        throw new ForbiddenException(
          'API key owner does not hold the required organization role',
        );
      }

      if (
        params.requiredScope === 'organizer' &&
        verified.scope !== 'organizer'
      ) {
        throw new ForbiddenException(
          'An organizer-scoped API key is required for this action',
        );
      }

      return {
        organizationId: verified.organizationId,
        userId: verified.userId,
        orgRole: verified.orgRole,
        scope: verified.scope,
        viaApiKey: true,
      };
    }

    if (!params.session?.user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    const organizationId = getActiveOrganizationId(params.session);
    if (!organizationId) {
      throw new ForbiddenException('An active organization is required');
    }

    const orgRole = await this.getMembershipRole(
      params.session.user.id,
      organizationId,
    );
    if (!orgRole) {
      throw new ForbiddenException('Not a member of the active organization');
    }

    const roleTokens = parseRoleTokens(orgRole);
    const roleAllowed = params.allowedRoles.some((r) => roleTokens.has(r)) ||
      (params.allowedRoles.includes('organizer') && isOrganizerRole(orgRole));
    if (!roleAllowed) {
      throw new ForbiddenException(
        `Required organization role: ${params.allowedRoles.join(' or ')}`,
      );
    }

    return {
      organizationId,
      userId: params.session.user.id,
      orgRole,
      scope: isOrganizerRole(orgRole) ? 'organizer' : 'read',
      viaApiKey: false,
    };
  }
}
