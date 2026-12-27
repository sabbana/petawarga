import { Home } from 'lucide-react';

/**
 * Decorative schematic map preview thumbnail for workspace cards.
 * Clearly labeled "Ilustrasi peta" — contains zero real coordinates or resident data.
 */
export function WorkspaceMapThumb() {
  return (
    <div className="relative h-40 w-full shrink-0 overflow-hidden bg-[#DCE8D3] sm:h-auto sm:w-[248px]">
      <svg
        viewBox="0 0 260 170"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <rect width="260" height="170" fill="#DCE8D3" />
        {/* Soft parcel lawns */}
        <path d="M0 0 H110 L82 170 H0 Z" fill="#D1E0C6" />
        <path d="M168 0 H260 V170 H148 Z" fill="#CDE0C0" />

        {/* Roads */}
        <path d="M-8 98 L268 74" stroke="#F8FAF8" strokeWidth="14" strokeLinecap="round" />
        <path d="M118 -8 L138 178" stroke="#F8FAF8" strokeWidth="12" strokeLinecap="round" />
        <path d="M196 -8 L178 178" stroke="#F4F7F4" strokeWidth="8" strokeLinecap="round" />

        {/* Schematic building blocks */}
        <g fill="#9BB095" stroke="#859B80" strokeWidth="1">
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

        {/* Subtle dashed area boundary */}
        <polygon
          points="14,14 236,20 228,154 22,150"
          fill="none"
          stroke="#176448"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
      </svg>

      {/* Centered house marker badge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 inline-flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-white bg-primary text-primary-foreground shadow-md"
      >
        <Home className="h-5 w-5" />
      </span>

      <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-[8px] border border-border/80 bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm">
        Ilustrasi peta
      </span>
    </div>
  );
}
