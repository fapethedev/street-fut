import { createHmac } from 'node:crypto';
import type {
  AppLocale,
  NotificationChannelType,
  NotificationEventType,
} from '@street-fut/shared';

export interface NotificationDispatchEvent {
  eventType: NotificationEventType;
  tournamentId: string;
  tournamentSlug: string;
  tournamentName: string;
  matchId?: string;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  homeScore?: number;
  awayScore?: number;
  matchesCount?: number;
  channelId?: string;
  isTest?: boolean;
}

export interface FormattedChannelRequest {
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1)$/i;

export function assertSafeWebhookUrl(rawUrl: string, isProd: boolean): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Webhook URL must use http:// or https://');
  }
  if (isProd) {
    if (parsed.protocol !== 'https:') {
      throw new Error('Webhook URL must use https:// in production');
    }
    if (
      PRIVATE_HOST_REGEX.test(parsed.hostname) ||
      parsed.hostname.endsWith('.local') ||
      parsed.hostname.endsWith('.internal')
    ) {
      throw new Error('Private or loopback webhook hosts are forbidden');
    }
  }
  return parsed;
}

export function buildNotificationText(
  event: NotificationDispatchEvent,
  locale: AppLocale,
): { title: string; body: string; path: string } {
  const home = event.homeTeamName ?? (locale === 'fr' ? 'Domicile' : 'Home');
  const away = event.awayTeamName ?? (locale === 'fr' ? 'Extérieur' : 'Away');
  const score =
    event.homeScore !== undefined && event.awayScore !== undefined
      ? `${event.homeScore}–${event.awayScore}`
      : '';
  const path = event.matchId
    ? `/${locale}/referee/match/${event.matchId}`
    : `/${locale}/tournaments/${event.tournamentSlug}`;

  if (event.isTest) {
    return {
      title:
        locale === 'fr'
          ? `Test notification — ${event.tournamentName}`
          : `Test notification — ${event.tournamentName}`,
      body:
        locale === 'fr'
          ? 'Votre canal de notification Street-Fut est bien configuré.'
          : 'Your Street-Fut notification channel is correctly configured.',
      path,
    };
  }

  if (event.eventType === 'SCHEDULE_PUBLISHED') {
    return {
      title:
        locale === 'fr'
          ? `Calendrier publié · ${event.tournamentName}`
          : `Schedule published · ${event.tournamentName}`,
      body:
        locale === 'fr'
          ? `${event.matchesCount ?? 0} rencontre(s) programmée(s) sur Street-Fut.`
          : `${event.matchesCount ?? 0} match(es) scheduled on Street-Fut.`,
      path,
    };
  }
  if (event.eventType === 'MATCH_STARTED') {
    return {
      title:
        locale === 'fr'
          ? `Coup d'envoi · ${home} vs ${away}`
          : `Kick-off · ${home} vs ${away}`,
      body: `${event.tournamentName} — ${locale === 'fr' ? 'Le match vient de démarrer !' : 'The match is now live!'}`,
      path,
    };
  }
  if (event.eventType === 'GOAL_SCORED') {
    return {
      title:
        locale === 'fr'
          ? `Point / But ! ${home} ${score} ${away}`
          : `Score! ${home} ${score} ${away}`,
      body: `${event.tournamentName} — ${locale === 'fr' ? 'Mise à jour en direct.' : 'Live score update.'}`,
      path,
    };
  }

  return {
    title:
      locale === 'fr'
        ? `Score final · ${home} ${score} ${away}`
        : `Final score · ${home} ${score} ${away}`,
    body: `${event.tournamentName} — ${locale === 'fr' ? 'Classement mis à jour.' : 'Standings updated.'}`,
    path,
  };
}

export function signWebhookBody(rawBody: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

export function formatChannelRequest(input: {
  type: NotificationChannelType;
  event: NotificationDispatchEvent;
  locale: AppLocale;
  webAppUrl: string;
  signingSecret?: string | null;
  telegramChatId?: string | null;
  whatsappPhoneNumberId?: string | null;
}): FormattedChannelRequest {
  const { title, body, path } = buildNotificationText(
    input.event,
    input.locale,
  );
  const url = `${input.webAppUrl.replace(/\/$/, '')}${path}`;
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'user-agent': 'Street-Fut-Notifications/1.3',
  };

  let payload: Record<string, unknown>;
  if (input.type === 'DISCORD') {
    payload = {
      username: 'Street-Fut',
      embeds: [
        {
          title,
          description: body,
          url,
          color:
            input.event.eventType === 'GOAL_SCORED'
              ? 0xc43d25
              : input.event.eventType === 'MATCH_FINISHED'
                ? 0x16201c
                : 0x4ab18b,
          footer: { text: input.event.tournamentName },
          timestamp: new Date().toISOString(),
        },
      ],
    };
  } else if (input.type === 'TELEGRAM') {
    payload = {
      chat_id: input.telegramChatId ?? undefined,
      text: `${title}\n${body}\n${url}`,
      disable_web_page_preview: false,
    };
  } else if (input.type === 'WHATSAPP') {
    payload = {
      messaging_product: 'whatsapp',
      phone_number_id: input.whatsappPhoneNumberId ?? undefined,
      type: 'text',
      text: {
        preview_url: true,
        body: `${title}\n${body}\n${url}`,
      },
    };
  } else {
    payload = {
      eventType: input.event.eventType,
      locale: input.locale,
      title,
      body,
      url,
      tournamentId: input.event.tournamentId,
      tournamentName: input.event.tournamentName,
      matchId: input.event.matchId ?? null,
      homeScore: input.event.homeScore ?? null,
      awayScore: input.event.awayScore ?? null,
      isTest: Boolean(input.event.isTest),
      sentAt: new Date().toISOString(),
    };
  }

  if (input.signingSecret) {
    headers['x-street-fut-signature'] = signWebhookBody(
      JSON.stringify(payload),
      input.signingSecret,
    );
  }

  return { body: payload, headers };
}
