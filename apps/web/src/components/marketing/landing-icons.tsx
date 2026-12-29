import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/**
 * Custom monoline + subtle duotone rounded SVG icons for PetaWarga landing page.
 * All icons share a 24x24 viewBox, 1.75 stroke weight, and rounded caps/joins.
 */
export function NeighborPinIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M12 21s-6.5-5.2-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.8 12 21 12 21Z"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M8.8 10.7 12 8.2l3.2 2.5" />
      <path d="M9.8 10.4v3.4h4.4v-3.4" />
      <circle cx="18.2" cy="5.8" r="2.2" fill="currentColor" stroke="currentColor" />
    </svg>
  );
}

export function FloodWavePinIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M12 3.5c-2.8 3.6-5.2 6.4-5.2 9.2a5.2 5.2 0 0 0 10.4 0c0-2.8-2.4-5.6-5.2-9.2Z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M4.5 18.2c1.4.9 2.6.9 4 0s2.6-.9 4 0 2.6.9 4 0 2.6-.9 3 0" />
      <path d="M6.5 21c1.3.7 2.4.7 3.7 0s2.4-.7 3.7 0 2.4.7 3.6 0" opacity="0.65" />
    </svg>
  );
}

export function BrokenBridgeIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 11.5h6.2l1.3 2.3" />
      <path d="M21 11.5h-6.2l-1.3-2.1" />
      <path
        d="M3 15.5c2-1.8 4.2-2.2 6.2-1.4v3.4H3v-2Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path
        d="M21 15.5c-2-1.8-4.2-2.2-6.2-1.4v3.4H21v-2Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M6.5 11.5V17.5M17.5 11.5V17.5" />
      <path d="M4 20c1.6.7 3 .7 4.6 0s3-.7 4.6 0 3 .7 4.6 0 2.2-.5 2.2-.5" opacity="0.7" />
    </svg>
  );
}

export function LandslideSlopeIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M3.5 19.5V6.5l6.8 3.6 3.5 5.2 6.7 4.2H3.5Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <circle cx="15.5" cy="9.5" r="1.4" fill="currentColor" fillOpacity="0.3" />
      <circle cx="19" cy="12.8" r="1.7" fill="currentColor" fillOpacity="0.3" />
      <path d="M13.5 6.5l2.5 1.3" opacity="0.7" />
    </svg>
  );
}

export function FlameHotspotIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M12.4 3.5c.8 3.1-1.9 4.8-1.9 7.3 0 1.3.9 2.2 2 2.2 1.4 0 2.2-1.2 2.4-2.5 2.2 1.5 3.6 3.7 3.6 6.1a6.5 6.5 0 0 1-13 0c0-3.5 2.3-6.6 6.9-13.1Z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M12 19.5a2.6 2.6 0 0 0 2.6-2.6c0-1.3-.9-2.2-2.6-3.4-1.7 1.2-2.6 2.1-2.6 3.4A2.6 2.6 0 0 0 12 19.5Z" />
    </svg>
  );
}

export function ShareCardRadarIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="3.5"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <circle cx="9.5" cy="11.5" r="2.2" />
      <path d="M13.5 9.2a4.4 4.4 0 0 1 0 4.6" />
      <path d="M16 7.4a7.2 7.2 0 0 1 0 8.2" opacity="0.7" />
      <path d="M7.5 16.5h9" opacity="0.75" />
    </svg>
  );
}

export function PrivacyShieldLockIcon({ className = 'h-6 w-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M12 3.2 5.2 6v5.4c0 4.6 2.9 7.8 6.8 9.4 3.9-1.6 6.8-4.8 6.8-9.4V6L12 3.2Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <rect x="9.3" y="11.3" width="5.4" height="4.2" rx="1.2" />
      <path d="M10.5 11.3V9.9a1.5 1.5 0 0 1 3 0v1.4" />
    </svg>
  );
}
