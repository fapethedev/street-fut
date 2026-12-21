import type { SportCategory } from '@street-fut/shared';

interface SportFieldBackdropProps {
  sportCategory?: SportCategory;
  className?: string;
}

/**
 * Subtle architectural pitch/court line markings rendered behind tournament headers
 * and hero banners to evoke the exact sport discipline without visual clutter.
 */
export function SportFieldBackdrop({
  sportCategory = 'FOOTBALL',
  className = '',
}: SportFieldBackdropProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 320"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none select-none ${className}`}
    >
      {sportCategory === 'BASKETBALL' ? (
        <g stroke="currentColor" strokeWidth="1.5" opacity="0.14">
          <rect x="24" y="20" width="752" height="280" rx="8" />
          <line x1="400" y1="20" x2="400" y2="300" />
          <circle cx="400" cy="160" r="54" />
          <circle cx="400" cy="160" r="14" />
          <rect x="24" y="102" width="128" height="116" />
          <path d="M 152 102 A 58 58 0 0 1 152 218" />
          <path d="M 24 48 L 120 48 A 142 142 0 0 1 120 272 L 24 272" />
          <rect x="648" y="102" width="128" height="116" />
          <path d="M 648 102 A 58 58 0 0 0 648 218" />
          <path d="M 776 48 L 680 48 A 142 142 0 0 0 680 272 L 776 272" />
        </g>
      ) : sportCategory === 'VOLLEYBALL' ? (
        <g stroke="currentColor" strokeWidth="1.5" opacity="0.15">
          <rect x="48" y="32" width="704" height="256" rx="4" />
          <line x1="400" y1="16" x2="400" y2="304" strokeWidth="3" strokeDasharray="8 6" />
          <line x1="280" y1="32" x2="280" y2="288" strokeDasharray="4 4" />
          <line x1="520" y1="32" x2="520" y2="288" strokeDasharray="4 4" />
        </g>
      ) : sportCategory === 'HANDBALL' ? (
        <g stroke="currentColor" strokeWidth="1.5" opacity="0.14">
          <rect x="24" y="24" width="752" height="272" rx="6" />
          <line x1="400" y1="24" x2="400" y2="296" />
          <path d="M 24 72 A 96 96 0 0 1 24 248" />
          <path d="M 24 44 A 128 128 0 0 1 24 276" strokeDasharray="7 6" />
          <path d="M 776 72 A 96 96 0 0 0 776 248" />
          <path d="M 776 44 A 128 128 0 0 0 776 276" strokeDasharray="7 6" />
        </g>
      ) : (
        /* FOOTBALL pitch */
        <g stroke="currentColor" strokeWidth="1.5" opacity="0.14">
          <rect x="24" y="20" width="752" height="280" rx="6" />
          <line x1="400" y1="20" x2="400" y2="300" />
          <circle cx="400" cy="160" r="56" />
          <circle cx="400" cy="160" r="4" fill="currentColor" />
          <rect x="24" y="76" width="110" height="168" />
          <rect x="24" y="118" width="44" height="84" />
          <path d="M 134 114 A 52 52 0 0 1 134 206" />
          <rect x="666" y="76" width="110" height="168" />
          <rect x="732" y="118" width="44" height="84" />
          <path d="M 666 114 A 52 52 0 0 0 666 206" />
        </g>
      )}
    </svg>
  );
}
