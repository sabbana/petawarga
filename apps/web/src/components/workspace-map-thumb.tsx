'use client';

import { Home } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

/**
 * Decorative schematic map preview thumbnail for workspace cards.
 * Uses semantic theme tokens (adapts to all 5 palettes and dark mode).
 * Contains zero real coordinates or resident data.
 */
export function WorkspaceMapThumb() {
  const { locale } = useI18n();

  return (
    <div className="relative h-36 w-full shrink-0 overflow-hidden border-b border-border bg-accent-surface sm:h-auto sm:w-[220px] sm:border-r sm:border-b-0">
      <svg
        viewBox="0 0 260 170"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <rect width="260" height="170" fill="var(--pw-accent-surface)" />
        {/* Soft parcel lots */}
        <path d="M0 0 H110 L82 170 H0 Z" fill="var(--pw-border)" fillOpacity="0.4" />
        <path d="M168 0 H260 V170 H148 Z" fill="var(--pw-border)" fillOpacity="0.5" />

        {/* Roads */}
        <path d="M-8 98 L268 74" stroke="var(--pw-surface)" strokeWidth="14" strokeLinecap="round" />
        <path d="M118 -8 L138 178" stroke="var(--pw-surface)" strokeWidth="12" strokeLinecap="round" />
        <path d="M196 -8 L178 178" stroke="var(--pw-surface)" strokeWidth="8" strokeLinecap="round" />

        {/* Schematic building footprints */}
        <g fill="var(--pw-muted-foreground)" fillOpacity="0.34" stroke="var(--pw-muted-foreground)" strokeOpacity="0.45" strokeWidth="1">
          <rect x="20" y="18" width="46" height="30" rx="2" />
          <rect x="24" y="56" width="38" height="22" rx="2" />
          <rect x="74" y="22" width="30" height="44" rx="2" />
          <rect x="148" y="16" width="36" height="32" rx="2" />
          <rect x="206" y="20" width="36" height="42" rx="2" />
          <rect x="18" y="114" width="52" height="36" rx="2" />
          <rect x="82" y="112" width="34" height="34" rx="2" />
          <rect x="148" y="108" width="32" height="40" rx="2" />
          <rect x="204" y="96" width="38" height="34" rx="2" />
        </g>

        {/* Dashed area boundary */}
        <polygon
          points="14,14 236,20 228,154 22,150"
          fill="none"
          stroke="var(--pw-accent)"
          strokeOpacity="0.55"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
      </svg>

      {/* Centered house marker badge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 inline-flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-surface bg-primary text-primary-foreground shadow-sm"
      >
        <Home className="h-5 w-5" />
      </span>

      <span className="pointer-events-none absolute bottom-2 left-2 rounded-[6px] border border-border bg-surface/95 px-2 py-0.5 text-[11px] font-medium text-foreground">
        {locale === 'en' ? 'Map illustration' : 'Ilustrasi peta'}
      </span>
    </div>
  );
}
