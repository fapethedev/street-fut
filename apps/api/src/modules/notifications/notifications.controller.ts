import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createNotificationChannelSchema,
  savePushSubscriptionSchema,
  unsubscribePushSchema,
  updateNotificationChannelSchema,
  uuidParamSchema,
  type CreateNotificationChannelInput,
  type SavePushSubscriptionInput,
  type UnsubscribePushInput,
  type UpdateNotificationChannelInput,
} from '@street-fut/shared';
import {
  AllowAnonymous,
  OptionalAuth,
  OrgRoles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { API_PREFIX } from '../../common/constants.js';
import { requireActiveOrganizationId } from '../auth/session.util.js';
import {
  NotificationChannelDto,
  NotificationDeliveryDto,
  PushConfigDto,
} from './dto/notification.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('notifications')
@Controller(API_PREFIX)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('notifications/push-config')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'getPushConfig',
    summary: 'Return Web Push VAPID public key when configured',
  })
  @ApiOkResponse({ type: PushConfigDto })
  getPushConfig(): PushConfigDto {
    return this.notificationsService.getPushConfig();
  }

  @Post('notifications/push-subscriptions')
  @OptionalAuth()
  @ApiOperation({
    operationId: 'savePushSubscription',
    summary: 'Subscribe a browser Service Worker to tournament Web Push alerts',
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: { subscribed: { type: 'boolean', example: true } },
    },
  })
  async subscribe(
    @Session() session: UserSession | undefined,
    @Body({ schema: savePushSubscriptionSchema })
    body: SavePushSubscriptionInput,
  ): Promise<{ subscribed: true }> {
    return this.notificationsService.savePushSubscription(
      body,
      session?.user?.id ?? null,
    );
  }

  @Delete('notifications/push-subscriptions')
  @AllowAnonymous()
  @ApiOperation({
    operationId: 'unsubscribePushSubscription',
    summary: 'Remove a Web Push subscription endpoint',
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { unsubscribed: { type: 'boolean', example: true } },
    },
  })
  async unsubscribe(
    @Body({ schema: unsubscribePushSchema }) body: UnsubscribePushInput,
  ): Promise<{ unsubscribed: true }> {
    return this.notificationsService.removePushSubscription(body.endpoint);
  }

  @Get('tournaments/:tournamentId/notification-channels')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listNotificationChannels',
    summary: 'List webhook notification channels for a tournament',
  })
  @ApiOkResponse({ type: NotificationChannelDto, isArray: true })
  async listChannels(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<NotificationChannelDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.listChannels(tournamentId, organizationId);
  }

  @Post('tournaments/:tournamentId/notification-channels')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'createNotificationChannel',
    summary:
      'Create a Discord, Telegram, WhatsApp, or HMAC custom webhook channel',
  })
  @ApiCreatedResponse({ type: NotificationChannelDto })
  async createChannel(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
    @Body({ schema: createNotificationChannelSchema })
    body: CreateNotificationChannelInput,
  ): Promise<NotificationChannelDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.createChannel(
      tournamentId,
      organizationId,
      body,
    );
  }

  @Patch('notification-channels/:id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'updateNotificationChannel',
    summary: 'Update a notification channel',
  })
  @ApiOkResponse({ type: NotificationChannelDto })
  async updateChannel(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
    @Body({ schema: updateNotificationChannelSchema })
    body: UpdateNotificationChannelInput,
  ): Promise<NotificationChannelDto> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.updateChannel(id, organizationId, body);
  }

  @Delete('notification-channels/:id')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'deleteNotificationChannel',
    summary: 'Delete a notification channel',
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { deleted: { type: 'boolean', example: true } },
    },
  })
  async deleteChannel(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<{ deleted: true }> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.deleteChannel(id, organizationId);
  }

  @Post('notification-channels/:id/test')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'testNotificationChannel',
    summary: 'Queue a test notification delivery via pg-boss',
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: { queued: { type: 'boolean', example: true } },
    },
  })
  async sendTest(
    @Session() session: UserSession,
    @Param('id', { schema: uuidParamSchema }) id: string,
  ): Promise<{ queued: true }> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.sendTest(id, organizationId);
  }

  @Get('tournaments/:tournamentId/notification-deliveries')
  @OrgRoles(['organizer'])
  @ApiCookieAuth('better-auth.session_token')
  @ApiOperation({
    operationId: 'listNotificationDeliveries',
    summary: 'List recent notification delivery attempts for a tournament',
  })
  @ApiOkResponse({ type: NotificationDeliveryDto, isArray: true })
  async listDeliveries(
    @Session() session: UserSession,
    @Param('tournamentId', { schema: uuidParamSchema }) tournamentId: string,
  ): Promise<NotificationDeliveryDto[]> {
    const organizationId = requireActiveOrganizationId(session);
    return this.notificationsService.listDeliveries(
      tournamentId,
      organizationId,
    );
  }
}
