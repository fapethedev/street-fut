import { describe, expect, it } from 'vitest';
import {
  sha256Hex,
  verifyAndMarkOffline,
  type OfflineCheckinManifest,
} from './offline-checkin-store';

describe('offline-checkin-store', () => {
  it('accepts valid preloaded ticket once and rejects duplicate or invalid scans offline', async () => {
    const token = 'SF1.invalid-sig-skipped-only-if-ed25519-unavailable';
    const tokenHash = await sha256Hex(token);

    // Use real Ed25519 key pair generated via WebCrypto when available
    const keyPair = await crypto.subtle.generateKey(
      { name: 'Ed25519' },
      true,
      ['sign', 'verify'],
    );
    const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const pemBody = btoa(String.fromCharCode(...new Uint8Array(spki)))
      .match(/.{1,64}/g)!
      .join('\n');
    const publicKeyPem = `-----BEGIN PUBLIC KEY-----\n${pemBody}\n-----END PUBLIC KEY-----`;

    const payload = btoa(
      JSON.stringify({
        tid: 't-1',
        tkt: 'tk-1',
        code: 'SF-1111-2222',
        iat: 1766620800,
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const sigBuf = await crypto.subtle.sign(
      { name: 'Ed25519' },
      keyPair.privateKey,
      new TextEncoder().encode(`SF1.${payload}`),
    );
    const sig = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const signedToken = `SF1.${payload}.${sig}`;
    const signedHash = await sha256Hex(signedToken);

    const manifest: OfflineCheckinManifest = {
      tournamentId: 't-1',
      tournamentName: 'Cup',
      publicKeyPem,
      issuedAt: '2026-12-25T00:00:00Z',
      tickets: [
        {
          id: 'tk-1',
          ticketCode: 'SF-1111-2222',
          tierName: 'Standard',
          holderName: 'Alice',
          status: 'VALID',
          tokenHash: signedHash,
          checkedInAt: null,
        },
        {
          id: 'tk-2',
          ticketCode: 'SF-9999-0000',
          tierName: 'Standard',
          holderName: 'Bob',
          status: 'VALID',
          tokenHash,
          checkedInAt: null,
        },
      ],
    };

    const first = await verifyAndMarkOffline(
      manifest,
      signedToken,
      '2026-12-25T10:00:00Z',
    );
    expect(first.outcome.result).toBe('ACCEPTED');
    expect(first.outcome.ticket?.holderName).toBe('Alice');

    const duplicate = await verifyAndMarkOffline(
      first.updatedManifest,
      signedToken,
      '2026-12-25T10:01:00Z',
    );
    expect(duplicate.outcome.result).toBe('ALREADY_CHECKED_IN');

    const forged = await verifyAndMarkOffline(
      duplicate.updatedManifest,
      `${signedToken.slice(0, -2)}ZZ`,
      '2026-12-25T10:02:00Z',
    );
    expect(forged.outcome.result).toBe('INVALID_SIGNATURE');
  });
});
