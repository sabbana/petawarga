'use client';

import type { AuthUserDto, WorkspaceDto } from '@petawarga/contracts';
import {
  ArrowRight,
  ChartNoAxesColumn,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Plus,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useToast } from '@/components/ui/toast';
import { WorkspaceMapThumb } from '@/components/workspace-map-thumb';
import {
  ApiClientError,
  createWorkspace,
  getCurrentUser,
  listWorkspaces,
  logoutAccount,
} from '@/lib/api-client';
import { formatRole, formatWorkspaceVisibility } from '@/lib/labels';
import { useI18n } from '@/lib/i18n';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0] ?? '').join('') || 'PW').toUpperCase();
}

export default function WorkspacesPage() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useI18n();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    async function load(): Promise<void> {
      try {
        const [me, list] = await Promise.all([getCurrentUser(), listWorkspaces()]);
        if (!active) return;
        setUser(me);
        setWorkspaces(list);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError('Gagal memuat ruang kerja. Coba muat ulang.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!dialogOpen) return;
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setDialogOpen(false);
        setModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialogOpen]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setModalError(null);
    setCreating(true);
    try {
      const created = await createWorkspace(name);
      setWorkspaces((prev) => [created, ...prev]);
      setName('');
      setDialogOpen(false);
      toast.success('Ruang kerja berhasil dibuat.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.message);
      } else {
        setModalError('Gagal membuat ruang kerja. Periksa koneksi Anda.');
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
      toast.error('Gagal keluar. Coba lagi.');
    }
  }

  function openCreateDialog(): void {
    setModalError(null);
    setDialogOpen(true);
  }

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-5xl overflow-hidden bg-surface sm:rounded-[22px] sm:border sm:border-border sm:shadow-sm">
        {/* Application Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5 sm:px-8">
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center"
            aria-label="PetaWarga Ruang kerja"
          >
            <BrandLogo size="md" />
          </Link>

          <div className="flex items-center gap-3 sm:gap-4">
            {user && (
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-surface text-[12px] font-semibold text-accent"
                >
                  {getInitials(user.displayName)}
                </span>
                <span className="hidden max-w-[180px] truncate text-[13px] font-semibold text-foreground sm:inline">
                  {user.displayName}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                void handleLogout();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t('logoutBtn')}</span>
            </button>
          </div>
        </header>

        <main className="px-5 py-7 sm:px-8 sm:py-8">
          {/* Title & primary action */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-foreground sm:text-[28px] sm:leading-[34px]">
                {t('workspacesTitle')}
              </h1>
              <p className="mt-1 text-[14px] text-muted-foreground">
                {t('workspacesSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateDialog}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('createWorkspaceBtn')}</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-[10px] border border-destructive/40 bg-surface px-4 py-3 text-[13px] text-destructive"
            >
              {error}
            </div>
          )}

          {/* Workspace list */}
          <section className="mt-7" aria-label="Daftar ruang kerja">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-foreground">Ruang kerja Anda</h2>
              {!loading && (
                <span className="text-[13px] text-muted-foreground">
                  {workspaces.length} ruang kerja
                </span>
              )}
            </div>

            {loading ? (
              <AsyncState kind="loading" title="Memuat ruang kerja..." />
            ) : workspaces.length === 0 ? (
              <AsyncState
                kind="empty"
                title="Belum ada ruang kerja"
                description="Buat ruang kerja privat pertama Anda untuk mulai memetakan rumah di lingkungan terdekat."
                action={
                  <button
                    type="button"
                    onClick={openCreateDialog}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-primary px-5 text-[13px] font-semibold text-primary-foreground"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Buat ruang kerja</span>
                  </button>
                }
              />
            ) : (
              <div className="space-y-4">
                {workspaces.map((ws) => (
                  <article
                    key={ws.id}
                    className="flex flex-col overflow-hidden rounded-[16px] border border-border bg-surface shadow-sm sm:flex-row"
                  >
                    <WorkspaceMapThumb />

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-5 p-5 sm:p-6">
                      <div>
                        <h3 className="truncate text-[20px] font-bold tracking-[-0.015em] text-foreground">
                          {ws.name}
                        </h3>
                        <div className="mt-2.5 flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-accent-surface px-2.5 py-1 text-[12px] font-semibold text-accent">
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{formatWorkspaceVisibility(ws.visibility)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                            <User className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{formatRole(ws.role)}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <Link
                          href={`/workspaces/${ws.id}/map`}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                        >
                          <MapIcon className="h-4 w-4" aria-hidden="true" />
                          <span>Buka peta</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/workspaces/${ws.id}/areas`}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-accent-surface/60"
                        >
                          <Layers className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span>Kelola area</span>
                        </Link>
                        <Link
                          href={`/workspaces/${ws.id}/insights`}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-accent-surface/60"
                        >
                          <ChartNoAxesColumn
                            className="h-4 w-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span>Ringkasan</span>
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Footer */}
          <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[12px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Ruang kerja baru bersifat privat.</span>
            </span>
            <Link href="/privacy" className="underline hover:text-foreground">
              Pemberitahuan Privasi &amp; Retensi Data
            </Link>
          </footer>
        </main>
      </div>

      {/* Create Workspace Modal Dialog */}
      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDialogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-ws-title"
            className="w-full max-w-md rounded-[16px] border border-border bg-surface p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="create-ws-title" className="text-[18px] font-bold text-foreground">
                  Buat ruang kerja baru
                </h2>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Ruang kerja dimulai secara privat — hanya Anda yang dapat mengaksesnya.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setDialogOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="mt-4 rounded-[8px] border border-destructive/40 bg-surface px-3 py-2 text-[13px] text-destructive"
              >
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="workspace-name"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Nama ruang kerja
                </label>
                <input
                  ref={inputRef}
                  id="workspace-name"
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Contoh: Lingkungan RT 01"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 block min-h-[46px] w-full rounded-[10px] border border-border bg-background px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground/70"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDialogOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-[13px] font-medium text-foreground hover:bg-background"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-5 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
                >
                  {creating ? 'Menyimpan...' : 'Buat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
