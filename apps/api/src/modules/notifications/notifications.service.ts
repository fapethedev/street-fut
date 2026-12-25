import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  JOB_QUEUES,
  type CreateNotificationChannelInput,
  type NotificationEventType,
  type SavePushSubscriptionInput,
  type UpdateNotificationChannelInput,
} from '@street-fut/shared';
import type { AppEnv } from '../../config/env.schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import type {
  NotificationChannelDto,
  NotificationDeliveryDto,
  PushConfigDto,
} from './dto/notification.dto.js';
import { assertSafeWebhookUrl } from './notification-formatters.js';
import {
  NotificationsRepository,
  type NotificationChannelRow,
  type NotificationDeliveryRow,
} from './notifications.repository.js';

function toChannelDto(row: NotificationChannelRow): NotificationChannelDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    tournamentId: row.tournamentId,
    name: row.name,
    type: row.type,
    webhookUrl: row.webhookUrl,
    hasSigningSecret: Boolean(row.signingSecret),
    telegramChatId: row.telegramChatId,
    whatsappPhoneNumberId: row.whatsappPhoneNumberId,
    locale: row.locale,
    events: row.events as NotificationEventType[],
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDeliveryDto(row: NotificationDeliveryRow): NotificationDeliveryDto {
  return {
    id: row.id,
    channelId: row.channelId,
    subscriptionId: row.subscriptionId,
    tournamentId: row.tournamentId,
    eventType: row.eventType,
    status: row.status,
    attempts: row.attempts,
    httpStatus: row.httpStatus,
    errorMessage: row.errorMessage,
    deliveredAt: row.deliveredAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly repository: NotificationsRepository,
    private readonly jobsService: JobsService,
  ) {}

  getPushConfig(): PushConfigDto {
    const publicKey = this.config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = this.config.get('VAPID_PRIVATE_KEY', { infer: true });
    if (publicKey && privateKey) {
      return { enabled: true, publicKey };
    }
    return { enabled: false, publicKey: null };
  }

  async savePushSubscription(
    input: SavePushSubscriptionInput,
    userId: string | null,
  ): Promise<{ subscribed: true }> {
    let organizationId: string | null = null;
    if (input.tournamentId) {
      const tour = await this.repository.findTournament(input.tournamentId);
      if (!tour) {
        throw new NotFoundException('Tournament not found');
      }
      organizationId = tour.organizationId;
    }
    await this.repository.upsertPushSubscription(input, organizationId, userId);
    return { subscribed: true };
  }

  async removePushSubscription(
    endpoint: string,
  ): Promise<{ unsubscribed: true }> {
    await this.repository.deletePushSubscriptionByEndpoint(endpoint);
    return { unsubscribed: true };
  }

  async listChannels(
    tournamentId: string,
    organizationId: string,
  ): Promise<NotificationChannelDto[]> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listChannelsForTournament(
      tournamentId,
      organizationId,
      false,
    );
    return rows.map(toChannelDto);
  }

  async createChannel(
    tournamentId: string,
    organizationId: string,
    input: CreateNotificationChannelInput,
  ): Promise<NotificationChannelDto> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const isProd = this.config.get('NODE_ENV', { infer: true }) === 'production';
    try {
      assertSafeWebhookUrl(input.webhookUrl, isProd);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid webhook URL',
      );
    }

    const created = await this.repository.createChannel(
      organizationId,
      tournamentId,
      input,
    );
    return toChannelDto(created);
  }

  async updateChannel(
    id: string,
    organizationId: string,
    input: UpdateNotificationChannelInput,
  ): Promise<NotificationChannelDto> {
    const existing = await this.repository.findChannelById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Notification channel not found');
    }
    if (input.webhookUrl) {
      const isProd =
        this.config.get('NODE_ENV', { infer: true }) === 'production';
      try {
        assertSafeWebhookUrl(input.webhookUrl, isProd);
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Invalid webhook URL',
        );
      }
    }
    const updated = await this.repository.updateChannel(id, input);
    if (!updated) {
      throw new NotFoundException('Notification channel not found');
    }
    return toChannelDto(updated);
  }

  async deleteChannel(
    id: string,
    organizationId: string,
  ): Promise<{ deleted: true }> {
    const existing = await this.repository.findChannelById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Notification channel not found');
    }
    await this.repository.deleteChannel(id);
    return { deleted: true };
  }

  async sendTest(
    id: string,
    organizationId: string,
  ): Promise<{ queued: true }> {
    const existing = await this.repository.findChannelById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Notification channel not found');
    }
    const tour = existing.tournamentId
      ? await this.repository.findTournament(existing.tournamentId)
      : null;
    if (!tour) {
      throw new BadRequestException(
        'Test notifications require a tournament-scoped channel',
      );
    }
    await this.jobsService.send(JOB_QUEUES.DISPATCH_NOTIFICATION, {
      eventType: 'MATCH_STARTED',
      tournamentId: tour.id,
      tournamentSlug: tour.slug,
      tournamentName: tour.name,
      channelId: existing.id,
      isTest: true,
    });
    return { queued: true };
  }

  async listDeliveries(
    tournamentId: string,
    organizationId: string,
  ): Promise<NotificationDeliveryDto[]> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listDeliveries(tournamentId);
    return rows.map(toDeliveryDto);
  }
}
