'use client';

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useI18n } from '@/lib/i18n';

export type ToastTone = 'success' | 'warning' | 'error' | 'info';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
  durationMs: number;
}

export interface ToastApi {
  show: (tone: ToastTone, message: string, durationMs?: number) => void;
  success: (message: string, durationMs?: number) => void;
  warning: (message: string, durationMs?: number) => void;
  error: (message: string, durationMs?: number) => void;
  info: (message: string, durationMs?: number) => void;
  dismiss: (id: string) => void;
}

const MAX_VISIBLE_TOASTS = 4;

const DEFAULT_DURATIONS: Record<ToastTone, number> = {
  success: 4000,
  info: 4000,
  warning: 5500,
  error: 6500,
};

const TONE_CLASSES: Record<
  ToastTone,
  { container: string; iconWrap: string; icon: typeof CheckCircle2 }
> = {
  success: {
    container: 'border-accent/30 bg-surface text-foreground',
    iconWrap: 'bg-accent-surface text-accent',
    icon: CheckCircle2,
  },
  warning: {
    container: 'border-warning/35 bg-surface text-foreground',
    iconWrap: 'bg-warning-surface text-warning-text',
    icon: AlertTriangle,
  },
  error: {
    container: 'border-destructive/35 bg-surface text-foreground',
    iconWrap: 'bg-destructive-surface text-destructive',
    icon: XCircle,
  },
  info: {
    container: 'border-info/35 bg-surface text-foreground',
    iconWrap: 'bg-info-surface text-info',
    icon: Info,
  },
};

const ToastContext = createContext<ToastApi | null>(null);

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const { locale } = useI18n();
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const style = TONE_CLASSES[item.tone];
  const Icon = style.icon;

  useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    timerRef.current = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [item.durationMs, item.id, onDismiss, paused]);

  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pw-toast-in pointer-events-auto flex items-start gap-3 rounded-[14px] border p-3.5 shadow-[var(--pw-shadow-floating)] ${style.container}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${style.iconWrap}`}
      >
        <Icon className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <p className="min-w-0 flex-1 pt-1 text-[13px] leading-snug font-medium text-foreground break-words">
        {item.message}
      </p>
      <button
        type="button"
        aria-label={locale === 'en' ? 'Close notification' : 'Tutup notifikasi'}
        onClick={() => onDismiss(item.id)}
        className="pw-pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-surface-muted hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((tone: ToastTone, message: string, durationMs?: number) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    counterRef.current += 1;
    const id = `pw-toast-${counterRef.current}`;
    const duration = durationMs ?? DEFAULT_DURATIONS[tone];
    setToasts((prev) => {
      // Avoid stacking identical back-to-back messages.
      const deduped = prev.filter((t) => !(t.tone === tone && t.message === trimmed));
      return [...deduped, { id, tone, message: trimmed, durationMs: duration }].slice(
        -MAX_VISIBLE_TOASTS,
      );
    });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (msg, ms) => show('success', msg, ms),
      warning: (msg, ms) => show('warning', msg, ms),
      error: (msg, ms) => show('error', msg, ms),
      info: (msg, ms) => show('info', msg, ms),
      dismiss,
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-label={locale === 'en' ? 'App notifications' : 'Notifikasi aplikasi'}
        className="pointer-events-none fixed right-4 bottom-[calc(var(--pw-bottom-nav-height)+0.75rem+env(safe-area-inset-bottom))] z-[60] flex w-[calc(100vw-2rem)] max-w-[380px] flex-col gap-2.5 min-[621px]:bottom-4"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const NOOP_TOAST: ToastApi = {
  show: () => undefined,
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
  info: () => undefined,
  dismiss: () => undefined,
};

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NOOP_TOAST;
}
