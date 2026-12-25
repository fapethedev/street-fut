import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JOB_QUEUES, NOTIFICATION_EVENT_TYPES } from '@street-fut/shared';
import * as webpush from 'web-push';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import {
  assertSafeWebhookUrl,
  buildNotificationText,
  formatChannelRequest,
  type NotificationDispatchEvent,
} from './notification-formatters.js';
import { NotificationsRepository } from './notifications.repository.js';

export const notificationDispatchJobSchema = z.object({
  eventType: z.enum(NOTIFICATION_EVENT_TYPES),
  tournamentId: z.uuid(),
  tournamentSlug: z.string().min(1),
  tournamentName: z.string().min(1),
  matchId: z.uuid().optional(),
  homeTeamName: z.string().nullable().optional(),
  awayTeamName: z.string().nullable().optional(),
  homeScore: z.number().int().optional(),
  awayScore: z.number().int().optional(),
  matchesCount: z.number().int().optional(),
  channelId: z.uuid().optional(),
  isTest: z.boolean().optional(),
});

@Injectable()
export class NotificationDispatchWorker implements OnModuleInit {
  private readonly logger = new Logger(NotificationDispatchWorker.name);
  private vapidConfigured = false;

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    private readonly repository: NotificationsRepository,
    private readonly jobsService: JobsService,
  ) {}

  onModuleInit(): void {
    const publicKey = this.config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = this.config.get('VAPID_PRIVATE_KEY', { infer: true });
    const subject = this.config.get('VAPID_SUBJECT', { infer: true });

    if (publicKey && privateKey) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.vapidConfigured = true;
    }

    this.jobsService.registerWorker<NotificationDispatchEvent>(
      JOB_QUEUES.DISPATCH_NOTIFICATION,
      (payload) => this.process(payload),
    );
  }

  async process(rawPayload: unknown): Promise<void> {
    const event = notificationDispatchJobSchema.parse(rawPayload);
    const tour = await this.repository.findTournament(event.tournamentId);
    if (!tour) {
      this.logger.warn('Tournament missing for notification dispatch', {
        tournamentId: event.tournamentId,
      });
      return;
    }

    const isProd = this.config.get('NODE_ENV', { infer: true }) === 'production';
    const webAppUrl = this.config.get('WEB_APP_URL', { infer: true });

    const channels = event.channelId
      ? [await this.repository.findChannelById(event.channelId)].filter(
          (c): c is NonNullable<typeof c> => Boolean(c),
        )
      : (
          await this.repository.listChannelsForTournament(
            tour.id,
            tour.organizationId,
            true,
          )
        ).filter((c) => c.events.includes(event.eventType));

    for (const channel of channels) {
      let safeUrl: URL;
      try {
        safeUrl = assertSafeWebhookUrl(channel.webhookUrl, isProd);
      } catch (err) {
        await this.repository.recordDelivery({
          channelId: channel.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: 'FAILED',
          errorMessage: err instanceof Error ? err.message : 'Unsafe URL',
        });
        continue;
      }

      const formatted = formatChannelRequest({
        type: channel.type,
        event,
        locale: channel.locale,
        webAppUrl,
        signingSecret: channel.signingSecret,
        telegramChatId: channel.telegramChatId,
        whatsappPhoneNumberId: channel.whatsappPhoneNumberId,
      });

      try {
        const res = await fetch(safeUrl, {
          method: 'POST',
          headers: formatted.headers,
          body: JSON.stringify(formatted.body),
          signal: AbortSignal.timeout(5_000),
        });
        await this.repository.recordDelivery({
          channelId: channel.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: res.ok ? 'SENT' : 'FAILED',
          httpStatus: res.status,
          errorMessage: res.ok ? null : `HTTP ${res.status}`,
          payload: formatted.body,
        });
      } catch (err) {
        await this.repository.recordDelivery({
          channelId: channel.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: 'FAILED',
          errorMessage: err instanceof Error ? err.message : 'Network error',
          payload: formatted.body,
        });
      }
    }

    if (event.isTest || event.channelId) {
      return;
    }

    const subscriptions =
      await this.repository.listPushSubscriptionsForTournament(
        tour.id,
        tour.organizationId,
      );

    for (const sub of subscriptions) {
      const text = buildNotificationText(event, sub.locale);
      const pushPayload = {
        title: text.title,
        body: text.body,
        url: text.path,
        tag: `street-fut-${event.tournamentId}-${event.eventType}`,
      };

      if (!this.vapidConfigured) {
        await this.repository.recordDelivery({
          subscriptionId: sub.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: 'SKIPPED',
          errorMessage: 'VAPID keys not configured (dry-run)',
          payload: pushPayload,
        });
        continue;
      }

      try {
        const result = await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(pushPayload),
        );
        await this.repository.recordDelivery({
          subscriptionId: sub.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: 'SENT',
          httpStatus: result.statusCode,
          payload: pushPayload,
        });
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err && 'statusCode' in err
            ? Number((err as { statusCode: number }).statusCode)
            : null;
        if (statusCode === 404 || statusCode === 410) {
          await this.repository.deletePushSubscriptionById(sub.id);
        }
        await this.repository.recordDelivery({
          subscriptionId: sub.id,
          tournamentId: tour.id,
          eventType: event.eventType,
          status: 'FAILED',
          httpStatus: statusCode,
          errorMessage: err instanceof Error ? err.message : 'Web Push error',
          payload: pushPayload,
        });
      }
    }
  }
}
