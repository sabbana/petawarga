import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

/**
 * Standard workspace page header aligned with DESIGN_SYSTEM.md & COMPONENT_SPEC.md.
 * Enforces consistent visual hierarchy, type scale, and 4px spacing rhythm.
 */
export function PageHeader({ title, subtitle, actions, className = '' }: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="pw-type-page-title">{title}</h1>
        {subtitle && <p className="pw-type-label text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
