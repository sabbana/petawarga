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
  Download,
  History,
  Link2,
  Lock,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import AppearanceSettingsSection from '@/components/appearance-settings-section';
import CommunityModerationPanel from '@/components/community-moderation-panel';
import MarkerTransferPanel from '@/components/marker-transfer-panel';
import NotificationSettingsPanel from '@/components/notification-settings-panel';
import { useWorkspaceContext } from '@/components/layout/workspace-context';
import { useI18n } from '@/lib/i18n';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  archiveWorkspace,
  createWorkspaceInvitation,
  downloadFullWorkspaceBackup,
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
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
}> = [
  {
    value: 'BUILDING_GEOMETRY',
    labelId: 'Geometri & profil bangunan',
    labelEn: 'Building geometry & profile',
    descId: 'Lokasi, poligon, dan profil umum bangunan.',
    descEn: 'Location, polygon, and general building profile.',
  },
  {
    value: 'HOUSE_DETAILS',
    labelId: 'Detail rumah & status hunian',
    labelEn: 'House details & occupancy',
    descId: 'Nomor rumah, alamat, dan status dihuni/kosong.',
    descEn: 'House number, address, and occupied/vacant status.',
  },
  {
    value: 'HOUSEHOLDS',
    labelId: 'Data keluarga / KK',
    labelEn: 'Households',
    descId: 'Label keluarga dan hubungan hunian aktif.',
    descEn: 'Household labels and active occupancy relationships.',
  },
  {
    value: 'FAMILY_MEMBERS',
    labelId: 'Anggota keluarga',
    labelEn: 'Family members',
    descId: 'Nama panggilan/tampilan dan relasi dalam keluarga.',
    descEn: 'Display/nicknames and family relationships.',
  },
  {
    value: 'PHOTOS',
    labelId: 'Foto bangunan & rumah',
    labelEn: 'Building & house photos',
    descId: 'Foto privat terenkripsi (metadata GPS sudah dihapus).',
    descEn: 'Private photos (EXIF/GPS metadata stripped).',
  },
];

const INVITE_STATUS_LABELS: Record<
  WorkspaceInvitationDto['status'],
  { id: string; en: string }
> = {
  PENDING: { id: 'Menunggu', en: 'Pending' },
  ACCEPTED: { id: 'Digunakan', en: 'Accepted' },
  REVOKED: { id: 'Dicabut', en: 'Revoked' },
  EXPIRED: { id: 'Kedaluwarsa', en: 'Expired' },
};

export default function SettingsPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const toast = useToast();
  const workspaceCtx = useWorkspaceContext();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const categoryLabel = (cat: SharingCategory): string => {
    const found = SHARING_CATEGORY_OPTIONS.find((item) => item.value === cat);
    return found ? (isEn ? found.labelEn : found.labelId) : cat;
  };
  const workspaceId = params.workspaceId;

  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [allWorkspaces, setAllWorkspaces] = useState<WorkspaceDto[]>([]);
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
  const [archiveWsConfirmOpen, setArchiveWsConfirmOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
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
    // Reuse WorkspaceProvider's already-loaded workspace list (eliminates duplicate GET /workspaces).
    if (workspaceCtx) {
      if (workspaceCtx.loading) return;
      setAllWorkspaces(workspaceCtx.allWorkspaces);
      const found = workspaceCtx.workspace;
      if (!found) {
        setError(isEn ? 'Workspace not found.' : 'Workspace tidak ditemukan.');
      } else {
        setError(null);
        setWorkspace(found);
        if (found.role === 'OWNER' || found.role === 'ADMIN') {
          void loadSharingData();
        }
      }
      setLoading(false);
      return;
    }

    let active = true;
    void listWorkspaces()
      .then((list) => {
        if (!active) return;
        setAllWorkspaces(list);
        const found = list.find((w) => w.id === workspaceId) ?? null;
        if (!found) {
          setError(isEn ? 'Workspace not found.' : 'Workspace tidak ditemukan.');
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
        setError(
          err instanceof ApiClientError
            ? err.message
            : isEn
              ? 'Failed to load settings.'
              : 'Gagal memuat pengaturan.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn, loadSharingData, router, workspaceCtx, workspaceId]);

  async function handleVisibilityChange(
    nextVisibility: 'PRIVATE' | 'SHARED' | 'COMMUNITY',
  ): Promise<void> {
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
          ? isEn
            ? 'Workspace switched to Shared (Invite-only) mode.'
            : 'Workspace diubah ke mode Berbagi (Undangan).'
          : nextVisibility === 'COMMUNITY'
            ? isEn
              ? 'Workspace switched to closed Community mode (discovery stays off until enabled).'
              : 'Workspace diubah ke mode Komunitas tertutup (penemuan tetap nonaktif sampai Anda aktifkan).'
            : isEn
              ? 'Workspace reverted to Private. All non-owner members were revoked.'
              : 'Workspace dikembalikan ke Pribadi. Semua anggota non-pemilik dicabut.',
      );
      await loadSharingData();
    } catch (err) {
      setDowngradeConfirmOpen(false);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update visibility.'
            : 'Gagal mengubah visibilitas.',
      );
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
      toast.success(
        isEn
          ? 'One-time invite link created.'
          : 'Tautan undangan sekali pakai berhasil dibuat.',
      );
      await loadSharingData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to create invitation.'
            : 'Gagal membuat undangan.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink(): Promise<void> {
    if (!latestInviteLink || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(latestInviteLink);
      toast.success(isEn ? 'Invite link copied.' : 'Tautan undangan disalin.');
    } catch {
      toast.warning(isEn ? 'Copy the link manually.' : 'Salin tautan secara manual.');
    }
  }

  async function handleChangeMemberRole(
    memberId: string,
    role: InvitableWorkspaceRole,
  ): Promise<void> {
    setBusy(true);
    try {
      await updateWorkspaceMemberRole(workspaceId, memberId, role);
      toast.success(isEn ? 'Member role updated.' : 'Peran anggota diperbarui.');
      await loadSharingData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update member role.'
            : 'Gagal mengubah peran anggota.',
      );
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
      toast.success(isEn ? 'Member access revoked.' : 'Akses anggota dicabut.');
      await loadSharingData();
    } catch (err) {
      setMemberToRevoke(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to revoke member.'
            : 'Gagal mencabut anggota.',
      );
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
      toast.success(isEn ? 'Invitation revoked.' : 'Undangan dicabut.');
      await loadSharingData();
    } catch (err) {
      setInviteToRevoke(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to revoke invitation.'
            : 'Gagal mencabut undangan.',
      );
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
      toast.success(
        isEn
          ? 'Category sharing policy saved.'
          : 'Kebijakan berbagi kategori berhasil disimpan.',
      );
      await loadSharingData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save sharing policy.'
            : 'Gagal menyimpan kebijakan berbagi.',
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
      toast.success(isEn ? 'Sharing consent revoked.' : 'Persetujuan berbagi dicabut.');
      await loadSharingData();
    } catch (err) {
      setGrantToRevoke(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to revoke sharing consent.'
            : 'Gagal mencabut persetujuan berbagi.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
      <main className="mx-auto max-w-4xl space-y-4">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            {t('settingsTitle')}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{t('settingsSubtitle')}</p>
        </div>

        <AppearanceSettingsSection />

        {loading ? (
          <AsyncState kind="loading" title={t('settingsLoading')} />
        ) : error ? (
          <AsyncState kind="error" title={t('settingsLoadErrorTitle')} description={error} />
        ) : workspace ? (
          <>
            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">{workspace.name}</h2>
                  <p className="text-[12px] text-muted-foreground">
                    {t('yourRolePrefix')} {formatRole(workspace.role, locale)}
                  </p>
                </div>
                <StatusBadge tone="accent">
                  {workspace.visibility === 'SHARED' ? (
                    <Users className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  )}
                  {formatWorkspaceVisibility(workspace.visibility, locale)}
                </StatusBadge>
              </div>
            </section>

            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                {t('visibilityTitle')}
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{t('visibilityNote')}</p>

              <div className="mt-3 space-y-2">
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 ${
                    workspace.visibility === 'PRIVATE'
                      ? 'border-accent bg-accent-surface'
                      : 'border-border bg-background'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">{t('privateTitle')}</p>
                    <p className="text-[12px] text-muted-foreground">{t('privateDesc')}</p>
                  </div>
                  {workspace.visibility === 'PRIVATE' ? (
                    <StatusBadge tone="known">{t('badgeActive')}</StatusBadge>
                  ) : isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDowngradeConfirmOpen(true)}
                      className="min-h-[36px] rounded-[8px] border border-warning/40 bg-surface px-3 text-[12px] font-semibold text-warning-text hover:bg-warning-surface"
                    >
                      {t('btnBackToPrivate')}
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
                    <p className="text-[13px] font-semibold text-foreground">{t('sharedTitle')}</p>
                    <p className="text-[12px] text-muted-foreground">{t('sharedDesc')}</p>
                  </div>
                  {workspace.visibility === 'SHARED' ? (
                    <StatusBadge tone="known">{t('badgeActive')}</StatusBadge>
                  ) : isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void handleVisibilityChange('SHARED');
                      }}
                      className="min-h-[36px] rounded-[8px] bg-primary px-3 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {t('btnEnableShared')}
                    </button>
                  ) : (
                    <StatusBadge tone="unknown">{t('badgeOwnerOnly')}</StatusBadge>
                  )}
                </div>

                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 ${
                    workspace.visibility === 'COMMUNITY'
                      ? 'border-accent bg-accent-surface'
                      : 'border-border bg-background'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">{t('communityTitle')}</p>
                    <p className="text-[12px] text-muted-foreground">
                      {isEn
                        ? 'Closed approval-based membership with optional metadata-only discovery.'
                        : 'Keanggotaan tertutup dengan persetujuan; penemuan umum hanya metadata (nonaktif bawaan).'}
                    </p>
                  </div>
                  {workspace.visibility === 'COMMUNITY' ? (
                    <StatusBadge tone="known">{t('badgeActive')}</StatusBadge>
                  ) : isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void handleVisibilityChange('COMMUNITY');
                      }}
                      className="min-h-[36px] rounded-[8px] border border-border bg-surface px-3 text-[12px] font-semibold text-foreground hover:bg-accent-surface disabled:opacity-50"
                    >
                      {isEn ? 'Enable Community' : 'Aktifkan Komunitas'}
                    </button>
                  ) : (
                    <StatusBadge tone="unknown">{t('badgeOwnerOnly')}</StatusBadge>
                  )}
                </div>
              </div>
            </section>

            {canManage &&
              (workspace.visibility === 'SHARED' || workspace.visibility === 'COMMUNITY') && (
              <>
                <section className="space-y-3 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                      <ShieldAlert className="h-4 w-4 text-accent" aria-hidden="true" />
                      {t('sharingPolicyTitle')}
                    </h2>
                    <StatusBadge tone={selectedCategories.length === 0 ? 'unknown' : 'accent'}>
                      {selectedCategories.length === 0
                        ? t('sharingDefaultDeny')
                        : isEn
                          ? `${selectedCategories.length} categories allowed`
                          : `${selectedCategories.length} kategori diizinkan`}
                    </StatusBadge>
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    {isEn ? (
                      <>
                        <strong>Default deny</strong> applies: non-owner members can only view data
                        when the category is allowed here <strong>and</strong> an active consent
                        grant exists for that record.
                      </>
                    ) : (
                      <>
                        Berlaku prinsip <strong>bawaan tertutup</strong>: anggota non-pemilik hanya
                        dapat melihat data apabila kategori diizinkan di sini <strong>dan</strong>{' '}
                        persetujuan aktif tercatat untuk data tersebut.
                      </>
                    )}
                  </p>
                  <div className="rounded-[8px] border border-warning/35 bg-warning-surface px-3 py-2 text-[12px] text-warning-text">
                    {isEn
                      ? 'Private notes, recognition status, and My Home markers can never be shared through this policy.'
                      : 'Catatan pribadi, status perkenalan, dan penanda Rumah Saya tidak pernah dapat dibagikan melalui kebijakan ini.'}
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
                                {isEn ? opt.labelEn : opt.labelId}
                              </span>
                              <span className="block text-[11px] text-muted-foreground">
                                {isEn ? opt.descEn : opt.descId}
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
                      {t('sharingSaveBtn')}
                    </button>
                  )}

                  <div className="space-y-2 border-t border-border pt-3">
                    <h3 className="text-[13px] font-semibold text-foreground">
                      {t('sharingGrantsTitle')} (
                      {sharingGrants.filter((g) => g.revokedAt === null).length}{' '}
                      {isEn ? 'active' : 'aktif'})
                    </h3>
                    {sharingGrants.length === 0 ? (
                      <p className="text-[12px] text-muted-foreground">
                        {isEn
                          ? 'No per-record consents yet. You can record them from the building detail panel on the map.'
                          : 'Belum ada persetujuan per data. Anda dapat mencatatnya dari panel detail bangunan di peta.'}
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
                                {categoryLabel(grant.category)}{' '}
                                {grant.revokedAt && (
                                  <span className="text-[11px] text-destructive">
                                    ({isEn ? 'Revoked' : 'Dicabut'})
                                  </span>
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
                                {isEn ? 'Revoke' : 'Cabut'}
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
                    {t('inviteTitle')}
                  </h2>
                  <form onSubmit={handleCreateInvite} className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="invite-role"
                        className="block text-[12px] font-medium text-muted-foreground"
                      >
                        {isEn ? 'Role' : 'Peran'}
                      </label>
                      <select
                        id="invite-role"
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as InvitableWorkspaceRole)}
                        className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
                      >
                        <option value="VIEWER">
                          {isEn ? 'Viewer (Read-only)' : 'Pengamat (Baca saja)'}
                        </option>
                        <option value="EDITOR">Editor</option>
                        {isOwner && <option value="ADMIN">Admin</option>}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="invite-email"
                        className="block text-[12px] font-medium text-muted-foreground"
                      >
                        {isEn ? 'Lock email (optional)' : 'Kunci email (opsional)'}
                      </label>
                      <input
                        id="invite-email"
                        type="email"
                        placeholder={isEn ? 'name@domain.test' : 'contoh@domain.test'}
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
                        {isEn ? 'Expires in (hours)' : 'Kedaluwarsa (jam)'}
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
                      {isEn ? 'Create invitation link' : 'Buat tautan undangan'}
                    </button>
                  </form>

                  {latestInviteLink && (
                    <div className="space-y-2 rounded-[8px] border border-warning/35 bg-warning-surface p-3">
                      <p className="text-[12px] font-medium text-warning-text">
                        {isEn
                          ? 'Copy now — this link is shown only once.'
                          : 'Salin sekarang — tautan ini hanya ditampilkan satu kali.'}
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
                          {isEn ? 'Copy' : 'Salin'}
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
                              {formatRole(inv.role, locale)}
                            </span>
                            {inv.inviteeEmail && (
                              <span className="text-muted-foreground"> · {inv.inviteeEmail}</span>
                            )}
                            <span className="block text-[11px] text-muted-foreground">
                              {isEn
                                ? INVITE_STATUS_LABELS[inv.status].en
                                : INVITE_STATUS_LABELS[inv.status].id}{' '}
                              · {isEn ? 'Expires' : 'Kedaluwarsa'}{' '}
                              {new Date(inv.expiresAt).toLocaleString(isEn ? 'en-US' : 'id-ID')}
                            </span>
                          </div>
                          {inv.status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setInviteToRevoke(inv)}
                              className="rounded-[6px] border border-destructive/30 px-2.5 py-1 text-[11px] font-medium text-destructive hover:bg-destructive-surface"
                            >
                              {isEn ? 'Revoke' : 'Cabut'}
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
                    {t('membersTitle')} ({members.filter((m) => m.status === 'ACTIVE').length}{' '}
                    {isEn ? 'active' : 'aktif'})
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
                              <span className="text-[11px] text-destructive">
                                ({isEn ? 'Revoked' : 'Dicabut'})
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatRole(m.role, locale)}
                          </p>
                        </div>
                        {m.role !== 'OWNER' &&
                          m.status === 'ACTIVE' &&
                          (isOwner || m.role !== 'ADMIN') && (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={
                                  isEn ? `Role for ${m.displayName}` : `Peran untuk ${m.displayName}`
                                }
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
                                <option value="VIEWER">{isEn ? 'Viewer' : 'Pengamat'}</option>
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
                                {isEn ? 'Revoke' : 'Cabut'}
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
                      {t('auditTitle')}
                    </h2>
                    <ul className="space-y-1.5 text-[12px]">
                      {auditEvents.slice(0, 15).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-background px-2.5 py-1.5"
                        >
                          <span className="font-mono text-[11px] text-foreground">{ev.action}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(ev.createdAt).toLocaleString(isEn ? 'en-US' : 'id-ID')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}

            <NotificationSettingsPanel
              workspaceId={workspaceId}
              role={workspace.role}
            />

            <CommunityModerationPanel
              workspaceId={workspaceId}
              visibility={workspace.visibility}
              role={workspace.role}
            />

            <MarkerTransferPanel
              workspaceId={workspaceId}
              currentRole={workspace.role}
              allWorkspaces={allWorkspaces}
            />

            {isOwner && (
              <section className="space-y-3 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                  <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
                  {isEn ? 'Data backup & workspace lifecycle' : 'Backup data & arsip workspace'}
                </h2>
                <p className="text-[12px] text-muted-foreground">
                  {isEn
                    ? 'Full backup exports workspace data plus your own private notes and recognition only. Other users’ private notes are never included.'
                    : 'Backup lengkap mengekspor data workspace beserta catatan & status kenal pribadi Anda saja. Catatan privat pengguna lain tidak pernah disertakan.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => {
                      setBackupBusy(true);
                      void downloadFullWorkspaceBackup(workspaceId)
                        .then(({ blob, filename }) => {
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = filename;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          URL.revokeObjectURL(url);
                          toast.success(
                            isEn ? `Backup saved: ${filename}` : `Backup diunduh: ${filename}`,
                          );
                        })
                        .catch((err) => {
                          toast.error(
                            err instanceof ApiClientError
                              ? err.message
                              : isEn
                                ? 'Failed to export backup.'
                                : 'Gagal mengunduh backup.',
                          );
                        })
                        .finally(() => setBackupBusy(false));
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface disabled:opacity-50 sm:min-h-[38px]"
                  >
                    <Download className="h-4 w-4 text-accent" aria-hidden="true" />
                    {backupBusy
                      ? isEn
                        ? 'Exporting...'
                        : 'Menyiapkan...'
                      : isEn
                        ? 'Download full backup (.json)'
                        : 'Unduh backup lengkap (.json)'}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setArchiveWsConfirmOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-destructive/40 bg-background px-4 text-[13px] font-semibold text-destructive hover:bg-destructive-surface disabled:opacity-50 sm:min-h-[38px]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {isEn ? 'Archive workspace' : 'Arsipkan workspace'}
                  </button>
                </div>
              </section>
            )}

            <section className="flex flex-wrap gap-2 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <Link
                href={`/workspaces/${workspaceId}/areas`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <MapPinned className="h-4 w-4 text-accent" aria-hidden="true" />
                {t('manageAreasLink')}
              </Link>
              <Link
                href="/privacy"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
                {t('privacyNoticeLink')}
              </Link>
            </section>
          </>
        ) : null}

        <ConfirmationDialog
          open={downgradeConfirmOpen}
          tone="warning"
          title={isEn ? 'Switch back to Private mode?' : 'Kembalikan ke mode Pribadi?'}
          description={
            isEn
              ? 'All non-owner members and pending invitation links will be revoked immediately.'
              : 'Semua anggota non-pemilik dan tautan undangan yang menunggu akan langsung dicabut.'
          }
          callout={
            isEn
              ? 'If Sharing is re-enabled later, former members are not restored automatically.'
              : 'Jika mode Berbagi diaktifkan kembali nanti, anggota lama tidak dipulihkan otomatis.'
          }
          confirmLabel={isEn ? 'Yes, switch to Private' : 'Ya, kembalikan ke Pribadi'}
          isPending={busy}
          onCancel={() => setDowngradeConfirmOpen(false)}
          onConfirm={() => handleVisibilityChange('PRIVATE')}
        />

        <ConfirmationDialog
          open={memberToRevoke !== null}
          tone="danger"
          title={
            isEn
              ? `Revoke access for ${memberToRevoke?.displayName ?? 'member'}?`
              : `Cabut akses ${memberToRevoke?.displayName ?? 'anggota'}?`
          }
          description={
            isEn
              ? 'This member will immediately lose access to the workspace and all photos.'
              : 'Anggota ini akan langsung kehilangan akses ke workspace dan seluruh fotonya.'
          }
          callout={
            isEn
              ? 'A new invitation link will be required to rejoin.'
              : 'Untuk bergabung kembali, diperlukan tautan undangan baru.'
          }
          confirmLabel={isEn ? 'Revoke access' : 'Cabut akses'}
          isPending={busy}
          onCancel={() => setMemberToRevoke(null)}
          onConfirm={handleConfirmRevokeMember}
        />

        <ConfirmationDialog
          open={inviteToRevoke !== null}
          tone="warning"
          title={isEn ? 'Revoke invitation link?' : 'Cabut tautan undangan?'}
          description={
            isEn
              ? 'This link can no longer be used to join the workspace.'
              : 'Tautan ini tidak akan lagi dapat digunakan untuk bergabung ke workspace.'
          }
          confirmLabel={isEn ? 'Revoke invitation' : 'Cabut undangan'}
          isPending={busy}
          onCancel={() => setInviteToRevoke(null)}
          onConfirm={handleConfirmRevokeInvite}
        />

        <ConfirmationDialog
          open={archiveWsConfirmOpen}
          tone="danger"
          title={isEn ? 'Archive this workspace?' : 'Arsipkan workspace ini?'}
          description={
            isEn
              ? 'This workspace will be hidden immediately and all non-owner members, invites, and pending join requests will be revoked.'
              : 'Workspace ini akan langsung disembunyikan dan seluruh anggota non-pemilik, undangan, serta permintaan bergabung akan dicabut.'
          }
          callout={
            isEn
              ? 'Download a full backup first if you need to keep a local copy.'
              : 'Unduh backup lengkap terlebih dahulu jika Anda memerlukan salinan lokal.'
          }
          confirmLabel={isEn ? 'Yes, archive workspace' : 'Ya, arsipkan workspace'}
          isPending={busy}
          onCancel={() => setArchiveWsConfirmOpen(false)}
          onConfirm={() => {
            if (!workspace) return;
            setBusy(true);
            void archiveWorkspace(workspace.id, workspace.version)
              .then(() => {
                setArchiveWsConfirmOpen(false);
                toast.success(isEn ? 'Workspace archived.' : 'Workspace diarsipkan.');
                router.replace('/workspaces');
              })
              .catch((err) => {
                setArchiveWsConfirmOpen(false);
                toast.error(
                  err instanceof ApiClientError
                    ? err.message
                    : isEn
                      ? 'Failed to archive workspace.'
                      : 'Gagal mengarsipkan workspace.',
                );
              })
              .finally(() => setBusy(false));
          }}
        />

        <ConfirmationDialog
          open={grantToRevoke !== null}
          tone="warning"
          title={isEn ? 'Revoke sharing consent?' : 'Cabut persetujuan berbagi?'}
          description={
            isEn
              ? 'Non-owner members will immediately lose access to this data category.'
              : 'Anggota non-pemilik akan langsung kehilangan akses ke kategori data ini.'
          }
          confirmLabel={isEn ? 'Revoke consent' : 'Cabut persetujuan'}
          isPending={busy}
          onCancel={() => setGrantToRevoke(null)}
          onConfirm={handleConfirmRevokeGrant}
        />
      </main>
  );
}
