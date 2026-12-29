'use client';

import { Eye, EyeOff, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useMemo, useState } from 'react';
import GoogleSsoButton from '@/components/auth/google-sso-button';
import PublicHeader from '@/components/marketing/public-header';
import VillageSceneCard from '@/components/marketing/village-scene-card';
import { ApiClientError, loginAccount } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

function mapOAuthErrorMessage(code: string | null, isEn: boolean): string | null {
  switch (code) {
    case 'google_cancelled':
      return isEn ? 'Google sign-in was cancelled.' : 'Masuk dengan Google dibatalkan.';
    case 'google_email_unverified':
      return isEn
        ? 'Your Google account email is not verified yet.'
        : 'Email akun Google Anda belum terverifikasi.';
    case 'google_state_invalid':
      return isEn
        ? 'Google sign-in session expired. Please try again.'
        : 'Sesi masuk Google kedaluwarsa. Silakan coba lagi.';
    case 'google_account_disabled':
      return isEn ? 'This account is currently disabled.' : 'Akun ini sedang tidak aktif.';
    case 'google_disabled':
      return isEn
        ? 'Google sign-in is not configured on this server.'
        : 'Masuk dengan Google belum diaktifkan di server ini.';
    case 'google_failed':
      return isEn
        ? 'Failed to sign in with Google. Please try again.'
        : 'Gagal masuk dengan Google. Silakan coba lagi.';
    default:
      return null;
  }
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const oauthError = useMemo(
    () => mapOAuthErrorMessage(searchParams.get('error'), isEn),
    [searchParams, isEn],
  );
  const visibleError = error ?? oauthError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginAccount({ email, password });
      router.push('/workspaces');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(
          isEn
            ? 'Failed to connect to the server. Please try again.'
            : 'Gagal terhubung ke server. Coba lagi.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-5xl overflow-hidden bg-surface sm:rounded-[24px] sm:border sm:border-border sm:shadow-sm">
        <PublicHeader rightHref="/" rightLabel={t('homeBtn')} />

        <main className="grid grid-cols-1 gap-5 p-4 sm:gap-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] md:items-center md:gap-10">
          {/* Left soft sage welcome + interactive village illustration */}
          <section className="min-w-0 rounded-[20px] bg-accent-surface/65 p-4 sm:p-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1 text-[12px] font-semibold text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              {isEn ? 'Neighborhood map & live local alerts' : 'Peta kampung & info insiden warga'}
            </p>
            <h2 className="mt-3 text-[24px] leading-[1.18] font-bold tracking-[-0.02em] text-foreground sm:text-[28px]">
              {isEn
                ? 'Know your neighbors, catch every alert.'
                : 'Kenal tetangga, sigap satu kampung.'}
            </h2>
            <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground sm:text-[15px]">
              {isEn
                ? 'Pick up mapping your neighborhood, or pin floods and blocked roads to share verified alerts to WhatsApp.'
                : 'Lanjutkan pemetaan rumah di lingkunganmu, atau tandai banjir & akses putus untuk dibagikan cepat ke grup WA.'}
            </p>
            <div className="mt-4 min-w-0 sm:mt-5">
              <VillageSceneCard compact />
            </div>
          </section>

          {/* Right login form */}
          <section className="min-w-0 px-1 py-2 sm:px-3">
            <h1 className="text-[24px] leading-[1.2] font-bold tracking-[-0.02em] text-foreground sm:text-[26px]">
              {t('loginTitle')}
            </h1>
            <p className="mt-1.5 text-[14px] text-muted-foreground">{t('loginSubtitle')}</p>

            {visibleError && (
              <div
                role="alert"
                className="mt-4 rounded-[10px] border border-destructive/40 bg-surface px-3.5 py-2.5 text-[13px] text-destructive"
              >
                {visibleError}
              </div>
            )}

            <GoogleSsoButton mode="login" />

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={isEn ? 'name@email.test' : 'nama@email.test'}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 block min-h-[46px] w-full rounded-[10px] border border-border bg-surface px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground/70"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  {t('loginTitle') === 'Sign in to PetaWarga' ? 'Password' : 'Kata sandi'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder={
                      t('loginTitle') === 'Sign in to PetaWarga'
                        ? 'Enter password'
                        : 'Masukkan kata sandi'
                    }
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block min-h-[46px] w-full rounded-[10px] border border-border bg-surface pr-11 pl-3.5 text-[14px] text-foreground placeholder:text-muted-foreground/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      t('loginTitle') === 'Sign in to PetaWarga'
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

              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-[13px] font-semibold text-accent hover:underline"
                >
                  {t('loginTitle') === 'Sign in to PetaWarga'
                    ? 'Forgot password?'
                    : 'Lupa kata sandi?'}
                </Link>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {t('loginTitle') === 'Sign in to PetaWarga'
                  ? submitting
                    ? 'Signing in...'
                    : 'Sign in'
                  : submitting
                    ? 'Memproses...'
                    : 'Masuk'}
              </button>
            </form>

            <p className="mt-6 text-center text-[13px] text-muted-foreground">
              {t('loginTitle') === 'Sign in to PetaWarga'
                ? "Don't have an account? "
                : 'Belum punya akun? '}
              <Link href="/register" className="font-semibold text-accent hover:underline">
                {t('loginTitle') === 'Sign in to PetaWarga' ? 'Sign up now' : 'Daftar sekarang'}
              </Link>
            </p>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[12px] text-muted-foreground">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Private homes stay private. Public alerts are opt-in. '
                  : 'Data rumah tetap privat. Info insiden publik hanya atas izin. '}
                <Link href="/privacy" className="underline hover:text-foreground">
                  {t('landingPrivacyLink')}
                </Link>
              </span>
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginPageContent />
    </Suspense>
  );
}
