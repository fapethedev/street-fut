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
]);

export type EmailJobPayload = z.infer<typeof emailJobPayloadSchema>;

function renderLocalizedEmail(payload: EmailJobPayload): {
  subject: string;
  text: string;
  html: string;
} {
  if (payload.template === 'magic-link') {
    if (payload.locale === 'en') {
      return {
        subject: 'Your Street-Fut sign-in link',
        text: `Click to sign in to Street-Fut: ${payload.url}`,
        html: `<p>Click the link below to sign in to <strong>Street-Fut</strong>:</p><p><a href="${payload.url}">Sign in now</a></p>`,
      };
    }
    return {
      subject: 'Votre lien de connexion Street-Fut',
      text: `Cliquez pour vous connecter à Street-Fut : ${payload.url}`,
      html: `<p>Cliquez sur le lien ci-dessous pour vous connecter à <strong>Street-Fut</strong> :</p><p><a href="${payload.url}">Se connecter</a></p>`,
    };
  }

  const locale: AppLocale = payload.locale;
  if (locale === 'en') {
    return {
      subject: `Invitation to join ${payload.organizationName} on Street-Fut`,
      text: `${payload.inviterName} invited you to join ${payload.organizationName} as ${payload.role}: ${payload.acceptUrl}`,
      html: `<p><strong>${payload.inviterName}</strong> invited you to join <strong>${payload.organizationName}</strong> as <em>${payload.role}</em>.</p><p><a href="${payload.acceptUrl}">Accept invitation</a></p>`,
    };
  }

  return {
    subject: `Invitation à rejoindre ${payload.organizationName} sur Street-Fut`,
    text: `${payload.inviterName} vous invite à rejoindre ${payload.organizationName} en tant que ${payload.role} : ${payload.acceptUrl}`,
    html: `<p><strong>${payload.inviterName}</strong> vous invite à rejoindre <strong>${payload.organizationName}</strong> en tant que <em>${payload.role}</em>.</p><p><a href="${payload.acceptUrl}">Accepter l'invitation</a></p>`,
  };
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
