'use client';

import { ArrowRight, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useEffect, useState } from 'react';
import PublicHeader from '@/components/marketing/public-header';
import { useToast } from '@/components/ui/toast';
import { acceptInvitation, ApiClientError } from '@/lib/api-client';
import { formatRole } from '@/lib/labels';

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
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
      setError('Masukkan token undangan terlebih dahulu.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await acceptInvitation(trimmed);
      toast.success(`Berhasil bergabung sebagai ${formatRole(result.role)}.`);
      router.push(`/workspaces/${encodeURIComponent(result.workspaceId)}/map`);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        toast.info('Silakan masuk ke akun Anda terlebih dahulu untuk menerima undangan.');
        router.push('/login');
        return;
      }
      setError(err instanceof ApiClientError ? err.message : 'Gagal menerima undangan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader rightHref="/workspaces" rightLabel="Ruang kerja" />
      <main className="mx-auto max-w-md px-4 py-10">
        <div className="rounded-[18px] border border-border bg-surface p-6 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-accent-surface text-accent">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-foreground">
            Terima undangan
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Bergabung ke ruang kerja Berbagi menggunakan tautan atau token undangan sekali pakai.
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
                Token undangan
              </label>
              <input
                id="invite-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Tempel token undangan"
                className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 font-mono text-[13px] text-foreground"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : 'Gabung ke ruang kerja'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-4 text-center text-[12px] text-muted-foreground">
            Belum masuk?{' '}
            <Link href="/login" className="font-semibold text-accent hover:underline">
              Masuk sekarang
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
