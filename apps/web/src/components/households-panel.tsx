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
import { CalendarX2 } from 'lucide-react';
import { formatHoldingRelation } from '@/lib/labels';
import { useI18n } from '@/lib/i18n';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

type PendingHouseholdConfirm =
  | { kind: 'archiveMember'; memberId: string; version: number }
  | { kind: 'endOccupancy'; householdId: string }
  | null;

interface HouseholdsPanelProps {
  workspaceId: string;
  houseId: string;
}

export default function HouseholdsPanel({ workspaceId, houseId }: HouseholdsPanelProps) {
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [households, setHouseholds] = useState<HouseholdDto[]>([]);
  const [hhLabel, setHhLabel] = useState('');
  const [hhRelation, setHhRelation] = useState<HoldingRelation>('OWNER');
  const [memberDraft, setMemberDraft] = useState<Record<string, string>>({});
  const [memberIsHead, setMemberIsHead] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [pendingConfirm, setPendingConfirm] = useState<PendingHouseholdConfirm>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const items = await listHouseholdsByHouse(workspaceId, houseId);
      setHouseholds(items);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to load households.'
            : 'Gagal memuat keluarga.',
      );
    } finally {
      setLoading(false);
    }
  }, [houseId, isEn, toast, workspaceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function handleAddHousehold(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      await createHousehold(workspaceId, houseId, {
        label: hhLabel.trim() || null,
        relation: hhRelation,
      });
      setHhLabel('');
      toast.success(isEn ? 'Household added.' : 'Keluarga ditambahkan.');
      await reload();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to add household.'
            : 'Gagal menambah keluarga.',
      );
    }
  }

  async function handleAddMember(householdId: string): Promise<void> {
    try {
      const displayName = (memberDraft[householdId] ?? '').trim() || null;
      await createFamilyMember(workspaceId, householdId, {
        displayName,
        isHead: memberIsHead[householdId] ?? false,
      });
      setMemberDraft((prev) => ({ ...prev, [householdId]: '' }));
      setMemberIsHead((prev) => ({ ...prev, [householdId]: false }));
      toast.success(isEn ? 'Family member added.' : 'Anggota keluarga ditambahkan.');
      await reload();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to add family member.'
            : 'Gagal menambah anggota keluarga.',
      );
    }
  }

  async function executePendingConfirm(): Promise<void> {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      if (pendingConfirm.kind === 'archiveMember') {
        await archiveFamilyMember(workspaceId, pendingConfirm.memberId, pendingConfirm.version);
        toast.success(isEn ? 'Family member archived.' : 'Anggota keluarga diarsipkan.');
      } else {
        await endHouseholdOccupancy(workspaceId, pendingConfirm.householdId);
        toast.success(isEn ? 'Active occupancy ended.' : 'Hunian aktif diakhiri.');
      }
      setPendingConfirm(null);
      await reload();
    } catch (err) {
      const fallback =
        pendingConfirm.kind === 'archiveMember'
          ? isEn
            ? 'Failed to archive member.'
            : 'Gagal mengarsipkan anggota.'
          : isEn
            ? 'Failed to end occupancy.'
            : 'Gagal mengakhiri hunian.';
      setPendingConfirm(null);
      toast.error(err instanceof ApiClientError ? err.message : fallback);
    } finally {
      setConfirmBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-3">
      <h3 className="text-sm font-medium text-foreground">
        {isEn ? 'Households & Occupancy' : 'Keluarga & Hunian'}
      </h3>

      <form onSubmit={handleAddHousehold} className="space-y-2">
        <input
          type="text"
          aria-label={isEn ? 'Household label' : 'Label keluarga'}
          placeholder={isEn ? 'Household label (optional)' : 'Label keluarga (opsional)'}
          value={hhLabel}
          onChange={(e) => setHhLabel(e.target.value)}
          className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
        />
        <div className="flex items-center gap-2">
          <select
            aria-label={isEn ? 'Occupancy relation' : 'Hubungan hunian'}
            value={hhRelation}
            onChange={(e) => setHhRelation(e.target.value as HoldingRelation)}
            className="min-h-[44px] min-w-0 flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground sm:min-h-[36px]"
          >
            <option value="OWNER">{isEn ? 'Owner' : 'Pemilik'}</option>
            <option value="TENANT">{isEn ? 'Tenant' : 'Penyewa'}</option>
            <option value="OTHER">{isEn ? 'Other' : 'Lainnya'}</option>
            <option value="UNKNOWN">{isEn ? 'Unknown' : 'Belum Diketahui'}</option>
          </select>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-[8px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:opacity-90 sm:min-h-[36px]"
          >
            {isEn ? 'Add Household' : 'Tambah Keluarga'}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-muted-foreground">
          {isEn ? 'Loading households...' : 'Memuat keluarga...'}
        </p>
      ) : households.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {isEn ? 'No active households in this house yet.' : 'Belum ada keluarga aktif di rumah ini.'}
        </p>
      ) : (
        households.map((hh) => (
          <div key={hh.id} className="rounded-lg border border-border bg-background/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-foreground">
                {hh.label ?? (isEn ? 'Unlabeled household' : 'Keluarga tanpa label')}{' '}
                <span className="font-normal text-muted-foreground">
                  ({hh.activeHolding ? formatHoldingRelation(hh.activeHolding.relation, locale) : '—'}{' '}
                  · {isEn ? 'since' : 'sejak'} {hh.activeHolding?.startOn ?? '—'})
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  setPendingConfirm({ kind: 'endOccupancy', householdId: hh.id })
                }
                className="rounded border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-background"
              >
                {isEn ? 'End Occupancy' : 'Akhiri Hunian'}
              </button>
            </div>

            <ul className="mt-2 space-y-1">
              {hh.members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded bg-surface px-2 py-1 text-xs text-foreground"
                >
                  <span>
                    {m.displayName ?? m.nickname ?? (isEn ? 'Unknown' : 'Belum diketahui')}
                    {m.isHead ? (isEn ? ' · Head' : ' · Kepala') : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'archiveMember',
                        memberId: m.id,
                        version: m.version,
                      })
                    }
                    className="text-[11px] text-warning-text hover:underline"
                  >
                    {isEn ? 'Archive' : 'Arsipkan'}
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label={isEn ? 'New member name' : 'Nama anggota baru'}
                placeholder={isEn ? 'Name/nickname (optional)' : 'Nama/panggilan (opsional)'}
                value={memberDraft[hh.id] ?? ''}
                onChange={(e) => setMemberDraft((prev) => ({ ...prev, [hh.id]: e.target.value }))}
                className="min-h-[36px] flex-1 min-w-[120px] rounded border border-border bg-surface px-2 text-xs text-foreground"
              />
              <label className="flex items-center gap-1 text-[11px] text-foreground">
                <input
                  type="checkbox"
                  checked={memberIsHead[hh.id] ?? false}
                  onChange={(e) =>
                    setMemberIsHead((prev) => ({ ...prev, [hh.id]: e.target.checked }))
                  }
                />
                {isEn ? 'Head' : 'Kepala'}
              </label>
              <button
                type="button"
                onClick={() => {
                  void handleAddMember(hh.id);
                }}
                className="min-h-[36px] rounded border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background"
              >
                {isEn ? '+ Member' : '+ Anggota'}
              </button>
            </div>
          </div>
        ))
      )}

      <ConfirmationDialog
        open={pendingConfirm !== null}
        tone="warning"
        icon={pendingConfirm?.kind === 'endOccupancy' ? CalendarX2 : undefined}
        title={
          pendingConfirm?.kind === 'endOccupancy'
            ? isEn
              ? 'End active occupancy?'
              : 'Akhiri hunian aktif?'
            : isEn
              ? 'Archive family member?'
              : 'Arsipkan anggota keluarga?'
        }
        description={
          pendingConfirm?.kind === 'endOccupancy'
            ? isEn
              ? 'This household’s active occupancy at this house will be marked ended.'
              : 'Hunian aktif keluarga ini akan ditandai berakhir pada rumah ini.'
            : isEn
              ? 'This member will be hidden from the active family member list.'
              : 'Anggota ini akan disembunyikan dari daftar anggota keluarga aktif.'
        }
        callout={
          pendingConfirm?.kind === 'endOccupancy'
            ? isEn
              ? 'Previous occupancy history remains preserved.'
              : 'Riwayat hunian sebelumnya tetap tersimpan.'
            : isEn
              ? 'Data will not be permanently deleted.'
              : 'Data tidak akan dihapus secara permanen.'
        }
        confirmLabel={
          pendingConfirm?.kind === 'endOccupancy'
            ? isEn
              ? 'End occupancy'
              : 'Akhiri hunian'
            : isEn
              ? 'Archive member'
              : 'Arsipkan anggota'
        }
        isPending={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => executePendingConfirm()}
      />
    </div>
  );
}
