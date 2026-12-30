import type { ReactNode } from 'react';

export type BadgeTone =
  | 'known'
  | 'partial'
  | 'unknown'
  | 'candidate'
  | 'home'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

const TONE_CLASSES: Record<BadgeTone, string> = {
  known: 'bg-success-surface text-success border-success/25',
  success: 'bg-success-surface text-success border-success/25',
  partial: 'bg-warning-surface text-warning-text border-warning/30',
  warning: 'bg-warning-surface text-warning-text border-warning/30',
  unknown: 'bg-surface-muted text-muted-foreground border-border',
  candidate: 'bg-surface-muted text-muted-foreground border-dashed border-border',
  home: 'bg-info-surface text-info border-info/30',
  info: 'bg-info-surface text-info border-info/30',
  danger: 'bg-destructive-surface text-destructive border-destructive/30',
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
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] leading-[17px] font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
