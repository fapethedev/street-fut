import { BadRequestException } from '@nestjs/common';
import {
  DEFAULT_BRAND_PALETTE,
  pickAccessibleForeground,
} from '@street-fut/shared';
import { describe, expect, it, vi } from 'vitest';
import { MediaService, verifyImageMagicBytes } from './media.service.js';
import type { StorageAdapter } from './storage.adapter.js';

describe('MediaService & Branding palette helpers', () => {
  it('validates PNG, JPEG and WebP magic bytes strictly', () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const jpgHeader = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const webpHeader = Buffer.from('RIFF1234WEBP', 'ascii');
    const fakeSvg = Buffer.from('<svg></svg><script>', 'utf8');

    expect(verifyImageMagicBytes(pngHeader, 'image/png')).toBe(true);
    expect(verifyImageMagicBytes(jpgHeader, 'image/jpeg')).toBe(true);
    expect(verifyImageMagicBytes(webpHeader, 'image/webp')).toBe(true);
    expect(verifyImageMagicBytes(fakeSvg, 'image/png')).toBe(false);
  });

  it('rejects mismatched binary signatures on upload', async () => {
    const adapter = {
      driver: 'postgres',
      put: vi.fn(),
      get: vi.fn(),
      existsForOrganization: vi.fn(),
      delete: vi.fn(),
    } as unknown as StorageAdapter;

    const service = new MediaService(adapter);
    await expect(
      service.uploadImage('org-1', 'user-1', {
        fileName: 'evil.png',
        mimeType: 'image/png',
        purpose: 'ORG_LOGO',
        dataBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('selects WCAG-accessible foreground colors for Street-Fut palette', () => {
    expect(pickAccessibleForeground(DEFAULT_BRAND_PALETTE.primaryColor)).toBe(
      '#16201c',
    );
    expect(pickAccessibleForeground(DEFAULT_BRAND_PALETTE.secondaryColor)).toBe(
      '#16201c',
    );
    expect(pickAccessibleForeground(DEFAULT_BRAND_PALETTE.accentColor)).toBe(
      '#f6f2e8',
    );
  });
});
