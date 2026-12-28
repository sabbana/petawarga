'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useI18n } from '@/lib/i18n';

interface PublicHeaderProps {
  rightHref: string;
  rightLabel: string;
  showArrow?: boolean;
}

export default function PublicHeader({
  rightHref,
  rightLabel,
  showArrow = false,
}: PublicHeaderProps) {
  const { locale, setLocale, t } = useI18n();

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3 sm:gap-3 sm:px-8 sm:py-3.5">
      <Link
        href="/"
        className="inline-flex min-h-[44px] shrink-0 items-center"
        aria-label="PetaWarga"
      >
        <BrandLogo size="md" />
      </Link>

      <div className="flex items-center gap-2 sm:gap-4">
        <div
          role="group"
          aria-label="Language"
          className="inline-flex rounded-[8px] border border-border bg-background p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => setLocale('id')}
            aria-pressed={locale === 'id'}
            className={`min-h-[30px] rounded-[6px] px-2 transition-colors ${
              locale === 'id'
                ? 'bg-surface text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            ID
          </button>
          <button
            type="button"
            onClick={() => setLocale('en')}
            aria-pressed={locale === 'en'}
            className={`min-h-[30px] rounded-[6px] px-2 transition-colors ${
              locale === 'en'
                ? 'bg-surface text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            EN
          </button>
        </div>
        <Link
          href="/#cara-kerja"
          className="hidden min-h-[44px] items-center text-[13px] font-medium text-muted-foreground hover:text-foreground sm:inline-flex"
        >
          {t('howItWorks')}
        </Link>
        <Link
          href={rightHref}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-border bg-surface px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
        >
          <span>{rightLabel}</span>
          {showArrow && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        </Link>
      </div>
    </header>
  );
}
