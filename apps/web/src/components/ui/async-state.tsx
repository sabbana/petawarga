import { AlertCircle, Inbox, Loader2, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';

export function AsyncState({
  kind,
  title,
  description,
  action,
}: {
  kind: 'loading' | 'empty' | 'error' | 'offline';
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const tileClass =
    kind === 'loading'
      ? 'bg-accent-surface text-accent'
      : kind === 'error'
        ? 'bg-destructive-surface text-destructive'
        : kind === 'offline'
          ? 'bg-warning-surface text-warning-text'
          : 'bg-surface-muted text-muted-foreground';

  const icon =
    kind === 'loading' ? (
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
    ) : kind === 'error' ? (
      <AlertCircle className="h-5 w-5" aria-hidden="true" />
    ) : kind === 'offline' ? (
      <WifiOff className="h-5 w-5" aria-hidden="true" />
    ) : (
      <Inbox className="h-5 w-5" aria-hidden="true" />
    );

  return (
    <div
      role={kind === 'error' || kind === 'offline' ? 'alert' : 'status'}
      className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-border bg-surface px-5 py-8 text-center"
    >
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 items-center justify-center rounded-[12px] ${tileClass}`}
      >
        {icon}
      </span>
      <p className="mt-3 pw-type-section-title">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-[13px] leading-[19px] text-muted-foreground">
          {description}
        </p>
      )}
      {kind === 'loading' && (
        <div aria-hidden="true" className="mt-4 w-full max-w-xs space-y-2">
          <div className="pw-skeleton h-2.5 w-full rounded-full" />
          <div className="pw-skeleton mx-auto h-2.5 w-2/3 rounded-full" />
        </div>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
