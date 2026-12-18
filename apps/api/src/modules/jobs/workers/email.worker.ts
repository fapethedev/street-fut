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
  private readonly transporter: Transporter;
  private readonly fromAddress: string;

  constructor(private readonly config: ConfigService<AppEnv, true>) {
    this.fromAddress = this.config.get('SMTP_FROM', { infer: true });
    this.transporter = nodemailer.createTransport({
      host: this.config.get('SMTP_HOST', { infer: true }),
      port: this.config.get('SMTP_PORT', { infer: true }),
      secure: false,
    });
  }

  async process(rawPayload: unknown): Promise<void> {
    const payload = emailJobPayloadSchema.parse(rawPayload);
    const { subject, text, html } = renderLocalizedEmail(payload);

    await this.transporter.sendMail({
      from: this.fromAddress,
      to: payload.to,
      subject,
      text,
      html,
    });

    this.logger.log('Localized email dispatched', {
      template: payload.template,
      locale: payload.locale,
      to: payload.to,
    });
  }
}
