'use client';

import type { HoldingRelation, HouseholdDto } from '@petawarga/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  archiveFamilyMember,
  createFamilyMember,
  createHousehold,
  endHouseholdOccupancy,
  listHouseholdsByHouse,
} from '@/lib/api-client';
import { formatHoldingRelation } from '@/lib/labels';

interface HouseholdsPanelProps {
  workspaceId: string;
  houseId: string;
}

export default function HouseholdsPanel({ workspaceId, houseId }: HouseholdsPanelProps) {
  const [households, setHouseholds] = useState<HouseholdDto[]>([]);
  const [hhLabel, setHhLabel] = useState('');
  const [hhRelation, setHhRelation] = useState<HoldingRelation>('OWNER');
  const [memberDraft, setMemberDraft] = useState<Record<string, string>>({});
  const [memberIsHead, setMemberIsHead] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const items = await listHouseholdsByHouse(workspaceId, houseId);
      setHouseholds(items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal memuat keluarga.');
    } finally {
      setLoading(false);
    }
  }, [houseId, workspaceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function handleAddHousehold(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      await createHousehold(workspaceId, houseId, {
        label: hhLabel.trim() || null,
        relation: hhRelation,
      });
      setHhLabel('');
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menambah keluarga.');
    }
  }

  async function handleAddMember(householdId: string): Promise<void> {
    setError(null);
    try {
      const displayName = (memberDraft[householdId] ?? '').trim() || null;
      await createFamilyMember(workspaceId, householdId, {
        displayName,
        isHead: memberIsHead[householdId] ?? false,
      });
      setMemberDraft((prev) => ({ ...prev, [householdId]: '' }));
      setMemberIsHead((prev) => ({ ...prev, [householdId]: false }));
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menambah anggota keluarga.');
    }
  }

  async function handleArchiveMember(memberId: string, version: number): Promise<void> {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Arsipkan anggota keluarga ini dari daftar aktif?')
    ) {
      return;
    }
    setError(null);
    try {
      await archiveFamilyMember(workspaceId, memberId, version);
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengarsipkan anggota.');
    }
  }

  async function handleEndOccupancy(householdId: string): Promise<void> {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Akhiri hunian aktif keluarga ini? Riwayat hunian tetap tersimpan.')
    ) {
      return;
    }
    setError(null);
    try {
      await endHouseholdOccupancy(workspaceId, householdId);
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengakhiri hunian.');
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
      <h3 className="text-sm font-medium text-slate-900">Keluarga &amp; Hunian</h3>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleAddHousehold} className="space-y-2">
        <input
          type="text"
          aria-label="Label keluarga"
          placeholder="Label keluarga (opsional)"
          value={hhLabel}
          onChange={(e) => setHhLabel(e.target.value)}
          className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
        />
        <div className="flex items-center gap-2">
          <select
            aria-label="Hubungan hunian"
            value={hhRelation}
            onChange={(e) => setHhRelation(e.target.value as HoldingRelation)}
            className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
          >
            <option value="OWNER">Pemilik</option>
            <option value="TENANT">Penyewa</option>
            <option value="OTHER">Lainnya</option>
            <option value="UNKNOWN">Belum Diketahui</option>
          </select>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-[8px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90 sm:min-h-[36px]"
          >
            Tambah Keluarga
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-slate-500">Memuat keluarga...</p>
      ) : households.length === 0 ? (
        <p className="text-xs text-slate-500">Belum ada keluarga aktif di rumah ini.</p>
      ) : (
        households.map((hh) => (
          <div key={hh.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-900">
                {hh.label ?? 'Keluarga tanpa label'}{' '}
                <span className="font-normal text-slate-500">
                  ({hh.activeHolding ? formatHoldingRelation(hh.activeHolding.relation) : '—'} ·
                  sejak {hh.activeHolding?.startOn ?? '—'})
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  void handleEndOccupancy(hh.id);
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
              >
                Akhiri Hunian
              </button>
            </div>

            <ul className="mt-2 space-y-1">
              {hh.members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1 text-xs"
                >
                  <span>
                    {m.displayName ?? m.nickname ?? 'Belum diketahui'}
                    {m.isHead ? ' · Kepala' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void handleArchiveMember(m.id, m.version);
                    }}
                    className="text-[11px] text-red-700 hover:underline"
                  >
                    Arsipkan
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Nama anggota baru"
                placeholder="Nama/panggilan (opsional)"
                value={memberDraft[hh.id] ?? ''}
                onChange={(e) => setMemberDraft((prev) => ({ ...prev, [hh.id]: e.target.value }))}
                className="min-h-[36px] flex-1 min-w-[120px] rounded border border-slate-300 bg-white px-2 text-xs"
              />
              <label className="flex items-center gap-1 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  checked={memberIsHead[hh.id] ?? false}
                  onChange={(e) =>
                    setMemberIsHead((prev) => ({ ...prev, [hh.id]: e.target.checked }))
                  }
                />
                Kepala
              </label>
              <button
                type="button"
                onClick={() => {
                  void handleAddMember(hh.id);
                }}
                className="min-h-[36px] rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
              >
                + Anggota
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
