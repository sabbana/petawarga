'use client';

import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useState } from 'react';
import PublicHeader from '@/components/marketing/public-header';
import { AsyncState } from '@/components/ui/async-state';
import { ApiClientError, confirmPasswordReset } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

function ResetPasswordInner() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await confirmPasswordReset(token, newPassword);
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to reset password. Request a new link.'
            : 'Gagal mereset kata sandi. Minta tautan baru.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-5xl overflow-hidden bg-surface sm:rounded-[24px] sm:border sm:border-border sm:shadow-sm">
        <PublicHeader rightHref="/login" rightLabel={t('loginBtn')} />

        <main className="mx-auto max-w-md px-5 py-10 sm:py-14">
          {!token ? (
            <AsyncState
              kind="error"
              title={isEn ? 'Invalid reset link' : 'Tautan reset tidak valid'}
              description={
                isEn
                  ? 'Request a new password reset link from the forgot password page.'
                  : 'Minta tautan reset baru dari halaman lupa kata sandi.'
              }
              action={
                <Link
                  href="/forgot-password"
                  className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                >
                  {isEn ? 'Request new link' : 'Minta tautan baru'}
                </Link>
              }
            />
          ) : done ? (
            <div className="space-y-4 rounded-[12px] border border-accent/30 bg-accent-surface p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-accent" aria-hidden="true" />
              <h1 className="text-[20px] font-semibold text-foreground">
                {isEn ? 'Password updated' : 'Kata sandi diperbarui'}
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {isEn
                  ? 'All active sessions have been signed out for security. Please sign in with your new password.'
                  : 'Semua sesi aktif telah dikeluarkan demi keamanan. Silakan masuk dengan kata sandi baru Anda.'}
              </p>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-5 text-[14px] font-semibold text-primary-foreground"
              >
                {t('loginBtn')}
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-[24px] font-bold tracking-tight text-foreground">
                {isEn ? 'Set a new password' : 'Buat kata sandi baru'}
              </h1>
              <p className="mt-1.5 text-[14px] text-muted-foreground">
                {isEn
                  ? 'Use at least 10 characters. All previous sessions will be revoked.'
                  : 'Minimal 10 karakter. Semua sesi sebelumnya akan dicabut.'}
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {error && (
                  <p
                    role="alert"
                    className="rounded-[10px] border border-destructive/40 bg-destructive-surface px-3.5 py-2.5 text-[13px] text-destructive"
                  >
                    {error}
                  </p>
                )}

                <div>
                  <label
                    htmlFor="reset-password"
                    className="block text-[13px] font-semibold text-foreground"
                  >
                    {isEn ? 'New password (min. 10 characters)' : 'Kata sandi baru (min. 10 karakter)'}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reset-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="block min-h-[46px] w-full rounded-[10px] border border-border bg-surface pr-11 pl-3.5 text-[14px] text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        isEn
                          ? showPassword
                            ? 'Hide password'
                            : 'Show password'
                          : showPassword
                            ? 'Sembunyikan kata sandi'
                            : 'Tampilkan kata sandi'
                      }
                      className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-[10px] text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {submitting
                    ? isEn
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : isEn
                      ? 'Save new password'
                      : 'Simpan kata sandi baru'}
                </button>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}
