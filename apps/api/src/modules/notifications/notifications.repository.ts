import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateNotificationChannelInput,
  NotificationDeliveryStatus,
  NotificationEventType,
  SavePushSubscriptionInput,
  UpdateNotificationChannelInput,
} from '@street-fut/shared';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  notificationChannels,
  notificationDeliveries,
  pushSubscriptions,
  tournaments,
} from '../../database/schema/index.js';

export type NotificationChannelRow = typeof notificationChannels.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type NotificationDeliveryRow =
  typeof notificationDeliveries.$inferSelect;

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findTournament(tournamentId: string): Promise<{
    id: string;
    organizationId: string;
    name: string;
    slug: string;
  } | null> {
    const [row] = await this.db
      .select({
        id: tournaments.id,
        organizationId: tournaments.organizationId,
        name: tournaments.name,
        slug: tournaments.slug,
      })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async upsertPushSubscription(
    input: SavePushSubscriptionInput,
    organizationId: string | null,
    userId: string | null,
  ): Promise<PushSubscriptionRow> {
    const [row] = await this.db
      .insert(pushSubscriptions)
      .values({
        organizationId,
        tournamentId: input.tournamentId ?? null,
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        locale: input.locale,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          locale: input.locale,
          tournamentId: input.tournamentId ?? null,
          organizationId,
          userId,
          lastSeenAt: new Date(),
        },
      })
      .returning();
    return row!;
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    await this.db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint));
  }

  async deletePushSubscriptionById(id: string): Promise<void> {
    await this.db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.id, id));
  }

  async listPushSubscriptionsForTournament(
    tournamentId: string,
    organizationId: string,
  ): Promise<PushSubscriptionRow[]> {
    return this.db
      .select()
      .from(pushSubscriptions)
      .where(
        or(
          eq(pushSubscriptions.tournamentId, tournamentId),
          and(
            isNull(pushSubscriptions.tournamentId),
            eq(pushSubscriptions.organizationId, organizationId),
          ),
        ),
      );
  }

  async listChannelsForTournament(
    tournamentId: string,
    organizationId: string,
    activeOnly = false,
  ): Promise<NotificationChannelRow[]> {
    const conditions = [
      eq(notificationChannels.organizationId, organizationId),
      or(
        isNull(notificationChannels.tournamentId),
        eq(notificationChannels.tournamentId, tournamentId),
      ),
    ];
    if (activeOnly) {
      conditions.push(eq(notificationChannels.isActive, true));
    }
    return this.db
      .select()
      .from(notificationChannels)
      .where(and(...conditions))
      .orderBy(desc(notificationChannels.createdAt));
  }

  async findChannelById(id: string): Promise<NotificationChannelRow | null> {
    const [row] = await this.db
      .select()
      .from(notificationChannels)
      .where(eq(notificationChannels.id, id))
      .limit(1);
    return row ?? null;
  }

  async createChannel(
    organizationId: string,
    tournamentId: string,
    input: CreateNotificationChannelInput,
  ): Promise<NotificationChannelRow> {
    const [created] = await this.db
      .insert(notificationChannels)
      .values({
        organizationId,
        tournamentId,
        name: input.name,
        type: input.type,
        webhookUrl: input.webhookUrl,
        signingSecret: input.signingSecret ?? null,
        telegramChatId: input.telegramChatId ?? null,
        whatsappPhoneNumberId: input.whatsappPhoneNumberId ?? null,
        locale: input.locale,
        events: input.events,
        isActive: input.isActive,
      })
      .returning();
    return created!;
  }

  async updateChannel(
    id: string,
    input: UpdateNotificationChannelInput,
  ): Promise<NotificationChannelRow | null> {
    const patch: Partial<typeof notificationChannels.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.name !== undefined) patch.name = input.name;
    if (input.webhookUrl !== undefined) patch.webhookUrl = input.webhookUrl;
    if (input.signingSecret !== undefined)
      patch.signingSecret = input.signingSecret;
    if (input.telegramChatId !== undefined)
      patch.telegramChatId = input.telegramChatId;
    if (input.whatsappPhoneNumberId !== undefined)
      patch.whatsappPhoneNumberId = input.whatsappPhoneNumberId;
    if (input.locale !== undefined) patch.locale = input.locale;
    if (input.events !== undefined) patch.events = input.events;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const [updated] = await this.db
      .update(notificationChannels)
      .set(patch)
      .where(eq(notificationChannels.id, id))
      .returning();
    return updated ?? null;
  }

  async deleteChannel(id: string): Promise<void> {
    await this.db
      .delete(notificationChannels)
      .where(eq(notificationChannels.id, id));
  }

  async recordDelivery(input: {
    channelId?: string | null;
    subscriptionId?: string | null;
    tournamentId: string;
    eventType: NotificationEventType;
    status: NotificationDeliveryStatus;
    httpStatus?: number | null;
    errorMessage?: string | null;
    payload?: Record<string, unknown> | null;
  }): Promise<void> {
    await this.db.insert(notificationDeliveries).values({
      channelId: input.channelId ?? null,
      subscriptionId: input.subscriptionId ?? null,
      tournamentId: input.tournamentId,
      eventType: input.eventType,
      status: input.status,
      attempts: 1,
      httpStatus: input.httpStatus ?? null,
      errorMessage: input.errorMessage ?? null,
      payload: input.payload ?? null,
    });
  }

  async listDeliveries(
    tournamentId: string,
    limit = 30,
  ): Promise<NotificationDeliveryRow[]> {
    return this.db
      .select()
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.tournamentId, tournamentId))
      .orderBy(desc(notificationDeliveries.deliveredAt))
      .limit(limit);
  }
}
