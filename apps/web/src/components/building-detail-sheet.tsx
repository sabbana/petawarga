'use client';

import type {
  BuildingClassification,
  BuildingDetailDto,
  HouseDto,
  OccupancyStatus,
} from '@petawarga/contracts';
import { useEffect, useState } from 'react';
import {
  ApiClientError,
  buildingLifecycleAction,
  classifyBuilding,
  getHouseDetail,
  submitContributionProposal,
  updateHouse,
} from '@/lib/api-client';
import {
  formatBuildingState,
  formatClassification,
  formatMappingMethod,
  getBuildingLabelPlaceholder,
  stateBadgeClass,
} from '@/lib/labels';
import { useI18n } from '@/lib/i18n';
import { isBuildingEligibleForPublicShare } from '@/lib/public-share';
import BuildingProfilePanel from './building-profile-panel';
import HouseholdsPanel from './households-panel';
import PhotosPanel from './photos-panel';
import PublicSharePanel from './public-share-panel';
import RecognitionNotesPanel from './recognition-notes-panel';
import SharingConsentPanel from './sharing-consent-panel';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

interface BuildingDetailSheetProps {
  workspaceId: string;
  building: BuildingDetailDto;
  classifications: Array<{ value: BuildingClassification; label: string }>;
  canManageSharing?: boolean;
  isOwner?: boolean;
  canDirectEdit?: boolean;
  onStartUpgradeToPolygon?: (building: BuildingDetailDto) => void;
  onUpdated: (updated: BuildingDetailDto | null, message: string) => void;
  onRecognitionChanged?: () => void;
  onClose: () => void;
}

export default function BuildingDetailSheet({
  workspaceId,
  building,
  classifications,
  canManageSharing = false,
  isOwner = false,
  canDirectEdit = true,
  onStartUpgradeToPolygon,
  onUpdated,
  onRecognitionChanged,
  onClose,
}: BuildingDetailSheetProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [nextClass, setNextClass] = useState<BuildingClassification>(building.classification);
  const [nextLabel, setNextLabel] = useState(building.label ?? '');
  const [house, setHouse] = useState<HouseDto | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyStatus>('UNKNOWN');
  const [busy, setBusy] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [reclassifyConfirmOpen, setReclassifyConfirmOpen] = useState(false);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [proposalLabel, setProposalLabel] = useState(building.label ?? '');
  const [proposalClass, setProposalClass] = useState<BuildingClassification>(building.classification);
  const [proposalSummary, setProposalSummary] = useState('');

  useEffect(() => {
    if (!building.houseId) {
      setHouse(null);
      return;
    }
    let active = true;
    void getHouseDetail(workspaceId, building.houseId)
      .then((detail) => {
        if (!active) return;
        setHouse(detail);
        setOccupancy(detail.occupancyStatus);
      })
      .catch(() => {
        if (active) setHouse(null);
      });
    return () => {
      active = false;
    };
  }, [building.houseId, workspaceId]);

  async function handleClassify(confirmArchiveEmptyHouse = false): Promise<void> {
    setBusy(true);
    try {
      const updated = await classifyBuilding(workspaceId, building.id, building.version, {
        classification: nextClass,
        label: nextLabel.trim() || null,
        confirmArchiveEmptyHouse,
      });
      setReclassifyConfirmOpen(false);
      onUpdated(updated, isEn ? 'Building classification saved.' : 'Klasifikasi bangunan disimpan.');
    } catch (err) {
      if (err instanceof ApiClientError && err.errorCode === 'PW-RECLASSIFY-CONFIRM-REQUIRED') {
        setReclassifyConfirmOpen(true);
      } else {
        setReclassifyConfirmOpen(false);
        toast.error(
          err instanceof ApiClientError
            ? err.message
            : isEn
              ? 'Failed to classify building.'
              : 'Gagal mengklasifikasikan bangunan.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(action: 'ignore' | 'restore' | 'archive'): Promise<void> {
    setBusy(true);
    try {
      const updated = await buildingLifecycleAction(workspaceId, building.id, building.version, action);
      if (action === 'archive') {
        setArchiveOpen(false);
        onUpdated(null, isEn ? 'Building archived.' : 'Bangunan diarsipkan.');
      } else {
        onUpdated(
          updated,
          action === 'ignore'
            ? isEn
              ? 'Candidate ignored.'
              : 'Kandidat diabaikan.'
            : isEn
              ? 'Building restored.'
              : 'Bangunan dipulihkan.',
        );
      }
    } catch (err) {
      setArchiveOpen(false);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Action failed to process.'
            : 'Aksi gagal diproses.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveOccupancy(): Promise<void> {
    if (!house) return;
    setBusy(true);
    try {
      const updated = await updateHouse(workspaceId, house.id, house.version, {
        occupancyStatus: occupancy,
      });
      setHouse(updated);
      onUpdated(building, isEn ? 'House occupancy status updated.' : 'Status hunian rumah diperbarui.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to update occupancy status.'
            : 'Gagal memperbarui status hunian.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label={isEn ? 'Building details' : 'Detail bangunan'}
      className="w-full min-w-0 overflow-hidden rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="pw-type-panel-title break-words">
              {building.label ?? formatClassification(building.classification, locale)}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${stateBadgeClass(building.state)}`}
            >
              {formatBuildingState(building.state, locale)}
            </span>
          </div>
          <p className="pw-type-supporting mt-1">
            {formatClassification(building.classification, locale)} ·{' '}
            {formatMappingMethod(building.mappingMethod, locale)}
            {building.overlapStatus === 'PARTIAL'
              ? isEn
                ? ' · Partially outside area boundary'
                : ' · Sebagian di luar batas area'
              : ''}
            {building.isHome ? (isEn ? ' · My home' : ' · Rumah Saya') : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pw-pressable min-h-[44px] shrink-0 rounded-[8px] border border-border bg-background px-3 text-[12px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]"
        >
          {isEn ? 'Close' : 'Tutup'}
        </button>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-border pt-3">
        <div className="space-y-1">
          <label
            htmlFor="detail-classification"
            className="block text-[12px] font-medium text-muted-foreground"
          >
            {isEn ? 'Classification' : 'Klasifikasi'}
          </label>
          <select
            id="detail-classification"
            aria-label={isEn ? 'Change classification' : 'Ubah klasifikasi'}
            value={nextClass}
            onChange={(e) => setNextClass(e.target.value as BuildingClassification)}
            className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
          >
            {classifications.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label
            htmlFor="detail-label"
            className="block text-[12px] font-medium text-muted-foreground"
          >
            {isEn ? 'Building label' : 'Label bangunan'}
          </label>
          <input
            id="detail-label"
            type="text"
            aria-label={isEn ? 'Building label' : 'Label bangunan'}
            placeholder={getBuildingLabelPlaceholder(nextClass, locale)}
            value={nextLabel}
            onChange={(e) => setNextLabel(e.target.value)}
            className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
          />
        </div>
        <button
          type="button"
          disabled={busy || building.state === 'IGNORED'}
          onClick={() => {
            void handleClassify();
          }}
          className="min-h-[44px] w-full rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:min-h-[38px]"
        >
          {isEn ? 'Save Classification' : 'Simpan Klasifikasi'}
        </button>
      </div>

      {building.houseId ? (
        <>
          <div className="mt-4 space-y-2 border-t border-border pt-3">
            <label
              htmlFor="detail-occupancy"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {isEn ? 'Occupancy Status' : 'Status Hunian'}
            </label>
            <div className="flex items-center gap-2">
              <select
                id="detail-occupancy"
                aria-label={isEn ? 'House occupancy status' : 'Status hunian rumah'}
                disabled={!house}
                value={occupancy}
                onChange={(e) => setOccupancy(e.target.value as OccupancyStatus)}
                className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="UNKNOWN">{isEn ? 'Unknown' : 'Belum Diketahui'}</option>
                <option value="OCCUPIED">{isEn ? 'Occupied' : 'Dihuni'}</option>
                <option value="VACANT">{isEn ? 'Vacant' : 'Kosong'}</option>
              </select>
              <button
                type="button"
                disabled={busy || !house}
                onClick={() => {
                  void handleSaveOccupancy();
                }}
                className="min-h-[44px] shrink-0 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 sm:min-h-[36px]"
              >
                {isEn ? 'Save' : 'Simpan'}
              </button>
            </div>
          </div>
          <HouseholdsPanel workspaceId={workspaceId} houseId={building.houseId} />
        </>
      ) : building.state === 'REGISTERED' ? (
        <BuildingProfilePanel
          workspaceId={workspaceId}
          buildingId={building.id}
          classification={building.classification}
        />
      ) : null}

      {building.state === 'REGISTERED' && (
        <>
          <PhotosPanel
            workspaceId={workspaceId}
            buildingId={building.id}
            houseId={building.houseId}
            allowPublicToggle={
              isOwner &&
              isBuildingEligibleForPublicShare({
                state: building.state,
                classification: building.classification,
                houseId: building.houseId,
              })
            }
          />
          <RecognitionNotesPanel
            workspaceId={workspaceId}
            buildingId={building.id}
            houseId={building.houseId}
            onRecognitionSaved={onRecognitionChanged}
          />
        </>
      )}

      {isOwner &&
        isBuildingEligibleForPublicShare({
          state: building.state,
          classification: building.classification,
          houseId: building.houseId,
        }) && (
          <PublicSharePanel
            workspaceId={workspaceId}
            buildingId={building.id}
            classification={building.classification}
            label={building.label}
          />
        )}

      {canManageSharing && (
        <SharingConsentPanel
          workspaceId={workspaceId}
          buildingId={building.id}
          houseId={building.houseId ?? null}
        />
      )}

      {!canDirectEdit && building.state === 'REGISTERED' && (
        <div className="mt-3 rounded-[8px] border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-foreground">
              {isEn ? 'Suggest an edit (moderation)' : 'Ajukan perubahan (moderasi)'}
            </span>
            <button
              type="button"
              onClick={() => setProposalOpen((prev) => !prev)}
              className="min-h-[32px] rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface"
            >
              {proposalOpen ? (isEn ? 'Cancel' : 'Batal') : isEn ? 'Propose' : 'Ajukan'}
            </button>
          </div>
          {proposalOpen && (
            <form
              className="mt-2.5 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                setBusy(true);
                const patch: Record<string, unknown> = {};
                if ((proposalLabel.trim() || null) !== (building.label ?? null)) {
                  patch.label = proposalLabel.trim() || null;
                }
                if (proposalClass !== building.classification) {
                  patch.classification = proposalClass;
                }
                if (Object.keys(patch).length === 0) {
                  setBusy(false);
                  toast.warning(
                    isEn ? 'Change label or classification first.' : 'Ubah label atau klasifikasi terlebih dahulu.',
                  );
                  return;
                }
                void submitContributionProposal(workspaceId, building.id, {
                  baseVersion: building.version,
                  patch,
                  summary: proposalSummary.trim() || null,
                })
                  .then(() => {
                    setProposalOpen(false);
                    setProposalSummary('');
                    toast.success(
                      isEn
                        ? 'Proposal sent for owner/admin review.'
                        : 'Usulan perubahan dikirim untuk ditinjau pemilik/admin.',
                    );
                  })
                  .catch((err) => {
                    toast.error(
                      err instanceof ApiClientError
                        ? err.message
                        : isEn
                          ? 'Failed to submit proposal.'
                          : 'Gagal mengirim usulan.',
                    );
                  })
                  .finally(() => setBusy(false));
              }}
            >
              <label className="block text-[11px] text-muted-foreground">
                <span>{isEn ? 'Proposed classification' : 'Usulan klasifikasi'}</span>
                <select
                  value={proposalClass}
                  onChange={(e) => setProposalClass(e.target.value as BuildingClassification)}
                  className="mt-1 min-h-[38px] w-full rounded-[6px] border border-border bg-surface px-2.5 text-[12px] text-foreground"
                >
                  {classifications.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] text-muted-foreground">
                <span>{isEn ? 'Proposed label' : 'Usulan label'}</span>
                <input
                  type="text"
                  maxLength={160}
                  value={proposalLabel}
                  onChange={(e) => setProposalLabel(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-[6px] border border-border bg-surface px-2.5 text-[12px] text-foreground"
                />
              </label>
              <label className="block text-[11px] text-muted-foreground">
                <span>{isEn ? 'Note for moderator (optional)' : 'Alasan/ringkasan (opsional)'}</span>
                <input
                  type="text"
                  maxLength={240}
                  value={proposalSummary}
                  onChange={(e) => setProposalSummary(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-[6px] border border-border bg-surface px-2.5 text-[12px] text-foreground"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[38px] w-full rounded-[8px] bg-primary px-3 text-[12px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {busy
                  ? isEn
                    ? 'Submitting...'
                    : 'Mengirim...'
                  : isEn
                    ? 'Submit Proposal'
                    : 'Kirim Usulan'}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
        {canDirectEdit &&
          building.mappingMethod === 'MANUAL_MARKER' &&
          onStartUpgradeToPolygon && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStartUpgradeToPolygon(building)}
              className="min-h-[44px] rounded-[8px] border border-accent bg-accent-surface px-3 text-[12px] font-semibold text-accent hover:opacity-90 sm:min-h-[36px]"
            >
              {isEn ? 'Upgrade to polygon' : 'Ganti jadi poligon'}
            </button>
          )}
        {building.state === 'CANDIDATE' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleAction('ignore');
            }}
            className="min-h-[44px] rounded-[8px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-background sm:min-h-[36px]"
          >
            {isEn ? 'Ignore Candidate' : 'Abaikan Kandidat'}
          </button>
        )}
        {building.state === 'IGNORED' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleAction('restore');
            }}
            className="min-h-[44px] rounded-[8px] border border-accent bg-accent-surface px-3 text-[12px] font-medium text-accent sm:min-h-[36px]"
          >
            {isEn ? 'Restore' : 'Pulihkan'}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setArchiveOpen(true)}
          className="min-h-[44px] rounded-[8px] border border-warning/40 bg-surface px-3 text-[12px] font-medium text-warning-text hover:bg-warning-surface sm:min-h-[36px]"
        >
          {isEn ? 'Archive' : 'Arsipkan'}
        </button>
      </div>

      <ConfirmationDialog
        open={archiveOpen}
        tone="warning"
        title={isEn ? 'Archive building?' : 'Arsipkan bangunan?'}
        description={
          isEn
            ? 'This building will be hidden from the map and neighborhood summary.'
            : 'Bangunan ini akan disembunyikan dari peta dan ringkasan lingkungan.'
        }
        callout={
          isEn
            ? 'Data will not be permanently deleted.'
            : 'Data tidak akan dihapus secara permanen.'
        }
        confirmLabel={isEn ? 'Archive building' : 'Arsipkan bangunan'}
        pendingLabel={isEn ? 'Archiving...' : 'Mengarsipkan...'}
        isPending={busy}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => handleAction('archive')}
      />

      <ConfirmationDialog
        open={reclassifyConfirmOpen}
        tone="warning"
        title={
          isEn
            ? `Change to ${formatClassification(nextClass, locale)}?`
            : `Ubah ke ${formatClassification(nextClass, locale)}?`
        }
        description={
          isEn
            ? 'This building was previously recorded as Residential with no households, photos, or notes.'
            : 'Bangunan ini sebelumnya tercatat sebagai Rumah Tinggal tanpa data keluarga, foto, atau catatan.'
        }
        callout={
          isEn
            ? 'The empty house record will be archived automatically, then classification will be updated.'
            : 'Data rumah kosong akan diarsipkan secara otomatis, lalu klasifikasi diperbarui.'
        }
        confirmLabel={isEn ? 'Yes, change classification' : 'Ya, ubah klasifikasi'}
        pendingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
        isPending={busy}
        onCancel={() => setReclassifyConfirmOpen(false)}
        onConfirm={() => handleClassify(true)}
      />
    </section>
  );
}
