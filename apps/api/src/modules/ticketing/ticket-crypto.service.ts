import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';

const ED25519_PKCS8_PREFIX = Buffer.from(
  '302e020100300506032b657004220420',
  'hex',
);

export interface TicketQrPayload {
  /** Tournament UUID */
  tid: string;
  /** Ticket UUID */
  tkt: string;
  /** Human-readable ticket code (e.g. SF-XXXX-XXXX) */
  code: string;
  /** Unix timestamp (seconds) */
  iat: number;
}

export interface VerifiedTicketToken {
  valid: boolean;
  payload: TicketQrPayload | null;
  tokenHash: string;
}

function normalizePem(raw: string): string {
  return raw.includes('BEGIN ')
    ? raw.replace(/\\n/g, '\n')
    : Buffer.from(raw, 'base64').toString('utf8');
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class TicketCryptoService {
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private readonly publicKeyPem: string;

  constructor(config: ConfigService<AppEnv, true>) {
    const rawPriv = config.get('TICKET_SIGNING_PRIVATE_KEY', { infer: true });
    const rawPub = config.get('TICKET_SIGNING_PUBLIC_KEY', { infer: true });

    if (rawPriv) {
      this.privateKey = createPrivateKey(normalizePem(rawPriv));
      this.publicKey = rawPub
        ? createPublicKey(normalizePem(rawPub))
        : createPublicKey(this.privateKey);
    } else {
      // Deterministic Ed25519 key derived from BETTER_AUTH_SECRET for local/test environments.
      const secret = config.get('BETTER_AUTH_SECRET', { infer: true });
      const seed = createHash('sha256')
        .update(`street-fut:ticket-ed25519:${secret}`)
        .digest();
      this.privateKey = createPrivateKey({
        key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
        format: 'der',
        type: 'pkcs8',
      });
      this.publicKey = createPublicKey(this.privateKey);
    }

    this.publicKeyPem = this.publicKey
      .export({ type: 'spki', format: 'pem' })
      .toString();
  }

  getPublicKeyPem(): string {
    return this.publicKeyPem;
  }

  hashToken(token: string): string {
    return hashToken(token);
  }

  signTicket(payload: TicketQrPayload): { token: string; tokenHash: string } {
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const signingInput = `SF1.${encodedPayload}`;
    const signature = sign(
      null,
      Buffer.from(signingInput, 'utf8'),
      this.privateKey,
    ).toString('base64url');
    const token = `${signingInput}.${signature}`;
    return { token, tokenHash: hashToken(token) };
  }

  verifyToken(token: string): VerifiedTicketToken {
    const tokenHash = hashToken(token);
    const parts = token.trim().split('.');
    if (parts.length !== 3 || parts[0] !== 'SF1') {
      return { valid: false, payload: null, tokenHash };
    }

    const encodedPayload = parts[1]!;
    const encodedSig = parts[2]!;
    const signingInput = `SF1.${encodedPayload}`;

    try {
      const sigBuffer = Buffer.from(encodedSig, 'base64url');
      const isSignatureValid = verify(
        null,
        Buffer.from(signingInput, 'utf8'),
        this.publicKey,
        sigBuffer,
      );
      if (!isSignatureValid) {
        return { valid: false, payload: null, tokenHash };
      }
      const parsed = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as Partial<TicketQrPayload>;
      if (
        typeof parsed.tid !== 'string' ||
        typeof parsed.tkt !== 'string' ||
        typeof parsed.code !== 'string' ||
        typeof parsed.iat !== 'number'
      ) {
        return { valid: false, payload: null, tokenHash };
      }
      return {
        valid: true,
        payload: {
          tid: parsed.tid,
          tkt: parsed.tkt,
          code: parsed.code,
          iat: parsed.iat,
        },
        tokenHash,
      };
    } catch {
      return { valid: false, payload: null, tokenHash };
    }
  }
}
