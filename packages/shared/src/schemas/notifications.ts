import { z } from 'zod';
import { LOCALES } from '../constants/locales.js';
import {
  NOTIFICATION_CHANNEL_TYPES,
  NOTIFICATION_EVENT_TYPES,
} from '../constants/statuses.js';

const webhookUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Webhook URL must use http:// or https://' },
  );

export const savePushSubscriptionSchema = z.object({
  endpoint: webhookUrlSchema,
  keys: z.object({
    p256dh: z.string().trim().min(10).max(512),
    auth: z.string().trim().min(8).max(256),
  }),
  locale: z.enum(LOCALES).default('fr'),
  tournamentId: z.uuid().nullable().optional(),
});
export type SavePushSubscriptionInput = z.infer<
  typeof savePushSubscriptionSchema
>;

export const unsubscribePushSchema = z.object({
  endpoint: webhookUrlSchema,
});
export type UnsubscribePushInput = z.infer<typeof unsubscribePushSchema>;

export const createNotificationChannelSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(NOTIFICATION_CHANNEL_TYPES),
  webhookUrl: webhookUrlSchema,
  signingSecret: z.string().trim().min(8).max(200).nullable().optional(),
  telegramChatId: z.string().trim().min(1).max(80).nullable().optional(),
  whatsappPhoneNumberId: z.string().trim().min(1).max(80).nullable().optional(),
  locale: z.enum(LOCALES).default('fr'),
  events: z
    .array(z.enum(NOTIFICATION_EVENT_TYPES))
    .min(1)
    .default(['SCHEDULE_PUBLISHED', 'MATCH_STARTED', 'GOAL_SCORED', 'MATCH_FINISHED']),
  isActive: z.boolean().default(true),
});
export type CreateNotificationChannelInput = z.infer<
  typeof createNotificationChannelSchema
>;

export const updateNotificationChannelSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    webhookUrl: webhookUrlSchema.optional(),
    signingSecret: z.string().trim().min(8).max(200).nullable().optional(),
    telegramChatId: z.string().trim().min(1).max(80).nullable().optional(),
    whatsappPhoneNumberId: z.string().trim().min(1).max(80).nullable().optional(),
    locale: z.enum(LOCALES).optional(),
    events: z.array(z.enum(NOTIFICATION_EVENT_TYPES)).min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one notification channel field must be provided',
  });
export type UpdateNotificationChannelInput = z.infer<
  typeof updateNotificationChannelSchema
>;
