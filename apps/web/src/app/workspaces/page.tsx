'use client';

import type { AuthUserDto, WorkspaceDto } from '@petawarga/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import {
  ApiClientError,
  createWorkspace,
  getCurrentUser,
  listWorkspaces,
  logoutAccount,
} from '@/lib/api-client';
import { formatRole, formatWorkspaceVisibility } from '@/lib/labels';

export default function WorkspacesPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load(): Promise<void> {
      try {
        const [me, list] = await Promise.all([getCurrentUser(), listWorkspaces()]);
        if (!active) {
          return;
        }
        setUser(me);
        setWorkspaces(list);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError('Gagal memuat ruang kerja. Coba muat ulang.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const created = await createWorkspace(name);
      setWorkspaces((prev) => [created, ...prev]);
      setName('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Gagal membuat ruang kerja. Periksa koneksi Anda.');
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleLogout(): Promise<void> {
    try {
      await logoutAccount();
      router.push('/login');
    } catch {
      setError('Gagal keluar. Coba lagi.');
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12">
        <p className="text-sm text-slate-600">Memuat ruang kerja...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Ruang Kerja</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {user ? `Halo, ${user.displayName}` : 'Kelola peta lingkungan pribadi Anda'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Keluar
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-medium text-slate-900">Buat ruang kerja privat baru</h2>
        <p className="mt-1 text-xs text-slate-500">
          Satu ruang kerja biasanya untuk satu lingkungan atau RT/RW yang ingin Anda kenali.
        </p>
        <form onSubmit={handleCreate} className="mt-3 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="workspace-name" className="sr-only">
            Nama ruang kerja
          </label>
          <input
            id="workspace-name"
            type="text"
            required
            maxLength={120}
            placeholder="Contoh: Peta Lingkungan Sintetis"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3 text-slate-900 focus:border-green-700 focus:outline-none focus:ring-2 focus:ring-green-700/20"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60"
          >
            {creating ? 'Menyimpan...' : 'Buat'}
          </button>
        </form>
      </section>

      <section className="mt-6 space-y-3" aria-label="Daftar ruang kerja">
        {workspaces.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
            Belum ada ruang kerja. Buat ruang kerja privat pertama Anda di atas.
          </div>
        ) : (
          workspaces.map((ws) => (
            <article
              key={ws.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <h3 className="font-medium text-slate-900">{ws.name}</h3>
                <p className="text-xs text-slate-500">
                  {formatWorkspaceVisibility(ws.visibility)} · {formatRole(ws.role)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/workspaces/${ws.id}/map`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800"
                >
                  Buka Peta
                </Link>
                <Link
                  href={`/workspaces/${ws.id}/areas`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Kelola Area
                </Link>
                <Link
                  href={`/workspaces/${ws.id}/insights`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Ringkasan
                </Link>
              </div>
            </article>
          ))
        )}
      </section>

      <footer className="mt-8 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
        <Link href="/privacy" className="underline hover:text-slate-700">
          Pemberitahuan Privasi & Retensi Data
        </Link>
      </footer>
    </main>
  );
}
