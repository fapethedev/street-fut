import { ApiProperty } from '@nestjs/swagger';
import { API_KEY_SCOPES, type ApiKeyScope } from '@street-fut/shared';

export class ApiKeySummaryDto {
  @ApiProperty({ example: 'ak_01J...' })
  id: string;

  @ApiProperty({ example: 'Claude Desktop Commentator' })
  name: string;

  @ApiProperty({ example: 'sfk_Ab', nullable: true, type: String })
  start: string | null;

  @ApiProperty({ example: 'sfk_', nullable: true, type: String })
  prefix: string | null;

  @ApiProperty({ example: 'org_01J...' })
  organizationId: string;

  @ApiProperty({ enum: API_KEY_SCOPES, example: 'read' })
  scope: ApiKeyScope;

  @ApiProperty({ example: true })
  enabled: boolean;

  @ApiProperty({ example: null, nullable: true, type: String })
  expiresAt: string | null;

  @ApiProperty({ example: null, nullable: true, type: String })
  lastRequest: string | null;

  @ApiProperty({ example: '2026-12-25T10:00:00.000Z' })
  createdAt: string;
}

export class CreateApiKeyResponseDto extends ApiKeySummaryDto {
  @ApiProperty({
    example: 'sfk_example_shown_only_once',
    description: 'Plaintext API key returned strictly once upon creation',
  })
  key: string;
}

export class VerifyApiKeyResponseDto {
  @ApiProperty({ example: true })
  valid: boolean;

  @ApiProperty({ example: 'ak_01J...', nullable: true, type: String })
  keyId: string | null;

  @ApiProperty({ example: 'usr_01J...', nullable: true, type: String })
  userId: string | null;

  @ApiProperty({ example: 'org_01J...', nullable: true, type: String })
  organizationId: string | null;

  @ApiProperty({ example: 'commentator', nullable: true, type: String })
  orgRole: string | null;

  @ApiProperty({ enum: API_KEY_SCOPES, nullable: true, type: String })
  scope: ApiKeyScope | null;

  @ApiProperty({ example: null, nullable: true, type: String })
  reason: string | null;
}

export class RevokeApiKeyResponseDto {
  @ApiProperty({ example: true })
  revoked: boolean;
}
