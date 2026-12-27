import { ArrowRight, MapPinned } from 'lucide-react';
import Link from 'next/link';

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
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5 sm:px-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-2.5 text-foreground"
        aria-label="PetaWarga Beranda"
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-primary text-primary-foreground shadow-sm">
          <MapPinned className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="text-[19px] font-bold tracking-tight">
          PetaWarga
          <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-baseline" />
        </span>
      </Link>

      <div className="flex items-center gap-3 sm:gap-5">
        <Link
          href="/#cara-kerja"
          className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-muted-foreground hover:text-foreground"
        >
          Cara kerja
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
