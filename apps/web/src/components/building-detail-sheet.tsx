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
  updateHouse,
} from '@/lib/api-client';
import {
  formatBuildingState,
  formatClassification,
  formatMappingMethod,
  getBuildingLabelPlaceholder,
  stateBadgeClass,
} from '@/lib/labels';
import BuildingProfilePanel from './building-profile-panel';
import HouseholdsPanel from './households-panel';
import PhotosPanel from './photos-panel';
import RecognitionNotesPanel from './recognition-notes-panel';
import SharingConsentPanel from './sharing-consent-panel';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

interface BuildingDetailSheetProps {
  workspaceId: string;
  building: BuildingDetailDto;
  classifications: Array<{ value: BuildingClassification; label: string }>;
  canManageSharing?: boolean;
  onUpdated: (updated: BuildingDetailDto | null, message: string) => void;
  onRecognitionChanged?: () => void;
  onClose: () => void;
}

export default function BuildingDetailSheet({
  workspaceId,
  building,
  classifications,
  canManageSharing = false,
  onUpdated,
  onRecognitionChanged,
  onClose,
}: BuildingDetailSheetProps) {
  const toast = useToast();
  const [nextClass, setNextClass] = useState<BuildingClassification>(building.classification);
  const [nextLabel, setNextLabel] = useState(building.label ?? '');
  const [house, setHouse] = useState<HouseDto | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyStatus>('UNKNOWN');
  const [busy, setBusy] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [reclassifyConfirmOpen, setReclassifyConfirmOpen] = useState(false);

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
      onUpdated(updated, 'Klasifikasi bangunan disimpan.');
    } catch (err) {
      if (err instanceof ApiClientError && err.errorCode === 'PW-RECLASSIFY-CONFIRM-REQUIRED') {
        setReclassifyConfirmOpen(true);
      } else {
        setReclassifyConfirmOpen(false);
        toast.error(
          err instanceof ApiClientError ? err.message : 'Gagal mengklasifikasikan bangunan.',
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
        onUpdated(null, 'Bangunan diarsipkan.');
      } else {
        onUpdated(
          updated,
          action === 'ignore' ? 'Kandidat diabaikan.' : 'Bangunan dipulihkan.',
        );
      }
    } catch (err) {
      setArchiveOpen(false);
      toast.error(err instanceof ApiClientError ? err.message : 'Aksi gagal diproses.');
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
      onUpdated(building, 'Status hunian rumah diperbarui.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal memperbarui status hunian.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Detail bangunan"
      className="w-full min-w-0 overflow-hidden rounded-[10px] border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words text-[16px] leading-snug font-semibold text-foreground">
              {building.label ?? formatClassification(building.classification)}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${stateBadgeClass(building.state)}`}
            >
              {formatBuildingState(building.state)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {formatClassification(building.classification)} ·{' '}
            {formatMappingMethod(building.mappingMethod)}
            {building.overlapStatus === 'PARTIAL' ? ' · Sebagian di luar batas area' : ''}
            {building.isHome ? ' · Rumah Saya' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] shrink-0 rounded-[8px] border border-border bg-background px-3 text-[12px] font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]"
        >
          Tutup
        </button>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-border pt-3">
        <div className="space-y-1">
          <label
            htmlFor="detail-classification"
            className="block text-[12px] font-medium text-muted-foreground"
          >
            Klasifikasi
          </label>
          <select
            id="detail-classification"
            aria-label="Ubah klasifikasi"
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
            Label bangunan
          </label>
          <input
            id="detail-label"
            type="text"
            aria-label="Label bangunan"
            placeholder={getBuildingLabelPlaceholder(nextClass)}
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
          Simpan Klasifikasi
        </button>
      </div>

      {building.houseId ? (
        <>
          <div className="mt-4 space-y-2 border-t border-border pt-3">
            <label
              htmlFor="detail-occupancy"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              Status Hunian
            </label>
            <div className="flex items-center gap-2">
              <select
                id="detail-occupancy"
                aria-label="Status hunian rumah"
                disabled={!house}
                value={occupancy}
                onChange={(e) => setOccupancy(e.target.value as OccupancyStatus)}
                className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="UNKNOWN">Belum Diketahui</option>
                <option value="OCCUPIED">Dihuni</option>
                <option value="VACANT">Kosong</option>
              </select>
              <button
                type="button"
                disabled={busy || !house}
                onClick={() => {
                  void handleSaveOccupancy();
                }}
                className="min-h-[44px] shrink-0 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 sm:min-h-[36px]"
              >
                Simpan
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
          />
          <RecognitionNotesPanel
            workspaceId={workspaceId}
            buildingId={building.id}
            houseId={building.houseId}
            onRecognitionSaved={onRecognitionChanged}
          />
        </>
      )}

      {canManageSharing && (
        <SharingConsentPanel
          workspaceId={workspaceId}
          buildingId={building.id}
          houseId={building.houseId ?? null}
        />
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
        {building.state === 'CANDIDATE' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleAction('ignore');
            }}
            className="min-h-[44px] rounded-[8px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-background sm:min-h-[36px]"
          >
            Abaikan Kandidat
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
            Pulihkan
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setArchiveOpen(true)}
          className="min-h-[44px] rounded-[8px] border border-warning/40 bg-surface px-3 text-[12px] font-medium text-warning-text hover:bg-warning-surface sm:min-h-[36px]"
        >
          Arsipkan
        </button>
      </div>

      <ConfirmationDialog
        open={archiveOpen}
        tone="warning"
        title="Arsipkan bangunan?"
        description="Bangunan ini akan disembunyikan dari peta dan ringkasan lingkungan."
        callout="Data tidak akan dihapus secara permanen."
        confirmLabel="Arsipkan bangunan"
        pendingLabel="Mengarsipkan..."
        isPending={busy}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => handleAction('archive')}
      />

      <ConfirmationDialog
        open={reclassifyConfirmOpen}
        tone="warning"
        title={`Ubah ke ${formatClassification(nextClass)}?`}
        description="Bangunan ini sebelumnya tercatat sebagai Rumah Tinggal tanpa data keluarga, foto, atau catatan."
        callout="Data rumah kosong akan diarsipkan secara otomatis, lalu klasifikasi diperbarui."
        confirmLabel="Ya, ubah klasifikasi"
        pendingLabel="Menyimpan..."
        isPending={busy}
        onCancel={() => setReclassifyConfirmOpen(false)}
        onConfirm={() => handleClassify(true)}
      />
    </section>
  );
}
