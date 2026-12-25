'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';

type LogoVariant = 'badge' | 'badge-dark' | 'mark' | 'circle' | 'monogram';

const LOGO_META: Record<LogoVariant, { src: string; alt: string }> = {
  badge: {
    src: '/brand/logo-badge.png',
    alt: 'Street-Fut — Tournament and E-Sport',
  },
  'badge-dark': {
    src: '/brand/logo-badge-dark.png',
    alt: 'Street-Fut — Tournament and E-Sport',
  },
  mark: {
    src: '/brand/logo-mark-circle.png',
    alt: 'Street-Fut',
  },
  circle: {
    src: '/brand/logo-circle.png',
    alt: 'Street-Fut',
  },
  monogram: {
    src: '/brand/logo-monogram.png',
    alt: 'Street-Fut Monogram',
  },
};

interface StreetFutLogoProps {
  variant?: LogoVariant;
  size?: number;
  className?: string;
  priority?: boolean;
}

export function StreetFutLogo({
  variant = 'mark',
  size = 36,
  className,
  priority = false,
}: StreetFutLogoProps) {
  const meta = LOGO_META[variant];
  return (
    <Image
      src={meta.src}
      alt={meta.alt}
      width={size}
      height={size}
      priority={priority}
      className={cn('shrink-0 object-contain', className)}
    />
  );
}
