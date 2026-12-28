'use client';

import { ArrowLeft, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import PublicHeader from '@/components/marketing/public-header';
import { ApiClientError, requestPasswordReset } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to send request. Please try again.'
            : 'Gagal mengirim permintaan. Silakan coba lagi.',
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
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Back to sign in' : 'Kembali ke halaman masuk'}</span>
          </Link>

          <h1 className="mt-4 text-[24px] font-bold tracking-tight text-foreground">
            {isEn ? 'Reset your password' : 'Reset kata sandi'}
          </h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground">
            {isEn
              ? 'Enter your account email and we will send a single-use link valid for 30 minutes.'
              : 'Masukkan email akun Anda untuk menerima tautan reset sekali pakai (berlaku 30 menit).'}
          </p>

          {sent ? (
            <div
              role="status"
              className="mt-6 space-y-2 rounded-[12px] border border-accent/30 bg-accent-surface p-4 text-[13px] text-foreground"
            >
              <p className="flex items-center gap-2 font-semibold text-accent">
                <MailCheck className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Check your inbox' : 'Periksa kotak masuk Anda'}</span>
              </p>
              <p className="text-muted-foreground">
                {isEn
                  ? 'If that email is registered, a password reset link has been sent.'
                  : 'Jika email tersebut terdaftar, tautan reset kata sandi telah dikirim.'}
              </p>
            </div>
          ) : (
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
                  htmlFor="forgot-email"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isEn ? 'name@email.test' : 'nama@email.test'}
                  className="mt-1.5 block min-h-[46px] w-full rounded-[10px] border border-border bg-surface px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground/70"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {submitting
                  ? isEn
                    ? 'Sending...'
                    : 'Mengirim...'
                  : isEn
                    ? 'Send reset link'
                    : 'Kirim tautan reset'}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
