import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { AppEnv } from '../../config/env.schema.js';
import { TicketCryptoService } from './ticket-crypto.service.js';

function createService(secret = 'dev-only-change-me-32-chars-minimum-secret-key') {
  const config = new ConfigService({
    BETTER_AUTH_SECRET: secret,
  }) as ConfigService<AppEnv, true>;
  return new TicketCryptoService(config);
}

describe('TicketCryptoService (Ed25519 QR signing)', () => {
  it('signs and verifies compact SF1 tokens deterministically', () => {
    const serviceA = createService();
    const serviceB = createService();

    const { token, tokenHash } = serviceA.signTicket({
      tid: '01950000-0000-7000-8000-000000000001',
      tkt: '01950000-0000-7000-8000-000000000002',
      code: 'SF-ABCD-1234',
      iat: 1766620800,
    });

    expect(token.startsWith('SF1.')).toBe(true);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(serviceB.getPublicKeyPem()).toBe(serviceA.getPublicKeyPem());

    const verified = serviceB.verifyToken(token);
    expect(verified.valid).toBe(true);
    expect(verified.tokenHash).toBe(tokenHash);
    expect(verified.payload?.code).toBe('SF-ABCD-1234');
  });

  it('rejects tampered payloads or forged signatures', () => {
    const service = createService();
    const otherService = createService(
      'another-completely-different-secret-key-32-chars',
    );
    const { token } = service.signTicket({
      tid: '01950000-0000-7000-8000-000000000001',
      tkt: '01950000-0000-7000-8000-000000000002',
      code: 'SF-ABCD-1234',
      iat: 1766620800,
    });

    const tampered = `${token.slice(0, -2)}AA`;
    expect(service.verifyToken(tampered).valid).toBe(false);
    expect(otherService.verifyToken(token).valid).toBe(false);
    expect(service.verifyToken('INVALID').valid).toBe(false);
  });
});
