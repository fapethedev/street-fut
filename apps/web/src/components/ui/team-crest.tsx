'use client';

import { cn } from '@/lib/utils';

const CREST_PALETTES = [
  'bg-[#4ab18b] text-[#16201c]',
  'bg-[#c43d25] text-[#f6f2e8]',
  'bg-[#16201c] text-[#f6f2e8]',
  'bg-[#2e6f95] text-[#f6f2e8]',
  'bg-[#d98a1c] text-[#16201c]',
  'bg-[#6f42c1] text-[#f6f2e8]',
];

function hashTeamName(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash;
}

interface TeamCrestProps {
  name: string;
  shortName?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function TeamCrest({
  name,
  shortName,
  size = 'md',
  className,
}: TeamCrestProps) {
  const initials = (
    shortName?.trim() ||
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
  )
    .toUpperCase()
    .slice(0, 3);

  const tone = CREST_PALETTES[hashTeamName(name) % CREST_PALETTES.length];
  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 text-sm'
        : 'h-9 w-9 text-xs';

  return (
    <span
      aria-hidden="true"
      className={cn(
        'font-score inline-flex shrink-0 items-center justify-center rounded-full font-extrabold tracking-tight ring-2 ring-background shadow-xs',
        tone,
        sizeClass,
        className,
      )}
    >
      {initials || 'SF'}
    </span>
  );
}
