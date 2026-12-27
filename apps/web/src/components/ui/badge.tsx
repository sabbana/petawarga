import type { ReactNode } from 'react';

export type BadgeTone = 'known' | 'partial' | 'unknown' | 'candidate' | 'home' | 'accent';

const TONE_CLASSES: Record<BadgeTone, string> = {
  known: 'bg-accent-surface text-accent border-border',
  partial: 'bg-warning-surface text-warning border-warning/30',
  unknown: 'bg-background text-muted-foreground border-border',
  candidate: 'bg-background text-muted-foreground border-dashed border-border',
  home: 'bg-[#3976CA]/10 text-[#23569E] dark:text-[#90BFF9] border-[#3976CA]/30',
  accent: 'bg-accent-surface text-accent border-accent/25',
};

export function StatusBadge({
  tone = 'unknown',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] leading-[17px] font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
