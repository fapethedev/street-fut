import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  LOCALES,
  NOTIFICATION_CHANNEL_TYPES,
  NOTIFICATION_DELIVERY_STATUSES,
  NOTIFICATION_EVENT_TYPES,
  type AppLocale,
  type NotificationChannelType,
  type NotificationDeliveryStatus,
  type NotificationEventType,
} from '@street-fut/shared';

export class PushConfigDto {
  @ApiProperty()
  enabled!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  publicKey!: string | null;
}

export class NotificationChannelDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  organizationId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  tournamentId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: NOTIFICATION_CHANNEL_TYPES })
  type!: NotificationChannelType;

  @ApiProperty()
  webhookUrl!: string;

  @ApiProperty()
  hasSigningSecret!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  telegramChatId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  whatsappPhoneNumberId!: string | null;

  @ApiProperty({ enum: LOCALES })
  locale!: AppLocale;

  @ApiProperty({ enum: NOTIFICATION_EVENT_TYPES, isArray: true })
  events!: NotificationEventType[];

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class NotificationDeliveryDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  channelId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  subscriptionId!: string | null;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty({ enum: NOTIFICATION_EVENT_TYPES })
  eventType!: NotificationEventType;

  @ApiProperty({ enum: NOTIFICATION_DELIVERY_STATUSES })
  status!: NotificationDeliveryStatus;

  @ApiProperty()
  attempts!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  httpStatus!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  errorMessage!: string | null;

  @ApiProperty()
  deliveredAt!: string;
}
