'use client';

import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import PublicHeader from '@/components/marketing/public-header';
import { AsyncState } from '@/components/ui/async-state';
import { ApiClientError, verifyAccountEmail } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [error, setError] = useState<string | null>(
    token
      ? null
      : isEn
        ? 'Verification token is missing.'
        : 'Token verifikasi tidak ditemukan.',
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    void verifyAccountEmail(token)
      .then(() => {
        if (active) setStatus('success');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setError(
          err instanceof ApiClientError
            ? err.message
            : isEn
              ? 'Verification link is invalid or expired.'
              : 'Tautan verifikasi tidak valid atau sudah kedaluwarsa.',
        );
      });
    return () => {
      active = false;
    };
  }, [isEn, token]);

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-5xl overflow-hidden bg-surface sm:rounded-[24px] sm:border sm:border-border sm:shadow-sm">
        <PublicHeader rightHref="/workspaces" rightLabel={isEn ? 'Workspaces' : 'Ruang kerja'} />

        <main className="mx-auto max-w-md px-5 py-10 sm:py-14">
          {status === 'loading' ? (
            <AsyncState
              kind="loading"
              title={isEn ? 'Verifying your email...' : 'Memverifikasi email Anda...'}
            />
          ) : status === 'success' ? (
            <div className="space-y-4 rounded-[12px] border border-accent/30 bg-accent-surface p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-accent" aria-hidden="true" />
              <h1 className="text-[20px] font-semibold text-foreground">
                {isEn ? 'Email verified' : 'Email terverifikasi'}
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {isEn
                  ? 'Thank you — your account email is now verified.'
                  : 'Terima kasih — alamat email akun Anda sudah terverifikasi.'}
              </p>
              <Link
                href="/workspaces"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground"
              >
                {isEn ? 'Open workspaces' : 'Buka ruang kerja'}
              </Link>
            </div>
          ) : (
            <AsyncState
              kind="error"
              title={isEn ? 'Verification failed' : 'Verifikasi gagal'}
              description={error ?? undefined}
              action={
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                >
                  {t('loginBtn')}
                </Link>
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}
