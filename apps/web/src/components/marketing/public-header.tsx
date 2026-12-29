'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useI18n } from '@/lib/i18n';

interface PublicHeaderProps {
  rightHref: string;
  rightLabel: string;
  showArrow?: boolean;
  sticky?: boolean;
  showQuickAlerts?: boolean;
}

export default function PublicHeader({
  rightHref,
  rightLabel,
  showArrow = false,
  sticky = false,
  showQuickAlerts = false,
}: PublicHeaderProps) {
  const { locale, setLocale, t } = useI18n();
  const isEn = locale === 'en';

  return (
    <header
      className={`${
        sticky ? 'sticky top-0 z-30 bg-surface/92 backdrop-blur-md' : 'bg-surface'
      } flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:gap-3 sm:px-8 sm:py-3`}
    >
      <Link
        href="/"
        className="inline-flex min-h-[44px] shrink-0 items-center"
        aria-label="PetaWarga"
      >
        <BrandLogo size="md" />
      </Link>

      <div className="flex items-center gap-1.5 sm:gap-3.5">
        {showQuickAlerts && (
          <Link
            href="/#info-insiden"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#B45333]/25 bg-[#FBF0EC] px-2.5 text-[12px] font-semibold text-[#9C4428] transition-colors hover:bg-[#F6E2DA] dark:border-[#E2A288]/30 dark:bg-[#3A231B] dark:text-[#F0B7A0] sm:px-3"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#B45333] dark:bg-[#F0B7A0]" aria-hidden="true" />
            <span>{isEn ? 'Alerts' : 'Insiden'}</span>
          </Link>
        )}

        <Link
          href="/#cara-kerja"
          className="hidden min-h-[44px] items-center text-[13px] font-medium text-muted-foreground hover:text-foreground md:inline-flex"
        >
          {t('howItWorks')}
        </Link>

        {showQuickAlerts && (
          <Link
            href="/#faq"
            className="hidden min-h-[44px] items-center text-[13px] font-medium text-muted-foreground hover:text-foreground md:inline-flex"
          >
            FAQ
          </Link>
        )}

        <div
          role="group"
          aria-label={isEn ? 'Language switcher' : 'Pilihan bahasa'}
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
          href={rightHref}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-border bg-surface px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent-surface sm:min-h-[42px] sm:px-4"
        >
          <span>{rightLabel}</span>
          {showArrow && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        </Link>
      </div>
    </header>
  );
}
