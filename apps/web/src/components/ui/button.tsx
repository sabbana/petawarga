import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 border border-transparent',
  secondary:
    'bg-accent-surface text-accent hover:bg-accent-surface/80 border border-accent/20',
  outline:
    'bg-surface text-foreground hover:bg-accent-surface/55 hover:border-accent/35 border border-border',
  ghost: 'bg-transparent text-foreground hover:bg-surface-muted border border-transparent',
  destructive:
    'bg-surface text-destructive hover:bg-destructive-surface border border-destructive/40',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  compact?: boolean;
}

export function Button({
  variant = 'outline',
  compact = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const heightClass = compact ? 'min-h-[44px] sm:min-h-[36px] px-3' : 'min-h-[44px] px-4';
  return (
    <button
      type={type}
      className={`pw-pressable inline-flex items-center justify-center gap-2 rounded-[8px] text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${heightClass} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
