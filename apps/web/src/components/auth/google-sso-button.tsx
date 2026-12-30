'use client';

import { API_PREFIX } from '@petawarga/contracts';
import { useEffect, useState } from 'react';
import { getAuthProviders } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

let cachedGoogleEnabledPromise: Promise<boolean> | null = null;

function resolveGoogleEnabled(): Promise<boolean> {
  if (!cachedGoogleEnabledPromise) {
    cachedGoogleEnabledPromise = getAuthProviders()
      .then((res) => Boolean(res.googleEnabled))
      .catch(() => false);
  }
  return cachedGoogleEnabledPromise;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.32a7.2 7.2 0 0 1 0-4.64v-3.1H1.39a12 12 0 0 0 0 10.84l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l4 3.1A7.16 7.16 0 0 1 12 4.77Z"
      />
    </svg>
  );
}

interface GoogleSsoButtonProps {
  mode: 'login' | 'register';
  nextPath?: string;
}

export default function GoogleSsoButton({
  mode,
  nextPath = '/workspaces',
}: GoogleSsoButtonProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveGoogleEnabled().then((enabled) => {
      if (active) {
        setGoogleEnabled(enabled);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!googleEnabled) {
    return null;
  }

  const href = `${API_PREFIX}/auth/google/start?next=${encodeURIComponent(nextPath)}`;
  const label =
    mode === 'register'
      ? isEn
        ? 'Sign up with Google'
        : 'Daftar dengan Google'
      : isEn
        ? 'Continue with Google'
        : 'Lanjutkan dengan Google';

  return (
    <div className="mt-5">
      <a
        href={href}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[12px] border border-border bg-surface px-4 text-[14px] font-semibold text-foreground shadow-xs transition-colors hover:bg-background"
      >
        <GoogleMark />
        <span>{label}</span>
      </a>

      <div className="mt-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[12px] font-medium text-muted-foreground">
          {mode === 'register'
            ? isEn
              ? 'or sign up with email'
              : 'atau daftar pakai email'
            : isEn
              ? 'or sign in with email'
              : 'atau masuk pakai email'}
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
