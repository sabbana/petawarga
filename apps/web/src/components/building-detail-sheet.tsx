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
  stateBadgeClass,
} from '@/lib/labels';
import HouseholdsPanel from './households-panel';
import PhotosPanel from './photos-panel';
import RecognitionNotesPanel from './recognition-notes-panel';

interface BuildingDetailSheetProps {
  workspaceId: string;
  building: BuildingDetailDto;
  classifications: Array<{ value: BuildingClassification; label: string }>;
  onUpdated: (updated: BuildingDetailDto | null, message: string) => void;
  onRecognitionChanged?: () => void;
  onClose: () => void;
}

export default function BuildingDetailSheet({
  workspaceId,
  building,
  classifications,
  onUpdated,
  onRecognitionChanged,
  onClose,
}: BuildingDetailSheetProps) {
  const [nextClass, setNextClass] = useState<BuildingClassification>(building.classification);
  const [nextLabel, setNextLabel] = useState(building.label ?? '');
  const [house, setHouse] = useState<HouseDto | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyStatus>('UNKNOWN');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function handleClassify(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const updated = await classifyBuilding(workspaceId, building.id, building.version, {
        classification: nextClass,
        label: nextLabel.trim() || null,
      });
      onUpdated(updated, 'Klasifikasi bangunan disimpan.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengklasifikasikan bangunan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(action: 'ignore' | 'restore' | 'archive'): Promise<void> {
    if (
      action === 'archive' &&
      typeof window !== 'undefined' &&
      !window.confirm('Arsipkan bangunan ini? Data tidak dihapus permanen, namun disembunyikan dari peta dan ringkasan.')
    ) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const updated = await buildingLifecycleAction(workspaceId, building.id, building.version, action);
      if (action === 'archive') {
        onUpdated(null, 'Bangunan diarsipkan.');
      } else {
        onUpdated(
          updated,
          action === 'ignore' ? 'Kandidat diabaikan.' : 'Bangunan dipulihkan.',
        );
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Aksi gagal diproses.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveOccupancy(): Promise<void> {
    if (!house) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await updateHouse(workspaceId, house.id, house.version, {
        occupancyStatus: occupancy,
      });
      setHouse(updated);
      onUpdated(building, 'Status hunian rumah diperbarui.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal memperbarui status hunian.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Detail bangunan"
      className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {building.label ?? formatClassification(building.classification)}
            </h2>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${stateBadgeClass(building.state)}`}
            >
              {formatBuildingState(building.state)}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {formatClassification(building.classification)} ·{' '}
            {formatMappingMethod(building.mappingMethod)}
            {building.overlapStatus === 'PARTIAL' ? ' · Sebagian di luar batas area' : ''}
            {building.isHome ? ' · Rumah Saya' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Tutup
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <select
          aria-label="Ubah klasifikasi"
          value={nextClass}
          onChange={(e) => setNextClass(e.target.value as BuildingClassification)}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          {classifications.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label="Label bangunan"
          placeholder="Label bangunan"
          value={nextLabel}
          onChange={(e) => setNextLabel(e.target.value)}
          className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
        />
        <button
          type="button"
          disabled={busy || building.state === 'IGNORED'}
          onClick={() => {
            void handleClassify();
          }}
          className="min-h-[44px] rounded-lg bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
        >
          Klasifikasikan
        </button>
      </div>

      {building.houseId && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs font-medium text-foreground">Status Hunian:</span>
            <select
              aria-label="Status hunian rumah"
              disabled={!house}
              value={occupancy}
              onChange={(e) => setOccupancy(e.target.value as OccupancyStatus)}
              className="min-h-[44px] rounded-[8px] border border-border bg-background px-2 text-xs text-foreground sm:min-h-[36px]"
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
              className="min-h-[44px] rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-accent-surface sm:min-h-[36px]"
            >
              Simpan Status
            </button>
          </div>
          <HouseholdsPanel workspaceId={workspaceId} houseId={building.houseId} />
          <PhotosPanel workspaceId={workspaceId} houseId={building.houseId} />
          <RecognitionNotesPanel
            workspaceId={workspaceId}
            houseId={building.houseId}
            onRecognitionSaved={onRecognitionChanged}
          />
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        {building.state === 'CANDIDATE' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleAction('ignore');
            }}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
            className="min-h-[40px] rounded-lg border border-green-700 bg-green-50 px-3 text-xs font-medium text-green-800"
          >
            Pulihkan
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleAction('archive');
          }}
          className="min-h-[40px] rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-medium text-red-800 hover:bg-red-100"
        >
          Arsipkan
        </button>
      </div>
    </section>
  );
}
