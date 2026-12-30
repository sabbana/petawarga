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
      } border-b border-border`}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 sm:py-3">
        {/* Left: Brand */}
        <Link
          href="/"
          className="inline-flex min-h-[42px] shrink-0 items-center"
          aria-label="PetaWarga"
        >
          <BrandLogo size="md" />
        </Link>

        {/* Center: Navigation links with generous spacing (desktop) */}
        {showQuickAlerts && (
          <nav
            aria-label={isEn ? 'Primary navigation' : 'Navigasi utama'}
            className="hidden items-center gap-7 md:flex"
          >
            <Link
              href="/#info-insiden"
              className="inline-flex min-h-[40px] items-center gap-2 text-[14px] font-semibold text-foreground transition-colors hover:text-destructive"
            >
              <span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true" />
              <span>{isEn ? 'Alerts' : 'Insiden'}</span>
            </Link>
            <Link
              href="/#cara-kerja"
              className="inline-flex min-h-[40px] items-center text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t('howItWorks')}
            </Link>
            <Link
              href="/#faq"
              className="inline-flex min-h-[40px] items-center text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              FAQ
            </Link>
          </nav>
        )}

        {/* Right: Quick alerts (tablet) + Language switcher + Auth CTA */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3.5">
          {showQuickAlerts && (
            <Link
              href="/#info-insiden"
              className="hidden min-h-[36px] items-center gap-1.5 rounded-full border border-destructive/25 bg-destructive-surface px-3 text-[13px] font-semibold text-destructive transition-opacity hover:opacity-90 sm:inline-flex md:hidden"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden="true" />
              <span>{isEn ? 'Alerts' : 'Insiden'}</span>
            </Link>
          )}

          <div
            role="group"
            aria-label={isEn ? 'Language switcher' : 'Pilihan bahasa'}
            className="inline-flex rounded-[9px] border border-border bg-background p-0.5 text-[12px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale('id')}
              aria-pressed={locale === 'id'}
              className={`min-h-[30px] rounded-[7px] px-2.5 transition-colors ${
                locale === 'id'
                  ? 'bg-surface text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`min-h-[30px] rounded-[7px] px-2.5 transition-colors ${
                locale === 'en'
                  ? 'bg-surface text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              EN
            </button>
          </div>

          <Link
            href={rightHref}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-border bg-surface px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface sm:min-h-[40px] sm:px-4"
          >
            <span>{rightLabel}</span>
            {showArrow && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          </Link>
        </div>
      </div>
    </header>
  );
}
