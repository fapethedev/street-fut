'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { PublicBranding } from '@/lib/public-tournaments-cache';

interface BrandThemeProviderProps {
  branding: PublicBranding | null;
  children: ReactNode;
}

/**
 * Applies organization white-label CSS custom properties safely within a public
 * tournament scope, falling back cleanly to the official Street-Fut palette.
 */
export function BrandThemeProvider({
  branding,
  children,
}: BrandThemeProviderProps) {
  if (!branding || !branding.isCustom) {
    return <>{children}</>;
  }

  const style = {
    '--primary': branding.primaryColor,
    '--primary-foreground': branding.primaryForeground,
    '--ring': branding.primaryColor,
    '--signal': branding.accentColor,
    '--signal-foreground': branding.accentForeground,
  } as CSSProperties;

  return (
    <div style={style} data-white-label="true">
      {children}
    </div>
  );
}
