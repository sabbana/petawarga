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
  const icon =
    kind === 'loading' ? (
      <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
    ) : kind === 'error' ? (
      <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
    ) : kind === 'offline' ? (
      <WifiOff className="h-5 w-5 text-warning" aria-hidden="true" />
    ) : (
      <Inbox className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
    );

  return (
    <div
      role={kind === 'error' || kind === 'offline' ? 'alert' : 'status'}
      className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface px-5 py-8 text-center"
    >
      {icon}
      <p className="mt-2 text-[14px] font-semibold text-foreground">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
