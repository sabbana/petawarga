'use client';

import type {
  AuditEventDto,
  InvitableWorkspaceRole,
  SharingCategory,
  SharingGrantDto,
  WorkspaceDto,
  WorkspaceInvitationDto,
  WorkspaceMemberDto,
  WorkspaceSharingPolicyDto,
} from '@petawarga/contracts';
import {
  Copy,
  History,
  Link2,
  Lock,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useWorkspaceContext } from '@/components/layout/workspace-context';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  createWorkspaceInvitation,
  getSharingPolicy,
  listAuditEvents,
  listSharingGrants,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  listWorkspaces,
  revokeSharingGrant,
  revokeWorkspaceInvitation,
  revokeWorkspaceMember,
  updateSharingPolicy,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from '@/lib/api-client';
import { formatRole, formatWorkspaceVisibility } from '@/lib/labels';

const SHARING_CATEGORY_OPTIONS: Array<{
  value: SharingCategory;
  label: string;
  description: string;
}> = [
  {
    value: 'BUILDING_GEOMETRY',
    label: 'Geometri & profil bangunan',
    description: 'Lokasi, poligon, dan profil umum bangunan.',
  },
  {
    value: 'HOUSE_DETAILS',
    label: 'Detail rumah & status hunian',
    description: 'Nomor rumah, alamat, dan status dihuni/kosong.',
  },
  {
    value: 'HOUSEHOLDS',
    label: 'Data keluarga / KK',
    description: 'Label keluarga dan hubungan hunian aktif.',
  },
  {
    value: 'FAMILY_MEMBERS',
    label: 'Anggota keluarga',
    description: 'Nama panggilan/tampilan dan relasi dalam keluarga.',
  },
  {
    value: 'PHOTOS',
    label: 'Foto bangunan & rumah',
    description: 'Foto privat terenkripsi (metadata GPS sudah dihapus).',
  },
];

const SHARING_CATEGORY_LABELS: Record<SharingCategory, string> = Object.fromEntries(
  SHARING_CATEGORY_OPTIONS.map((item) => [item.value, item.label]),
) as Record<SharingCategory, string>;

const INVITE_STATUS_LABELS: Record<WorkspaceInvitationDto['status'], string> = {
  PENDING: 'Menunggu',
  ACCEPTED: 'Digunakan',
  REVOKED: 'Dicabut',
  EXPIRED: 'Kedaluwarsa',
};

export default function SettingsPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const toast = useToast();
  const workspaceCtx = useWorkspaceContext();
  const workspaceId = params.workspaceId;

  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitationDto[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventDto[]>([]);
  const [sharingPolicy, setSharingPolicy] = useState<WorkspaceSharingPolicyDto | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<SharingCategory[]>([]);
  const [sharingGrants, setSharingGrants] = useState<SharingGrantDto[]>([]);
  const [grantToRevoke, setGrantToRevoke] = useState<SharingGrantDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [downgradeConfirmOpen, setDowngradeConfirmOpen] = useState(false);
  const [memberToRevoke, setMemberToRevoke] = useState<WorkspaceMemberDto | null>(null);
  const [inviteToRevoke, setInviteToRevoke] = useState<WorkspaceInvitationDto | null>(null);

  const [inviteRole, setInviteRole] = useState<InvitableWorkspaceRole>('VIEWER');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteHours, setInviteHours] = useState(72);
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);

  const canManage = workspace?.role === 'OWNER' || workspace?.role === 'ADMIN';
  const isOwner = workspace?.role === 'OWNER';

  const loadSharingData = useCallback(async (): Promise<void> => {
    const [mRes, iRes, aRes, pRes, gRes] = await Promise.allSettled([
      listWorkspaceMembers(workspaceId),
      listWorkspaceInvitations(workspaceId),
      listAuditEvents(workspaceId),
      getSharingPolicy(workspaceId),
      listSharingGrants(workspaceId),
    ]);
    if (mRes.status === 'fulfilled') setMembers(mRes.value);
    if (iRes.status === 'fulfilled') setInvitations(iRes.value);
    if (aRes.status === 'fulfilled') setAuditEvents(aRes.value);
    if (pRes.status === 'fulfilled') {
      setSharingPolicy(pRes.value);
      setSelectedCategories(pRes.value.allowedCategories);
    }
    if (gRes.status === 'fulfilled') setSharingGrants(gRes.value);
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    void listWorkspaces()
      .then((list) => {
        if (!active) return;
        const found = list.find((w) => w.id === workspaceId) ?? null;
        if (!found) {
          setError('Ruang kerja tidak ditemukan.');
        } else {
          setWorkspace(found);
          if (found.role === 'OWNER' || found.role === 'ADMIN') {
            void loadSharingData();
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err instanceof ApiClientError ? err.message : 'Gagal memuat pengaturan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadSharingData, router, workspaceId]);

  async function handleVisibilityChange(nextVisibility: 'PRIVATE' | 'SHARED'): Promise<void> {
    if (!workspace || !isOwner) return;
    setBusy(true);
    try {
      const updated = await updateWorkspace(workspace.id, workspace.version, {
        visibility: nextVisibility,
      });
      setWorkspace(updated);
      workspaceCtx?.setWorkspace(updated);
      setDowngradeConfirmOpen(false);
      setLatestInviteLink(null);
      toast.success(
        nextVisibility === 'SHARED'
          ? 'Ruang kerja diubah ke mode Berbagi (Undangan).'
          : 'Ruang kerja dikembalikan ke Pribadi. Semua anggota non-pemilik dicabut.',
      );
      await loadSharingData();
    } catch (err) {
      setDowngradeConfirmOpen(false);
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mengubah visibilitas.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInvite(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!workspace) return;
    setBusy(true);
    try {
      const created = await createWorkspaceInvitation(workspace.id, {
        role: inviteRole,
        inviteeEmail: inviteEmail.trim() || null,
        expiresInHours: inviteHours,
      });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const link = `${origin}/invitations/accept?token=${encodeURIComponent(created.inviteToken)}`;
      setLatestInviteLink(link);
      setInviteEmail('');
      toast.success('Tautan undangan sekali pakai berhasil dibuat.');
      await loadSharingData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal membuat undangan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink(): Promise<void> {
    if (!latestInviteLink || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(latestInviteLink);
      toast.success('Tautan undangan disalin.');
    } catch {
      toast.warning('Salin tautan secara manual.');
    }
  }

  async function handleChangeMemberRole(
    memberId: string,
    role: InvitableWorkspaceRole,
  ): Promise<void> {
    setBusy(true);
    try {
      await updateWorkspaceMemberRole(workspaceId, memberId, role);
      toast.success('Peran anggota diperbarui.');
      await loadSharingData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mengubah peran anggota.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRevokeMember(): Promise<void> {
    if (!memberToRevoke) return;
    setBusy(true);
    try {
      await revokeWorkspaceMember(workspaceId, memberToRevoke.id);
      setMemberToRevoke(null);
      toast.success('Akses anggota dicabut.');
      await loadSharingData();
    } catch (err) {
      setMemberToRevoke(null);
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mencabut anggota.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRevokeInvite(): Promise<void> {
    if (!inviteToRevoke) return;
    setBusy(true);
    try {
      await revokeWorkspaceInvitation(workspaceId, inviteToRevoke.id);
      setInviteToRevoke(null);
      toast.success('Undangan dicabut.');
      await loadSharingData();
    } catch (err) {
      setInviteToRevoke(null);
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mencabut undangan.');
    } finally {
      setBusy(false);
    }
  }

  function handleToggleCategory(cat: SharingCategory): void {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  }

  async function handleSaveSharingPolicy(): Promise<void> {
    if (!sharingPolicy || !isOwner) return;
    setBusy(true);
    try {
      const updated = await updateSharingPolicy(
        workspaceId,
        sharingPolicy.version,
        selectedCategories,
      );
      setSharingPolicy(updated);
      setSelectedCategories(updated.allowedCategories);
      toast.success('Kebijakan berbagi kategori berhasil disimpan.');
      await loadSharingData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Gagal menyimpan kebijakan berbagi.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRevokeGrant(): Promise<void> {
    if (!grantToRevoke) return;
    setBusy(true);
    try {
      await revokeSharingGrant(workspaceId, grantToRevoke.id);
      setGrantToRevoke(null);
      toast.success('Persetujuan berbagi dicabut.');
      await loadSharingData();
    } catch (err) {
      setGrantToRevoke(null);
      toast.error(
        err instanceof ApiClientError ? err.message : 'Gagal mencabut persetujuan berbagi.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            Pengaturan
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Ruang kerja, mode berbagi, anggota, dan riwayat keamanan.
          </p>
        </div>

        {loading ? (
          <AsyncState kind="loading" title="Memuat pengaturan..." />
        ) : error ? (
          <AsyncState kind="error" title="Gagal memuat" description={error} />
        ) : workspace ? (
          <>
            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">{workspace.name}</h2>
                  <p className="text-[12px] text-muted-foreground">
                    Peran Anda: {formatRole(workspace.role)}
                  </p>
                </div>
                <StatusBadge tone="accent">
                  {workspace.visibility === 'SHARED' ? (
                    <Users className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  )}
                  {formatWorkspaceVisibility(workspace.visibility)}
                </StatusBadge>
              </div>
            </section>

            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                Visibilitas ruang kerja
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Catatan pribadi, status perkenalan, dan lokasi rumah Anda selalu privat dan tidak
                pernah dibagikan kepada siapa pun, termasuk pemilik ruang kerja.
              </p>

              <div className="mt-3 space-y-2">
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 ${
                    workspace.visibility === 'PRIVATE'
                      ? 'border-accent bg-accent-surface'
                      : 'border-border bg-background'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">Pribadi</p>
                    <p className="text-[12px] text-muted-foreground">
                      Hanya pemilik yang dapat mengakses ruang kerja ini.
                    </p>
                  </div>
                  {workspace.visibility === 'PRIVATE' ? (
                    <StatusBadge tone="known">Aktif</StatusBadge>
                  ) : isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDowngradeConfirmOpen(true)}
                      className="min-h-[36px] rounded-[8px] border border-warning/40 bg-surface px-3 text-[12px] font-semibold text-warning-text hover:bg-warning-surface"
                    >
                      Kembalikan ke Pribadi
                    </button>
                  ) : null}
                </div>

                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 ${
                    workspace.visibility === 'SHARED'
                      ? 'border-accent bg-accent-surface'
                      : 'border-border bg-background'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">Berbagi (Undangan)</p>
                    <p className="text-[12px] text-muted-foreground">
                      Undang anggota terbatas lewat tautan sekali pakai yang kedaluwarsa.
                    </p>
                  </div>
                  {workspace.visibility === 'SHARED' ? (
                    <StatusBadge tone="known">Aktif</StatusBadge>
                  ) : isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void handleVisibilityChange('SHARED');
                      }}
                      className="min-h-[36px] rounded-[8px] bg-primary px-3 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      Aktifkan Berbagi
                    </button>
                  ) : (
                    <StatusBadge tone="unknown">Khusus pemilik</StatusBadge>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-[8px] border border-border bg-background px-3 py-2.5 opacity-60">
                  <div>
                    <p className="text-[13px] font-medium text-foreground">Komunitas tertutup</p>
                    <p className="text-[12px] text-muted-foreground">
                      Tersedia pada tahap berikutnya.
                    </p>
                  </div>
                  <StatusBadge tone="unknown">Nonaktif</StatusBadge>
                </div>
              </div>
            </section>

            {canManage && workspace.visibility === 'SHARED' && (
              <>
                <section className="space-y-3 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                      <ShieldAlert className="h-4 w-4 text-accent" aria-hidden="true" />
                      Kebijakan berbagi per kategori
                    </h2>
                    <StatusBadge tone={selectedCategories.length === 0 ? 'unknown' : 'accent'}>
                      {selectedCategories.length === 0
                        ? 'Tertutup (bawaan)'
                        : `${selectedCategories.length} kategori diizinkan`}
                    </StatusBadge>
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    Berlaku prinsip <strong>bawaan tertutup</strong>: anggota non-pemilik hanya
                    dapat melihat data apabila kategori diizinkan di sini <strong>dan</strong>{' '}
                    persetujuan aktif tercatat untuk data tersebut.
                  </p>
                  <div className="rounded-[8px] border border-warning/35 bg-warning-surface px-3 py-2 text-[12px] text-warning-text">
                    Catatan pribadi, status perkenalan, dan penanda Rumah Saya tidak pernah dapat
                    dibagikan melalui kebijakan ini.
                  </div>

                  <ul className="space-y-2">
                    {SHARING_CATEGORY_OPTIONS.map((opt) => {
                      const checked = selectedCategories.includes(opt.value);
                      return (
                        <li
                          key={opt.value}
                          className={`rounded-[8px] border px-3 py-2.5 ${
                            checked ? 'border-accent bg-accent-surface' : 'border-border bg-background'
                          }`}
                        >
                          <label className="flex cursor-pointer items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!isOwner || busy}
                              onChange={() => handleToggleCategory(opt.value)}
                              className="mt-0.5 h-4 w-4 rounded border-border accent-accent"
                            />
                            <span className="min-w-0">
                              <span className="block text-[13px] font-medium text-foreground">
                                {opt.label}
                              </span>
                              <span className="block text-[11px] text-muted-foreground">
                                {opt.description}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>

                  {isOwner && (
                    <button
                      type="button"
                      disabled={busy || !sharingPolicy}
                      onClick={() => {
                        void handleSaveSharingPolicy();
                      }}
                      className="min-h-[44px] w-full rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:min-h-[38px]"
                    >
                      Simpan kebijakan berbagi
                    </button>
                  )}

                  <div className="space-y-2 border-t border-border pt-3">
                    <h3 className="text-[13px] font-semibold text-foreground">
                      Persetujuan berbagi per data (
                      {sharingGrants.filter((g) => g.revokedAt === null).length} aktif)
                    </h3>
                    {sharingGrants.length === 0 ? (
                      <p className="text-[12px] text-muted-foreground">
                        Belum ada persetujuan per data. Anda dapat mencatatnya dari panel detail
                        bangunan di peta.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {sharingGrants.map((grant) => (
                          <li
                            key={grant.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-3 py-2 text-[12px]"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {SHARING_CATEGORY_LABELS[grant.category]}{' '}
                                {grant.revokedAt && (
                                  <span className="text-[11px] text-destructive">(Dicabut)</span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {grant.recordType} · {grant.authorizationBasis}
                              </p>
                            </div>
                            {isOwner && grant.revokedAt === null && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setGrantToRevoke(grant)}
                                className="rounded-[6px] border border-destructive/30 px-2.5 py-1 text-[11px] font-medium text-destructive hover:bg-destructive-surface"
                              >
                                Cabut
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                <section className="space-y-3 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                  <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                    <Link2 className="h-4 w-4 text-accent" aria-hidden="true" />
                    Undang anggota
                  </h2>
                  <form onSubmit={handleCreateInvite} className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="invite-role"
                        className="block text-[12px] font-medium text-muted-foreground"
                      >
                        Peran
                      </label>
                      <select
                        id="invite-role"
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as InvitableWorkspaceRole)}
                        className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
                      >
                        <option value="VIEWER">Pengamat (Baca saja)</option>
                        <option value="EDITOR">Editor</option>
                        {isOwner && <option value="ADMIN">Admin</option>}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="invite-email"
                        className="block text-[12px] font-medium text-muted-foreground"
                      >
                        Kunci email (opsional)
                      </label>
                      <input
                        id="invite-email"
                        type="email"
                        placeholder="contoh@domain.test"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="invite-hours"
                        className="block text-[12px] font-medium text-muted-foreground"
                      >
                        Kedaluwarsa (jam)
                      </label>
                      <input
                        id="invite-hours"
                        type="number"
                        min={1}
                        max={168}
                        value={inviteHours}
                        onChange={(e) => setInviteHours(Number(e.target.value) || 72)}
                        className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[44px] rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:col-span-3 sm:min-h-[38px]"
                    >
                      Buat tautan undangan
                    </button>
                  </form>

                  {latestInviteLink && (
                    <div className="space-y-2 rounded-[8px] border border-warning/35 bg-warning-surface p-3">
                      <p className="text-[12px] font-medium text-warning-text">
                        Salin sekarang — tautan ini hanya ditampilkan satu kali.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="min-w-0 flex-1 break-all rounded-[6px] bg-surface px-2.5 py-1.5 text-[11px] text-foreground">
                          {latestInviteLink}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void handleCopyLink();
                          }}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-[12px] font-semibold text-foreground"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Salin
                        </button>
                      </div>
                    </div>
                  )}

                  {invitations.length > 0 && (
                    <ul className="space-y-2 border-t border-border pt-3">
                      {invitations.map((inv) => (
                        <li
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-3 py-2 text-[12px]"
                        >
                          <div>
                            <span className="font-semibold text-foreground">
                              {formatRole(inv.role)}
                            </span>
                            {inv.inviteeEmail && (
                              <span className="text-muted-foreground"> · {inv.inviteeEmail}</span>
                            )}
                            <span className="block text-[11px] text-muted-foreground">
                              {INVITE_STATUS_LABELS[inv.status]} · Kedaluwarsa{' '}
                              {new Date(inv.expiresAt).toLocaleString('id-ID')}
                            </span>
                          </div>
                          {inv.status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setInviteToRevoke(inv)}
                              className="rounded-[6px] border border-destructive/30 px-2.5 py-1 text-[11px] font-medium text-destructive hover:bg-destructive-surface"
                            >
                              Cabut
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-3 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                  <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                    <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                    Anggota ({members.filter((m) => m.status === 'ACTIVE').length} aktif)
                  </h2>
                  <ul className="space-y-2">
                    {members.map((m) => (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-3 py-2 text-[13px]"
                      >
                        <div>
                          <p className="font-medium text-foreground">
                            {m.displayName}{' '}
                            {m.status === 'REVOKED' && (
                              <span className="text-[11px] text-destructive">(Dicabut)</span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{formatRole(m.role)}</p>
                        </div>
                        {m.role !== 'OWNER' &&
                          m.status === 'ACTIVE' &&
                          (isOwner || m.role !== 'ADMIN') && (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Peran untuk ${m.displayName}`}
                                value={m.role}
                                disabled={busy}
                                onChange={(e) => {
                                  void handleChangeMemberRole(
                                    m.id,
                                    e.target.value as InvitableWorkspaceRole,
                                  );
                                }}
                                className="min-h-[36px] rounded-[6px] border border-border bg-surface px-2 text-[12px] text-foreground"
                              >
                                <option value="VIEWER">Pengamat</option>
                                <option value="EDITOR">Editor</option>
                                {isOwner && <option value="ADMIN">Admin</option>}
                              </select>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setMemberToRevoke(m)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border border-destructive/30 px-2.5 text-[11px] font-medium text-destructive hover:bg-destructive-surface"
                              >
                                <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                                Cabut
                              </button>
                            </div>
                          )}
                      </li>
                    ))}
                  </ul>
                </section>

                {auditEvents.length > 0 && (
                  <section className="space-y-2 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                    <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                      <History className="h-4 w-4 text-accent" aria-hidden="true" />
                      Riwayat aktivitas keamanan
                    </h2>
                    <ul className="space-y-1.5 text-[12px]">
                      {auditEvents.slice(0, 15).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-background px-2.5 py-1.5"
                        >
                          <span className="font-mono text-[11px] text-foreground">{ev.action}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(ev.createdAt).toLocaleString('id-ID')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}

            <section className="flex flex-wrap gap-2 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <Link
                href={`/workspaces/${workspaceId}/areas`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <MapPinned className="h-4 w-4 text-accent" aria-hidden="true" />
                Kelola area &amp; batas
              </Link>
              <Link
                href="/privacy"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
                Pemberitahuan privasi
              </Link>
            </section>
          </>
        ) : null}

        <ConfirmationDialog
          open={downgradeConfirmOpen}
          tone="warning"
          title="Kembalikan ke mode Pribadi?"
          description="Semua anggota non-pemilik dan tautan undangan yang menunggu akan langsung dicabut."
          callout="Jika mode Berbagi diaktifkan kembali nanti, anggota lama tidak dipulihkan otomatis."
          confirmLabel="Ya, kembalikan ke Pribadi"
          isPending={busy}
          onCancel={() => setDowngradeConfirmOpen(false)}
          onConfirm={() => handleVisibilityChange('PRIVATE')}
        />

        <ConfirmationDialog
          open={memberToRevoke !== null}
          tone="danger"
          title={`Cabut akses ${memberToRevoke?.displayName ?? 'anggota'}?`}
          description="Anggota ini akan langsung kehilangan akses ke ruang kerja dan seluruh fotonya."
          callout="Untuk bergabung kembali, diperlukan tautan undangan baru."
          confirmLabel="Cabut akses"
          isPending={busy}
          onCancel={() => setMemberToRevoke(null)}
          onConfirm={handleConfirmRevokeMember}
        />

        <ConfirmationDialog
          open={inviteToRevoke !== null}
          tone="warning"
          title="Cabut tautan undangan?"
          description="Tautan ini tidak akan lagi dapat digunakan untuk bergabung ke ruang kerja."
          confirmLabel="Cabut undangan"
          isPending={busy}
          onCancel={() => setInviteToRevoke(null)}
          onConfirm={handleConfirmRevokeInvite}
        />

        <ConfirmationDialog
          open={grantToRevoke !== null}
          tone="warning"
          title="Cabut persetujuan berbagi?"
          description="Anggota non-pemilik akan langsung kehilangan akses ke kategori data ini."
          confirmLabel="Cabut persetujuan"
          isPending={busy}
          onCancel={() => setGrantToRevoke(null)}
          onConfirm={handleConfirmRevokeGrant}
        />
      </main>
  );
}
