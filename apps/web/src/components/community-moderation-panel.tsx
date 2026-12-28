'use client';

import type {
  CommunityJoinRequestDto,
  ContributionProposalDto,
  WorkspaceRole,
  WorkspaceVisibility,
} from '@petawarga/contracts';
import { Check, Compass, FileCheck2, ShieldAlert, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  approveCommunityJoinRequest,
  approveContributionProposal,
  getCommunitySettings,
  listCommunityJoinRequests,
  listContributionProposals,
  rejectCommunityJoinRequest,
  rejectContributionProposal,
  updateCommunitySettings,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

interface CommunityModerationPanelProps {
  workspaceId: string;
  visibility: WorkspaceVisibility;
  role: WorkspaceRole;
}

export default function CommunityModerationPanel({
  workspaceId,
  visibility,
  role,
}: CommunityModerationPanelProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const toast = useToast();

  const isOwner = role === 'OWNER';
  const canModerate = role === 'OWNER' || role === 'ADMIN';

  const [discoverable, setDiscoverable] = useState(false);
  const [regionLabel, setRegionLabel] = useState('');
  const [requests, setRequests] = useState<CommunityJoinRequestDto[]>([]);
  const [proposals, setProposals] = useState<ContributionProposalDto[]>([]);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [settings, proposalList] = await Promise.all([
        getCommunitySettings(workspaceId),
        listContributionProposals(workspaceId),
      ]);
      setDiscoverable(settings.discoverable);
      setRegionLabel(settings.regionLabel ?? '');
      setProposals(proposalList);
      if (canModerate) {
        setRequests(await listCommunityJoinRequests(workspaceId));
      }
    } catch {
      // Non-blocking secondary panel.
    }
  }, [canModerate, workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveDiscovery(): Promise<void> {
    setBusy(true);
    try {
      const saved = await updateCommunitySettings(workspaceId, {
        discoverable,
        regionLabel: regionLabel.trim() || null,
      });
      setDiscoverable(saved.discoverable);
      setRegionLabel(saved.regionLabel ?? '');
      toast.success(
        isEn ? 'Community discovery settings saved.' : 'Pengaturan penemuan komunitas disimpan.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save community settings.'
            : 'Gagal menyimpan pengaturan komunitas.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinAction(
    requestId: string,
    action: 'approve' | 'reject',
    assignedRole: 'VIEWER' | 'EDITOR' = 'VIEWER',
  ): Promise<void> {
    setBusy(true);
    try {
      if (action === 'approve') {
        await approveCommunityJoinRequest(workspaceId, requestId, assignedRole);
        toast.success(isEn ? 'Member approved.' : 'Permintaan anggota disetujui.');
      } else {
        await rejectCommunityJoinRequest(workspaceId, requestId);
        toast.info(isEn ? 'Request declined.' : 'Permintaan ditolak.');
      }
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Action failed.'
            : 'Tindakan gagal diproses.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleProposalAction(
    proposalId: string,
    action: 'approve' | 'reject',
  ): Promise<void> {
    setBusy(true);
    try {
      if (action === 'approve') {
        await approveContributionProposal(workspaceId, proposalId);
        toast.success(
          isEn ? 'Proposal approved and applied.' : 'Usulan disetujui dan diterapkan.',
        );
      } else {
        await rejectContributionProposal(workspaceId, proposalId);
        toast.info(isEn ? 'Proposal rejected.' : 'Usulan ditolak.');
      }
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to moderate proposal.'
            : 'Gagal memproses usulan.',
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const pendingProposals = proposals.filter((p) => p.status === 'PENDING');

  return (
    <section
      id="community-moderation"
      className="space-y-4 rounded-[10px] border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
          <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
          {isEn ? 'Community & moderation' : 'Komunitas & moderasi'}
        </h2>
        <StatusBadge tone="unknown">
          {isEn ? 'Phase 3 · Closed' : 'Tahap 3 · Tertutup'}
        </StatusBadge>
      </div>

      {isOwner && visibility === 'COMMUNITY' && (
        <div className="space-y-3 rounded-[8px] border border-border bg-background/60 p-3.5">
          <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-[13px] text-foreground">
            <input
              type="checkbox"
              checked={discoverable}
              onChange={(e) => setDiscoverable(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>
              {isEn
                ? 'Show coarse metadata in community directory (name, region label, member count only)'
                : 'Tampilkan metadata umum di direktori komunitas (nama, label wilayah, jumlah anggota saja)'}
            </span>
          </label>
          <label className="block space-y-1 text-[12px] text-muted-foreground">
            <span>{isEn ? 'Coarse region label (optional)' : 'Label wilayah umum (opsional)'}</span>
            <input
              type="text"
              maxLength={80}
              value={regionLabel}
              onChange={(e) => setRegionLabel(e.target.value)}
              placeholder={isEn ? 'e.g. Example Subdistrict' : 'mis. Contoh Kecamatan'}
              className="min-h-[40px] w-full rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveDiscovery()}
            className="inline-flex min-h-[38px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {isEn ? 'Save discovery settings' : 'Simpan pengaturan penemuan'}
          </button>
        </div>
      )}

      {canModerate && visibility === 'COMMUNITY' && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
            <ShieldAlert className="h-4 w-4 text-accent" aria-hidden="true" />
            {isEn
              ? `Join requests (${pendingRequests.length} pending)`
              : `Permintaan bergabung (${pendingRequests.length} menunggu)`}
          </h3>
          {pendingRequests.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">
              {isEn ? 'No pending join requests.' : 'Tidak ada permintaan bergabung yang menunggu.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {pendingRequests.map((req) => (
                <li
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-3 py-2 text-[12px]"
                >
                  <div>
                    <p className="font-semibold text-foreground">{req.requesterDisplayName}</p>
                    {req.message && <p className="text-muted-foreground">{req.message}</p>}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoinAction(req.id, 'approve', 'VIEWER')}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {isEn ? 'Approve (Viewer)' : 'Setujui (Pengamat)'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoinAction(req.id, 'reject')}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-background disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      {isEn ? 'Decline' : 'Tolak'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-2 border-t border-border pt-3">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
          <FileCheck2 className="h-4 w-4 text-accent" aria-hidden="true" />
          {isEn
            ? `Contribution proposals (${pendingProposals.length} pending)`
            : `Usulan perubahan (${pendingProposals.length} menunggu)`}
        </h3>
        {proposals.length === 0 ? (
          <p className="text-[12px] text-muted-foreground">
            {isEn ? 'No contribution proposals yet.' : 'Belum ada usulan perubahan bangunan.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {proposals.slice(0, 15).map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-3 py-2 text-[12px]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {p.authorDisplayName}{' '}
                    <span className="font-mono text-[11px] font-normal text-muted-foreground">
                      v{p.baseVersion}
                    </span>
                  </p>
                  {p.summary && <p className="text-muted-foreground">{p.summary}</p>}
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {Object.keys(p.patch).join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {p.status === 'PENDING' && canModerate ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleProposalAction(p.id, 'approve')}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {isEn ? 'Approve' : 'Setujui'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleProposalAction(p.id, 'reject')}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-background disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        {isEn ? 'Reject' : 'Tolak'}
                      </button>
                    </>
                  ) : (
                    <StatusBadge
                      tone={
                        p.status === 'APPROVED'
                          ? 'known'
                          : p.status === 'PENDING'
                            ? 'partial'
                            : 'unknown'
                      }
                    >
                      {p.status}
                    </StatusBadge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
