'use client';

import {
  ArrowLeft,
  Clock,
  FileWarning,
  Home,
  Lock,
  LogIn,
  Map,
  MapPinOff,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useI18n } from '@/lib/i18n';

export type HttpErrorCode = 400 | 401 | 403 | 404 | 429 | 500 | 503;

interface ErrorSpec {
  subtitleId: string;
  subtitleEn: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  icon: LucideIcon;
  tone: 'primary' | 'warning';
}

export const ERROR_SPECS: Record<HttpErrorCode, ErrorSpec> = {
  404: {
    subtitleId: 'Halaman tidak ditemukan',
    subtitleEn: 'Page not found',
    titleId: 'Sepertinya kita tersesat.',
    titleEn: 'Looks like we got lost.',
    bodyId:
      'Halaman yang Anda cari mungkin sudah dipindahkan, dihapus, atau alamatnya tidak tepat. Mari kembali ke ruang kerja Anda.',
    bodyEn:
      'The page you are looking for may have been moved, deleted, or the address is incorrect. Let’s head back to your workspace.',
    icon: MapPinOff,
    tone: 'primary',
  },
  400: {
    subtitleId: 'Permintaan tidak valid',
    subtitleEn: 'Invalid request',
    titleId: 'Ada yang perlu diperiksa.',
    titleEn: 'Something needs checking.',
    bodyId:
      'Permintaan tidak dapat diproses. Periksa kembali informasi yang Anda masukkan, lalu coba lagi.',
    bodyEn:
      'The request could not be processed. Please review the information you entered and try again.',
    icon: FileWarning,
    tone: 'warning',
  },
  401: {
    subtitleId: 'Autentikasi diperlukan',
    subtitleEn: 'Authentication required',
    titleId: 'Silakan masuk kembali.',
    titleEn: 'Please sign in again.',
    bodyId: 'Anda perlu masuk untuk melanjutkan. Sesi Anda mungkin sudah berakhir.',
    bodyEn: 'You need to sign in to continue. Your session may have expired.',
    icon: Lock,
    tone: 'warning',
  },
  403: {
    subtitleId: 'Akses dibatasi',
    subtitleEn: 'Access restricted',
    titleId: 'Ruang ini bersifat pribadi.',
    titleEn: 'This space is private.',
    bodyId:
      'Anda tidak memiliki izin untuk membuka halaman ini. Kembali ke ruang kerja yang dapat Anda akses.',
    bodyEn:
      'You do not have permission to view this page. Return to a workspace you can access.',
    icon: ShieldAlert,
    tone: 'warning',
  },
  429: {
    subtitleId: 'Terlalu banyak permintaan',
    subtitleEn: 'Too many requests',
    titleId: 'Kita jeda sebentar, ya.',
    titleEn: 'Let’s pause for a moment.',
    bodyId:
      'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Tunggu sesuai waktu yang disarankan, lalu coba kembali.',
    bodyEn:
      'You sent too many requests in a short time. Please wait a moment and try again.',
    icon: Clock,
    tone: 'warning',
  },
  500: {
    subtitleId: 'Gangguan server',
    subtitleEn: 'Server error',
    titleId: 'Maaf, ada gangguan.',
    titleEn: 'Sorry, something went wrong.',
    bodyId: 'Terjadi kesalahan pada sistem kami. Coba muat ulang halaman beberapa saat lagi.',
    bodyEn: 'An unexpected error occurred on our side. Please try reloading in a moment.',
    icon: ServerCrash,
    tone: 'primary',
  },
  503: {
    subtitleId: 'Layanan sementara tidak tersedia',
    subtitleEn: 'Service unavailable',
    titleId: 'Layanan sedang disiapkan.',
    titleEn: 'Service is temporarily unavailable.',
    bodyId:
      'Sistem sedang dalam pemeliharaan singkat atau sibuk. Silakan coba kembali beberapa saat lagi.',
    bodyEn:
      'The system is briefly under maintenance or busy. Please try again shortly.',
    icon: Wrench,
    tone: 'warning',
  },
};

function ErrorMapIllustration({
  code,
  icon: Icon,
  tone,
}: {
  code: HttpErrorCode;
  icon: LucideIcon;
  tone: 'primary' | 'warning';
}) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-[22px] border border-border bg-accent-surface"
    >
      {/* Schematic neighborhood map background using semantic theme tokens */}
      <svg
        viewBox="0 0 320 320"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="320" height="320" className="fill-accent-surface" />
        {/* Soft parcel tint */}
        <polygon points="36,36 286,28 294,268 24,274" className="fill-accent/10" />
        {/* Building blocks */}
        <rect x="64" y="42" width="52" height="38" rx="4" className="fill-muted-foreground/20" />
        <rect x="138" y="34" width="58" height="44" rx="4" className="fill-muted-foreground/20" />
        <rect x="214" y="54" width="44" height="34" rx="4" className="fill-muted-foreground/20" />
        <rect x="42" y="128" width="48" height="40" rx="4" className="fill-muted-foreground/20" />
        <rect x="228" y="124" width="46" height="44" rx="4" className="fill-muted-foreground/20" />
        <rect x="52" y="218" width="44" height="36" rx="4" className="fill-muted-foreground/20" />
        <rect x="130" y="236" width="58" height="34" rx="4" className="fill-muted-foreground/20" />
        <rect x="232" y="228" width="54" height="38" rx="4" className="fill-muted-foreground/20" />

        {/* Roads */}
        <path
          d="M0 98 L320 112 M0 202 L320 184 M104 0 L118 320 M212 0 L196 320"
          className="stroke-surface"
          strokeWidth="12"
        />
        {/* Dashed area boundary */}
        <polygon
          points="32,34 288,24 298,274 20,278"
          fill="none"
          className="stroke-foreground/30"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        {/* Subtle map corner dots */}
        <circle cx="52" cy="48" r="3" className="fill-accent/45" />
        <circle cx="68" cy="48" r="3" className="fill-accent/35" />
        <circle cx="84" cy="48" r="3" className="fill-accent/25" />
        <circle cx="232" cy="264" r="3" className="fill-accent/45" />
        <circle cx="248" cy="264" r="3" className="fill-accent/35" />
        <circle cx="264" cy="264" r="3" className="fill-accent/25" />
      </svg>

      {/* Center icon tile + status code */}
      <div className="relative z-10 flex h-full flex-col items-center justify-center pt-5">
        <div
          className={`flex h-20 w-20 items-center justify-center rounded-[20px] border-4 border-surface shadow-[0_12px_28px_-10px_rgba(23,46,38,0.28)] ${
            tone === 'warning'
              ? 'bg-warning text-warning-foreground'
              : 'bg-primary text-primary-foreground'
          }`}
        >
          <Icon className="h-8 w-8" strokeWidth={1.9} />
        </div>
        <p className="mt-4 text-[44px] leading-none font-bold tracking-[-0.04em] text-foreground/80 tabular-nums">
          {code}
        </p>
      </div>
    </div>
  );
}

export interface ErrorPageViewProps {
  code: HttpErrorCode;
  referenceCode?: string;
  onRetry?: () => void;
}

export default function ErrorPageView({
  code,
  referenceCode,
  onRetry,
}: ErrorPageViewProps) {
  const router = useRouter();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const spec = ERROR_SPECS[code];

  const subtitle = isEn ? spec.subtitleEn : spec.subtitleId;
  const title = isEn ? spec.titleEn : spec.titleId;
  const body = isEn ? spec.bodyEn : spec.bodyId;

  const refText = referenceCode
    ? `HTTP ${code} · ${referenceCode}`
    : `HTTP ${code}`;

  function renderActions() {
    if (code === 400) {
      return (
        <>
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Review input' : 'Periksa kembali'}</span>
          </button>
          <Link
            href="/workspaces"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Go to workspaces' : 'Ke ruang kerja'}</span>
          </Link>
        </>
      );
    }

    if (code === 401) {
      return (
        <>
          <Link
            href="/login"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Sign in again' : 'Masuk kembali'}</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Back to home' : 'Ke beranda'}</span>
          </Link>
        </>
      );
    }

    if (code === 429) {
      return (
        <Link
          href="/workspaces"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Map className="h-4 w-4" aria-hidden="true" />
          <span>{isEn ? 'Go to workspaces' : 'Ke ruang kerja'}</span>
        </Link>
      );
    }

    if (code === 500 || code === 503) {
      return (
        <>
          <button
            type="button"
            onClick={() => (onRetry ? onRetry() : window.location.reload())}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Try again' : 'Coba lagi'}</span>
          </button>
          <Link
            href={code === 503 ? '/' : '/workspaces'}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
          >
            {code === 503 ? (
              <Home className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Map className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {code === 503
                ? isEn
                  ? 'Back to home'
                  : 'Ke beranda'
                : isEn
                  ? 'Go to workspaces'
                  : 'Ke ruang kerja'}
            </span>
          </Link>
        </>
      );
    }

    // 404 & 403 share workspace + previous page actions.
    return (
      <>
        <Link
          href="/workspaces"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Map className="h-4 w-4" aria-hidden="true" />
          <span>{isEn ? 'Back to workspaces' : 'Kembali ke ruang kerja'}</span>
        </Link>
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{isEn ? 'Previous page' : 'Halaman sebelumnya'}</span>
        </button>
      </>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 sm:px-6">
      <div className="w-full max-w-4xl overflow-hidden rounded-[22px] border border-border bg-surface shadow-sm">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-border px-5 sm:px-7">
          <Link
            href="/"
            aria-label="PetaWarga"
            className="inline-flex min-h-[44px] items-center rounded-[8px]"
          >
            <BrandLogo size="sm" />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Home' : 'Beranda'}</span>
          </Link>
        </header>

        <main className="grid items-center gap-8 px-6 py-10 sm:px-9 sm:py-12 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[minmax(0,1fr)_310px]">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-accent">
              <span className="inline-block h-[1.5px] w-6 bg-foreground/60" aria-hidden="true" />
              <span>
                Error {code} · {subtitle}
              </span>
            </p>
            <h1 className="mt-4 text-[30px] leading-[1.12] font-bold tracking-[-0.03em] text-foreground sm:text-[38px]">
              {title}
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-[1.6] text-muted-foreground">{body}</p>
            <div className="mt-7 flex flex-wrap gap-2.5">{renderActions()}</div>
          </div>

          <div className="min-w-0">
            <ErrorMapIllustration code={code} icon={spec.icon} tone={spec.tone} />
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-4 text-[12px] text-muted-foreground sm:px-7">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>PetaWarga</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums">
            {isEn ? 'Reference code:' : 'Kode referensi:'} {refText}
          </span>
        </footer>
      </div>
    </div>
  );
}
