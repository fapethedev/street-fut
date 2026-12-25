import { ApiProperty } from '@nestjs/swagger';
import { LOCALES, type AppLocale, type RoleCapabilities } from '@street-fut/shared';

export class AuthContextUserDto {
  @ApiProperty({ example: 'usr_01J...' })
  id: string;

  @ApiProperty({ example: 'referee@street-fut.local' })
  email: string;

  @ApiProperty({ example: 'Alex Martin' })
  name: string;

  @ApiProperty({ example: 'user', nullable: true, type: String })
  role: string | null;
}

export class AuthContextSessionDto {
  @ApiProperty({ example: 'ses_01J...' })
  id: string;

  @ApiProperty({ example: 'org_01J...', nullable: true, type: String })
  activeOrganizationId: string | null;

  @ApiProperty({ example: 'Ligue Urbaine Paris', nullable: true, type: String })
  activeOrganizationName: string | null;

  @ApiProperty({ example: 'ligue-urbaine-paris', nullable: true, type: String })
  activeOrganizationSlug: string | null;

  @ApiProperty({ example: 'organizer', nullable: true, type: String })
  activeOrganizationRole: string | null;
}

export class AuthMembershipDto {
  @ApiProperty({ example: 'org_01J...' })
  organizationId: string;

  @ApiProperty({ example: 'Ligue Urbaine Paris' })
  organizationName: string;

  @ApiProperty({ example: 'ligue-urbaine-paris' })
  organizationSlug: string;

  @ApiProperty({ example: 'organizer' })
  role: string;
}

export class RoleCapabilitiesDto implements RoleCapabilities {
  @ApiProperty({ example: true })
  canManageOrganization: boolean;

  @ApiProperty({ example: true })
  canManageTournaments: boolean;

  @ApiProperty({ example: true })
  canOfficiate: boolean;

  @ApiProperty({ example: false })
  canManageCaptainTeam: boolean;

  @ApiProperty({ example: false })
  canViewPlayerSpace: boolean;

  @ApiProperty({ example: true })
  canCommentate: boolean;

  @ApiProperty({ example: false })
  canAccessAdmin: boolean;
}

export class AuthContextResponseDto {
  @ApiProperty({ type: () => AuthContextUserDto })
  user: AuthContextUserDto;

  @ApiProperty({ type: () => AuthContextSessionDto })
  session: AuthContextSessionDto;

  @ApiProperty({ type: () => [AuthMembershipDto] })
  memberships: AuthMembershipDto[];

  @ApiProperty({ type: () => RoleCapabilitiesDto })
  capabilities: RoleCapabilitiesDto;

  @ApiProperty({ enum: LOCALES, example: 'fr' })
  locale: AppLocale;
}

export class RoleCheckResponseDto {
  @ApiProperty({ example: true })
  authorized: boolean;

  @ApiProperty({ example: 'admin' })
  scope: string;
}
