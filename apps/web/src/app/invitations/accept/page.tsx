'use client';

import { ArrowRight, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useEffect, useState } from 'react';
import PublicHeader from '@/components/marketing/public-header';
import { useToast } from '@/components/ui/toast';
import { acceptInvitation, ApiClientError } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatRole } from '@/lib/labels';

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fromQuery = searchParams.get('token');
    if (fromQuery) setToken(fromQuery);
  }, [searchParams]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setError(
        isEn
          ? 'Please enter an invitation token first.'
          : 'Masukkan token undangan terlebih dahulu.',
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await acceptInvitation(trimmed);
      toast.success(
        isEn
          ? `Successfully joined as ${formatRole(result.role, 'en')}.`
          : `Berhasil bergabung sebagai ${formatRole(result.role, 'id')}.`,
      );
      router.push(`/workspaces/${encodeURIComponent(result.workspaceId)}/map`);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        toast.info(
          isEn
            ? 'Please sign in first to accept this invitation.'
            : 'Silakan masuk ke akun Anda terlebih dahulu untuk menerima undangan.',
        );
        router.push('/login');
        return;
      }
      setError(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to accept invitation.'
            : 'Gagal menerima undangan.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader rightHref="/workspaces" rightLabel={t('workspacesBtn')} />
      <main className="mx-auto max-w-md px-4 py-10">
        <div className="rounded-[12px] border border-border bg-surface p-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-accent-surface text-accent">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-foreground">
            {isEn ? 'Accept invitation' : 'Terima undangan'}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {isEn
              ? 'Join a Shared workspace using a single-use invitation link or token.'
              : 'Bergabung ke ruang kerja Berbagi menggunakan tautan atau token undangan sekali pakai.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-[8px] border border-destructive/40 bg-destructive-surface px-3 py-2 text-[13px] text-destructive"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="invite-token"
                className="block text-[12px] font-medium text-muted-foreground"
              >
                {isEn ? 'Invitation token' : 'Token undangan'}
              </label>
              <input
                id="invite-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={isEn ? 'Paste invitation token' : 'Tempel token undangan'}
                className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 font-mono text-[13px] text-foreground"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[8px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {isEn
                ? submitting
                  ? 'Joining...'
                  : 'Join workspace'
                : submitting
                  ? 'Memproses...'
                  : 'Gabung ke ruang kerja'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-4 text-center text-[12px] text-muted-foreground">
            {isEn ? 'Not signed in yet? ' : 'Belum masuk? '}
            <Link href="/login" className="font-semibold text-accent hover:underline">
              {isEn ? 'Sign in now' : 'Masuk sekarang'}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AcceptInvitationContent />
    </Suspense>
  );
}
