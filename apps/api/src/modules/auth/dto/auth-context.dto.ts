import { ApiProperty } from '@nestjs/swagger';
import { LOCALES, type AppLocale } from '@street-fut/shared';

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
}

export class AuthContextResponseDto {
  @ApiProperty({ type: () => AuthContextUserDto })
  user: AuthContextUserDto;

  @ApiProperty({ type: () => AuthContextSessionDto })
  session: AuthContextSessionDto;

  @ApiProperty({ enum: LOCALES, example: 'fr' })
  locale: AppLocale;
}

export class RoleCheckResponseDto {
  @ApiProperty({ example: true })
  authorized: boolean;

  @ApiProperty({ example: 'admin' })
  scope: string;
}
