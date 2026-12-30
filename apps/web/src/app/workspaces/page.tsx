'use client';

import type { AuthUserDto, WorkspaceDto } from '@petawarga/contracts';
import {
  AlertTriangle,
  ArrowRight,
  ChartNoAxesColumn,
  Compass,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Plus,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { BrandLogo } from '@/components/ui/brand-logo';
import { PageHeader } from '@/components/ui/page-header';
import { useToast } from '@/components/ui/toast';
import { WorkspaceMapThumb } from '@/components/workspace-map-thumb';
import {
  ApiClientError,
  createWorkspace,
  getCurrentUser,
  listWorkspaces,
  logoutAccount,
  resendAccountVerification,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0] ?? '').join('') || 'PW').toUpperCase();
}

export default function WorkspacesPage() {
  const router = useRouter();
  const toast = useToast();
  const { locale, t } = useI18n();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isEn = locale === 'en';
  const formatVis = (v: WorkspaceDto['visibility']): string =>
    v === 'SHARED' ? t('visShared') : v === 'COMMUNITY' ? t('visCommunity') : t('visPrivate');
  const formatRol = (r: WorkspaceDto['role']): string =>
    r === 'OWNER'
      ? t('roleOwner')
      : r === 'ADMIN'
        ? t('roleAdmin')
        : r === 'EDITOR'
          ? t('roleEditor')
          : t('roleViewer');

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
        setError(
          isEn
            ? 'Failed to load workspaces. Please reload.'
            : 'Gagal memuat workspace. Coba muat ulang.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isEn, router]);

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
      toast.success(isEn ? 'Workspace created.' : 'Workspace berhasil dibuat.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.message);
      } else {
        setModalError(
          isEn
            ? 'Failed to create workspace. Check your connection.'
            : 'Gagal membuat workspace. Periksa koneksi Anda.',
        );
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
      toast.error(isEn ? 'Failed to sign out. Please try again.' : 'Gagal keluar. Coba lagi.');
    }
  }

  function openCreateDialog(): void {
    setModalError(null);
    setDialogOpen(true);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Standard full-width top bar matching AppShell */}
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center rounded-[8px]"
            aria-label="PetaWarga"
          >
            <BrandLogo size="sm" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {user && (
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-surface text-[11px] font-semibold text-accent"
                >
                  {getInitials(user.displayName)}
                </span>
                <span className="hidden max-w-[180px] truncate text-[13px] font-medium text-foreground sm:inline">
                  {user.displayName}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                void handleLogout();
              }}
              className="pw-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-transparent px-2.5 text-[13px] font-medium text-muted-foreground hover:border-border hover:bg-surface-muted hover:text-foreground sm:min-h-[36px]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t('logoutBtn')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          title={t('workspacesTitle')}
          subtitle={t('workspacesSubtitle')}
          actions={
            <>
              <Link
                href="/community"
                className="pw-pressable inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[38px]"
              >
                <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{locale === 'en' ? 'Communities' : 'Komunitas'}</span>
              </Link>
              <button
                type="button"
                onClick={openCreateDialog}
                className="pw-pressable inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:min-h-[38px]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('createWorkspaceBtn')}</span>
              </button>
            </>
          }
        />

        {user && !user.emailVerifiedAt && !verifyBannerDismissed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning/40 bg-warning-surface px-4 py-2.5 text-[12px] text-foreground"
          >
            <span>
              {isEn
                ? 'Your email is not verified yet. Verify your email to ensure smooth password recovery.'
                : 'Email Anda belum terverifikasi. Verifikasi email untuk kelancaran pemulihan kata sandi.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={resendingVerify}
                onClick={() => {
                  setResendingVerify(true);
                  void resendAccountVerification()
                    .then((res) => {
                      toast.info(
                        res.sent
                          ? isEn
                            ? 'Verification email sent.'
                            : 'Email verifikasi telah dikirim.'
                          : isEn
                            ? 'Email delivery is currently disabled on this environment.'
                            : 'Pengiriman email belum aktif di lingkungan ini.',
                      );
                    })
                    .catch((err) => {
                      toast.error(
                        err instanceof ApiClientError
                          ? err.message
                          : isEn
                            ? 'Failed to send verification email.'
                            : 'Gagal mengirim email verifikasi.',
                      );
                    })
                    .finally(() => setResendingVerify(false));
                }}
                className="min-h-[34px] rounded-[6px] border border-warning/50 bg-surface px-3 text-[12px] font-semibold text-foreground hover:bg-background disabled:opacity-50"
              >
                {resendingVerify
                  ? '...'
                  : isEn
                    ? 'Resend verification'
                    : 'Kirim ulang verifikasi'}
              </button>
              <button
                type="button"
                aria-label={isEn ? 'Dismiss verification notice' : 'Tutup pemberitahuan verifikasi'}
                onClick={() => setVerifyBannerDismissed(true)}
                className="pw-pressable inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-surface sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[10px] border border-destructive/40 bg-destructive-surface px-4 py-3 text-[13px] text-destructive"
          >
            {error}
          </div>
        )}

        {/* Workspace list */}
        <section aria-label={isEn ? 'Workspace list' : 'Daftar workspace'} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-foreground">{t('yourWorkspaces')}</h2>
            {!loading && (
              <span className="text-[12px] text-muted-foreground tabular-nums">
                {workspaces.length}{' '}
                {isEn ? (workspaces.length === 1 ? 'workspace' : 'workspaces') : 'workspace'}
              </span>
            )}
          </div>

          {loading ? (
            <AsyncState
              kind="loading"
              title={isEn ? 'Loading workspaces...' : 'Memuat workspace...'}
            />
          ) : workspaces.length === 0 ? (
            <AsyncState
              kind="empty"
              title={isEn ? 'No workspaces yet' : 'Belum ada workspace'}
              description={
                isEn
                  ? 'Create your first private workspace to start mapping houses nearby.'
                  : 'Buat workspace privat pertama Anda untuk mulai memetakan rumah di lingkungan terdekat.'
              }
              action={
                <button
                  type="button"
                  onClick={openCreateDialog}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-5 text-[13px] font-semibold text-primary-foreground sm:min-h-[38px]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t('createWorkspaceBtn')}</span>
                </button>
              }
            />
          ) : (
            <div className="space-y-4">
              {workspaces.map((ws) => (
                <article
                  key={ws.id}
                  className="pw-card-interactive flex flex-col overflow-hidden rounded-[12px] border border-border bg-surface sm:flex-row"
                >
                  <WorkspaceMapThumb />

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="pw-type-panel-title truncate">{ws.name}</h3>
                        <StatusBadge tone="accent">
                          {ws.visibility === 'SHARED' ? (
                            <Users className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Lock className="h-3 w-3" aria-hidden="true" />
                          )}
                          {formatVis(ws.visibility)}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatRol(ws.role)}</span>
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {/* Primary map entry points */}
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/workspaces/${ws.id}/map`}
                          className="pw-pressable inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:min-h-[38px] sm:flex-none"
                        >
                          <MapIcon className="h-4 w-4" aria-hidden="true" />
                          <span>{t('openMapBtn')}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/workspaces/${ws.id}/map?layer=incidents`}
                          className="pw-pressable inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-destructive/30 bg-destructive-surface px-3.5 text-[13px] font-semibold text-destructive hover:opacity-92 sm:min-h-[38px] sm:flex-none"
                        >
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          <span>{t('openIncidentMapBtn')}</span>
                          {(ws.pendingIncidentCount ?? 0) > 0 && (
                            <span className="pw-badge-pulse inline-flex items-center rounded-full bg-destructive px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums text-destructive-foreground">
                              {ws.pendingIncidentCount}
                            </span>
                          )}
                        </Link>
                      </div>

                      {/* Secondary management shortcuts */}
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2.5">
                        <Link
                          href={`/workspaces/${ws.id}/areas`}
                          className="pw-pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:min-h-[34px]"
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('manageAreasShort')}</span>
                        </Link>
                        <Link
                          href={`/workspaces/${ws.id}/insights`}
                          className="pw-pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:min-h-[34px]"
                        >
                          <ChartNoAxesColumn className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('summaryBtn')}</span>
                        </Link>
                        <Link
                          href={`/workspaces/${ws.id}/settings`}
                          className="pw-pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:min-h-[34px]"
                        >
                          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('navSettings')}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>
              {isEn
                ? 'New workspaces start private by default.'
                : 'Workspace baru bersifat privat.'}
            </span>
          </span>
          <Link href="/privacy" className="underline hover:text-foreground">
            {isEn ? 'Privacy & Retention Notice' : 'Pemberitahuan Privasi & Retensi Data'}
          </Link>
        </footer>
      </main>

      {/* Create Workspace Modal Dialog (bottom sheet on mobile for thumb reach) */}
      {dialogOpen && (
        <div
          className="pw-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setDialogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-ws-title"
            className="pw-dialog-in w-full max-w-md rounded-t-[20px] border border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[var(--pw-shadow-floating)] sm:rounded-[16px] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-center sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="create-ws-title" className="pw-type-panel-title">
                  {isEn ? 'Create new workspace' : 'Buat workspace baru'}
                </h2>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {isEn
                    ? 'Workspaces start private — only you can access them.'
                    : 'Workspace dimulai secara privat — hanya Anda yang dapat mengaksesnya.'}
                </p>
              </div>
              <button
                type="button"
                aria-label={isEn ? 'Close dialog' : 'Tutup dialog'}
                onClick={() => setDialogOpen(false)}
                className="pw-pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="mt-4 rounded-[8px] border border-destructive/40 bg-destructive-surface px-3 py-2 text-[13px] text-destructive"
              >
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="workspace-name"
                  className="block text-[13px] font-medium text-foreground"
                >
                  {isEn ? 'Workspace name' : 'Nama workspace'}
                </label>
                <input
                  ref={inputRef}
                  id="workspace-name"
                  type="text"
                  required
                  maxLength={120}
                  placeholder={isEn ? 'e.g. RT 01 Neighborhood' : 'Contoh: Lingkungan RT 01'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground placeholder:text-muted-foreground/70 sm:min-h-[38px]"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setDialogOpen(false)}
                  className="pw-pressable inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-border bg-surface px-4 text-[13px] font-medium text-foreground hover:bg-surface-muted sm:min-h-[38px]"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="pw-pressable inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-primary px-5 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 disabled:opacity-60 sm:min-h-[38px]"
                >
                  {creating ? (isEn ? 'Saving...' : 'Menyimpan...') : isEn ? 'Create' : 'Buat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
