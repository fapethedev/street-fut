import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { localeSchema, type AppLocale } from '@street-fut/shared';
import nodemailer, { type Transporter } from 'nodemailer';
import { z } from 'zod';
import type { AppEnv } from '../../../config/env.schema.js';

export const emailJobPayloadSchema = z.discriminatedUnion('template', [
  z.object({
    template: z.literal('magic-link'),
    to: z.email(),
    locale: localeSchema,
    url: z.url(),
  }),
  z.object({
    template: z.literal('organization-invitation'),
    to: z.email(),
    locale: localeSchema,
    organizationName: z.string().min(1),
    inviterName: z.string().min(1),
    role: z.string().min(1),
    acceptUrl: z.url(),
  }),
  z.object({
    template: z.literal('match-disputed'),
    to: z.email(),
    locale: localeSchema,
    tournamentName: z.string().min(1),
    matchLabel: z.string().min(1),
    reason: z.string().min(1),
    matchUrl: z.url(),
  }),
  z.object({
    template: z.literal('match-sheet-ready'),
    to: z.email(),
    locale: localeSchema,
    tournamentName: z.string().min(1),
    matchLabel: z.string().min(1),
    downloadUrl: z.url(),
  }),
]);

export type EmailJobPayload = z.infer<typeof emailJobPayloadSchema>;

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function resolveEmailDriver(
  driver: 'auto' | 'smtp' | 'resend',
  resendApiKey: string | undefined,
): 'resend' | 'smtp' {
  if (driver === 'resend') return 'resend';
  if (driver === 'smtp') return 'smtp';
  return resendApiKey && resendApiKey.trim().length > 0 ? 'resend' : 'smtp';
}

export function computeEmailIdempotencyKey(payload: EmailJobPayload): string {
  return createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 48);
}

export function renderLocalizedEmail(payload: EmailJobPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const locale: AppLocale = payload.locale;

  switch (payload.template) {
    case 'magic-link': {
      const safeUrl = escapeHtml(payload.url);
      if (locale === 'en') {
        return {
          subject: 'Your Street-Fut sign-in link',
          text: `Click to sign in to Street-Fut: ${payload.url}`,
          html: `<p>Click the link below to sign in to <strong>Street-Fut</strong>:</p><p><a href="${safeUrl}">Sign in now</a></p>`,
        };
      }
      return {
        subject: 'Votre lien de connexion Street-Fut',
        text: `Cliquez pour vous connecter à Street-Fut : ${payload.url}`,
        html: `<p>Cliquez sur le lien ci-dessous pour vous connecter à <strong>Street-Fut</strong> :</p><p><a href="${safeUrl}">Se connecter</a></p>`,
      };
    }

    case 'organization-invitation': {
      const org = escapeHtml(payload.organizationName);
      const inviter = escapeHtml(payload.inviterName);
      const role = escapeHtml(payload.role);
      const url = escapeHtml(payload.acceptUrl);
      if (locale === 'en') {
        return {
          subject: `Invitation to join ${payload.organizationName} on Street-Fut`,
          text: `${payload.inviterName} invited you to join ${payload.organizationName} as ${payload.role}: ${payload.acceptUrl}`,
          html: `<p><strong>${inviter}</strong> invited you to join <strong>${org}</strong> as <em>${role}</em>.</p><p><a href="${url}">Accept invitation</a></p>`,
        };
      }
      return {
        subject: `Invitation à rejoindre ${payload.organizationName} sur Street-Fut`,
        text: `${payload.inviterName} vous invite à rejoindre ${payload.organizationName} en tant que ${payload.role} : ${payload.acceptUrl}`,
        html: `<p><strong>${inviter}</strong> vous invite à rejoindre <strong>${org}</strong> en tant que <em>${role}</em>.</p><p><a href="${url}">Accepter l'invitation</a></p>`,
      };
    }

    case 'match-disputed': {
      const tournament = escapeHtml(payload.tournamentName);
      const matchLabel = escapeHtml(payload.matchLabel);
      const reason = escapeHtml(payload.reason);
      const url = escapeHtml(payload.matchUrl);
      if (locale === 'en') {
        return {
          subject: `[Street-Fut] Match disputed — ${payload.matchLabel}`,
          text: `A dispute was opened for ${payload.matchLabel} (${payload.tournamentName}). Reason: ${payload.reason}. Review: ${payload.matchUrl}`,
          html: `<p>A dispute was opened for <strong>${matchLabel}</strong> (${tournament}).</p><p><strong>Reason:</strong> ${reason}</p><p><a href="${url}">Review match</a></p>`,
        };
      }
      return {
        subject: `[Street-Fut] Litige ouvert — ${payload.matchLabel}`,
        text: `Un litige a été ouvert pour ${payload.matchLabel} (${payload.tournamentName}). Motif : ${payload.reason}. Consulter : ${payload.matchUrl}`,
        html: `<p>Un litige a été ouvert pour <strong>${matchLabel}</strong> (${tournament}).</p><p><strong>Motif :</strong> ${reason}</p><p><a href="${url}">Consulter le match</a></p>`,
      };
    }

    case 'match-sheet-ready': {
      const tournament = escapeHtml(payload.tournamentName);
      const matchLabel = escapeHtml(payload.matchLabel);
      const url = escapeHtml(payload.downloadUrl);
      if (locale === 'en') {
        return {
          subject: `[Street-Fut] Official match sheet ready — ${payload.matchLabel}`,
          text: `The official PDF match sheet for ${payload.matchLabel} (${payload.tournamentName}) is ready: ${payload.downloadUrl}`,
          html: `<p>The official PDF match sheet for <strong>${matchLabel}</strong> (${tournament}) is ready.</p><p><a href="${url}">Download PDF</a></p>`,
        };
      }
      return {
        subject: `[Street-Fut] Feuille de match officielle prête — ${payload.matchLabel}`,
        text: `La feuille de match officielle PDF pour ${payload.matchLabel} (${payload.tournamentName}) est prête : ${payload.downloadUrl}`,
        html: `<p>La feuille de match officielle PDF pour <strong>${matchLabel}</strong> (${tournament}) est prête.</p><p><a href="${url}">Télécharger le PDF</a></p>`,
      };
    }
  }
}

@Injectable()
export class EmailWorker {
  private readonly logger = new Logger(EmailWorker.name);
  private readonly activeDriver: 'resend' | 'smtp';
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly replyTo: string | undefined;
  private readonly resendApiKey: string | undefined;
  private readonly resendApiUrl: string;

  constructor(private readonly config: ConfigService<AppEnv, true>) {
    const emailFrom = this.config.get('EMAIL_FROM', { infer: true });
    this.fromAddress =
      emailFrom && emailFrom.trim().length > 0
        ? emailFrom.trim()
        : this.config.get('SMTP_FROM', { infer: true });
    const replyTo = this.config.get('EMAIL_REPLY_TO', { infer: true });
    this.replyTo = replyTo && replyTo.trim().length > 0 ? replyTo.trim() : undefined;

    this.resendApiKey = this.config.get('RESEND_API_KEY', { infer: true })?.trim();
    this.resendApiUrl = this.config.get('RESEND_API_URL', { infer: true });
    this.activeDriver = resolveEmailDriver(
      this.config.get('EMAIL_DRIVER', { infer: true }),
      this.resendApiKey,
    );

    if (this.activeDriver === 'smtp') {
      const port = this.config.get('SMTP_PORT', { infer: true });
      const explicitSecure = this.config.get('SMTP_SECURE', { infer: true });
      const smtpUser = this.config.get('SMTP_USER', { infer: true })?.trim();
      const smtpPass = this.config.get('SMTP_PASS', { infer: true });

      this.transporter = nodemailer.createTransport({
        host: this.config.get('SMTP_HOST', { infer: true }),
        port,
        secure: explicitSecure ?? port === 465,
        ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
      });
    } else {
      this.transporter = null;
    }
  }

  getActiveDriver(): 'resend' | 'smtp' {
    return this.activeDriver;
  }

  async process(rawPayload: unknown): Promise<void> {
    const payload = emailJobPayloadSchema.parse(rawPayload);
    const { subject, text, html } = renderLocalizedEmail(payload);

    if (this.activeDriver === 'resend') {
      if (!this.resendApiKey) {
        throw new Error(
          'EMAIL_DRIVER=resend selected but RESEND_API_KEY is missing',
        );
      }

      const idempotencyKey = computeEmailIdempotencyKey(payload);
      const res = await fetch(this.resendApiUrl, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.resendApiKey}`,
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({
          from: this.fromAddress,
          to: [payload.to],
          subject,
          html,
          text,
          ...(this.replyTo ? { reply_to: this.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(
          `Resend API failed (${res.status}): ${detail.slice(0, 300)}`,
        );
      }

      this.logger.log('Localized email dispatched via Resend', {
        template: payload.template,
        locale: payload.locale,
        to: payload.to,
      });
      return;
    }

    await this.transporter!.sendMail({
      from: this.fromAddress,
      ...(this.replyTo ? { replyTo: this.replyTo } : {}),
      to: payload.to,
      subject,
      text,
      html,
    });

    this.logger.log('Localized email dispatched via SMTP', {
      template: payload.template,
      locale: payload.locale,
      to: payload.to,
    });
  }
}
