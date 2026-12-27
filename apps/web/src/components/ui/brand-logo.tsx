interface BrandMarkProps {
  className?: string;
}

/**
 * Official PetaWarga logo mark (map pin with two neighboring Indonesian houses & curved path).
 * Uses transparent background and crisp vector paths for light/dark surfaces.
 */
export function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 100 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="pw-pin-clip">
          <path d="M50 4C25.5 4 6 23.2 6 47.4C6 71.2 29.2 91.2 46.2 106.5C48.4 108.5 51.6 108.5 53.8 106.5C70.8 91.2 94 71.2 94 47.4C94 23.2 74.5 4 50 4Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#pw-pin-clip)">
        {/* Pin body */}
        <path
          d="M50 4C25.5 4 6 23.2 6 47.4C6 71.2 29.2 91.2 46.2 106.5C48.4 108.5 51.6 108.5 53.8 106.5C70.8 91.2 94 71.2 94 47.4C94 23.2 74.5 4 50 4Z"
          className="fill-[#145335] dark:fill-[#90D8B0]"
        />

        {/* Curved roof houses (white cutout) */}
        <g className="fill-white dark:fill-[#151C19]">
          {/* Left house body */}
          <path d="M18 52.5 L34 39 L50 52.5 V65.5 H18 Z" />
          {/* Right house body */}
          <path d="M50 54.5 L65 42 L80 54.5 V66 H50 Z" />
          {/* Curved roofline ridge - left */}
          <path
            d="M11 53.5 Q24 49 34 33 Q44 49 54 53.5"
            fill="none"
            className="stroke-white dark:stroke-[#151C19]"
            strokeWidth="4.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Curved roofline ridge - right */}
          <path
            d="M46 55 Q56 50.5 65 36.5 Q74 50.5 87 55"
            fill="none"
            className="stroke-white dark:stroke-[#151C19]"
            strokeWidth="4.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Window / door cutouts in pin color */}
        <g className="fill-[#145335] dark:fill-[#90D8B0]">
          <rect x="29.5" y="54.5" width="9" height="8.5" rx="1.5" />
          <rect x="60.5" y="56.5" width="8.5" height="8" rx="1.5" />
          {/* Subtle vertical gap separating twin houses */}
          <rect x="48.2" y="50" width="3.6" height="17" />
        </g>

        {/* Curved hill line */}
        <path
          d="M2 70 Q28 60 54 67 Q76 62 98 69"
          fill="none"
          className="stroke-white dark:stroke-[#151C19]"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Curved pathway leading out the pin tip */}
        <path
          d="M27 104 Q35 77 56 66 L61 67.5 Q42 82 36 108 Z"
          className="fill-white dark:fill-[#151C19]"
        />
      </g>
    </svg>
  );
}

interface BrandLogoProps {
  showText?: boolean;
  size?: 'sm' | 'md';
}

export function BrandLogo({ showText = true, size = 'md' }: BrandLogoProps) {
  const iconClass = size === 'sm' ? 'h-7 w-7 shrink-0' : 'h-8 w-8 shrink-0';
  const textClass =
    size === 'sm'
      ? 'text-[16px] font-bold tracking-[-0.025em] leading-none'
      : 'text-[20px] font-bold tracking-[-0.025em] leading-none';

  return (
    <span className="inline-flex items-center gap-2">
      <BrandMark className={iconClass} />
      {showText && (
        <span className={textClass}>
          <span className="text-[#0E2E20] dark:text-[#E8F1EB]">Peta</span>
          <span className="text-[#145335] dark:text-[#90D8B0]">Warga</span>
        </span>
      )}
    </span>
  );
}
