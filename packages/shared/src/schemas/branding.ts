import { z } from 'zod';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_BRAND_PALETTE = {
  primaryColor: '#4ab18b',
  secondaryColor: '#f6f2e8',
  accentColor: '#c43d25',
} as const;

export const MEDIA_PURPOSES = [
  'ORG_LOGO',
  'SPONSOR_LOGO',
  'MATCH_PHOTO',
  'AVATAR',
] as const;
export type MediaPurpose = (typeof MEDIA_PURPOSES)[number];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_MEDIA_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB

export const hexColorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, 'Must be a valid 6-digit hex color (#RRGGBB)')
  .transform((val) => val.toLowerCase());

export const updateBrandingSchema = z
  .object({
    primaryColor: hexColorSchema.optional(),
    secondaryColor: hexColorSchema.optional(),
    accentColor: hexColorSchema.optional(),
    logoMediaId: z.uuid().nullable().optional(),
    tagline: z.string().trim().max(160).nullable().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one branding field must be provided',
  });
export type UpdateBrandingInput = z.infer<typeof updateBrandingSchema>;

export const uploadMediaSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  purpose: z.enum(MEDIA_PURPOSES).default('ORG_LOGO'),
  /** Base64-encoded binary image payload (with or without data URL prefix). */
  dataBase64: z.string().trim().min(16).max(8_000_000),
});
export type UploadMediaInput = z.infer<typeof uploadMediaSchema>;

function relativeLuminance(hexColor: string): number {
  const r = Number.parseInt(hexColor.slice(1, 3), 16) / 255;
  const g = Number.parseInt(hexColor.slice(3, 5), 16) / 255;
  const b = Number.parseInt(hexColor.slice(5, 7), 16) / 255;

  const toLinear = (channel: number) =>
    channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Selects the WCAG 2.1 highest-contrast foreground between dark ink (`#16201c`)
 * and warm chalk (`#f6f2e8`) against a #RRGGBB background color.
 */
export function pickAccessibleForeground(hexColor: string): '#16201c' | '#f6f2e8' {
  if (!HEX_COLOR_REGEX.test(hexColor)) {
    return '#16201c';
  }
  const bgLum = relativeLuminance(hexColor);
  const darkContrast = contrastRatio(bgLum, relativeLuminance('#16201c'));
  const lightContrast = contrastRatio(bgLum, relativeLuminance('#f6f2e8'));

  return darkContrast >= lightContrast ? '#16201c' : '#f6f2e8';
}
