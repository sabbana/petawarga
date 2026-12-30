'use client';

import {
  Archive,
  CheckCircle2,
  Info,
  Loader2,
  type LucideIcon,
  Trash2,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/lib/i18n';

export type ConfirmationTone = 'default' | 'warning' | 'danger' | 'info';

interface ToneStyle {
  icon: LucideIcon;
  iconTileClass: string;
  calloutClass: string;
  confirmButtonClass: string;
  defaultFocusTarget: 'cancel' | 'confirm';
}

const TONE_STYLES: Record<ConfirmationTone, ToneStyle> = {
  default: {
    icon: CheckCircle2,
    iconTileClass: 'bg-accent-surface text-accent',
    calloutClass: 'bg-accent-surface text-accent',
    confirmButtonClass: 'bg-primary text-primary-foreground hover:opacity-90',
    defaultFocusTarget: 'confirm',
  },
  warning: {
    icon: Archive,
    iconTileClass: 'bg-warning-surface text-warning-text',
    calloutClass: 'bg-warning-surface text-warning-text',
    confirmButtonClass: 'bg-warning text-warning-foreground hover:opacity-90',
    defaultFocusTarget: 'cancel',
  },
  danger: {
    icon: Trash2,
    iconTileClass: 'bg-destructive-surface text-destructive',
    calloutClass: 'bg-destructive-surface text-destructive',
    confirmButtonClass: 'bg-destructive text-destructive-foreground hover:opacity-90',
    defaultFocusTarget: 'cancel',
  },
  info: {
    icon: Info,
    iconTileClass: 'bg-info-surface text-info',
    calloutClass: 'bg-info-surface text-info',
    confirmButtonClass: 'bg-info text-info-foreground hover:opacity-90',
    defaultFocusTarget: 'confirm',
  },
};

export interface ConfirmationDialogProps {
  open: boolean;
  tone?: ConfirmationTone;
  icon?: LucideIcon;
  title: string;
  description: string;
  callout?: string;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  isPending?: boolean;
  dismissible?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Reusable AlertDialog-style confirmation modal aligned with PetaWarga design tokens.
 * Tones: default (green), warning (amber / archive), danger (red / delete), info (blue).
 */
export function ConfirmationDialog({
  open,
  tone = 'default',
  icon,
  title,
  description,
  callout,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  isPending = false,
  dismissible = true,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const resolvedCancelLabel = cancelLabel ?? (isEn ? 'Cancel' : 'Batal');
  const resolvedPendingLabel = pendingLabel ?? (isEn ? 'Processing...' : 'Memproses...');
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  const isPendingRef = useRef(isPending);
  const [mounted, setMounted] = useState(false);

  const style = TONE_STYLES[tone];
  const Icon = icon ?? style.icon;

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    isPendingRef.current = isPending;
  }, [isPending]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (style.defaultFocusTarget === 'confirm') {
        confirmRef.current?.focus();
      } else {
        cancelRef.current?.focus();
      }
    }, 0);

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        if (!isPendingRef.current && dismissible) {
          event.preventDefault();
          onCancelRef.current();
        }
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [dismissible, open, style.defaultFocusTarget]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className="pw-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isPending && dismissible) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="pw-dialog-in w-full max-w-[440px] overflow-hidden rounded-t-[20px] border border-border bg-surface shadow-[var(--pw-shadow-floating)] sm:rounded-[20px]"
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>
        <div className="p-5 sm:p-6">
          <div
            aria-hidden="true"
            className={`flex h-12 w-12 items-center justify-center rounded-[14px] ${style.iconTileClass}`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.9} />
          </div>

          <h2
            id={titleId}
            className="mt-5 text-[22px] leading-tight font-semibold tracking-[-0.02em] text-foreground"
          >
            {title}
          </h2>

          <p id={descId} className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            {description}
          </p>

          {callout && (
            <div
              className={`mt-5 flex items-start gap-2.5 rounded-[12px] px-3.5 py-3 text-[13px] font-medium leading-snug ${style.calloutClass}`}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{callout}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-border px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-4">
          <button
            ref={cancelRef}
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="pw-pressable inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resolvedCancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            disabled={isPending}
            onClick={() => {
              void onConfirm();
            }}
            className={`pw-pressable inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] px-5 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${style.confirmButtonClass}`}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{resolvedPendingLabel}</span>
              </>
            ) : (
              <>
                <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>{confirmLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
