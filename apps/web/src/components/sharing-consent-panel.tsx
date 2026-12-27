'use client';

import type {
  SharingCategory,
  SharingGrantDto,
  SharingRecordType,
} from '@petawarga/contracts';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  createSharingGrant,
  listSharingGrants,
  revokeSharingGrant,
} from '@/lib/api-client';
import { ConfirmationDialog } from './ui/confirmation-dialog';
import { useToast } from './ui/toast';

const CATEGORY_LABELS: Record<SharingCategory, string> = {
  BUILDING_GEOMETRY: 'Geometri & profil bangunan',
  HOUSE_DETAILS: 'Detail rumah & status hunian',
  HOUSEHOLDS: 'Data keluarga / KK',
  FAMILY_MEMBERS: 'Anggota keluarga',
  PHOTOS: 'Foto bangunan/rumah',
};

interface SharingConsentPanelProps {
  workspaceId: string;
  buildingId: string;
  houseId: string | null;
}

export default function SharingConsentPanel({
  workspaceId,
  buildingId,
  houseId,
}: SharingConsentPanelProps) {
  const toast = useToast();
  const [grants, setGrants] = useState<SharingGrantDto[]>([]);
  const [category, setCategory] = useState<SharingCategory>('BUILDING_GEOMETRY');
  const [basis, setBasis] = useState('');
  const [busy, setBusy] = useState(false);
  const [grantToRevoke, setGrantToRevoke] = useState<SharingGrantDto | null>(null);

  const loadGrants = useCallback(async (): Promise<void> => {
    try {
      const buildingGrants = await listSharingGrants(workspaceId, buildingId);
      const houseGrants = houseId ? await listSharingGrants(workspaceId, houseId) : [];
      const merged = [...buildingGrants, ...houseGrants].filter((g) => g.revokedAt === null);
      setGrants(merged);
    } catch {
      setGrants([]);
    }
  }, [buildingId, houseId, workspaceId]);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  async function handleGrant(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = basis.trim();
    if (trimmed.length < 3) {
      toast.warning('Isi dasar persetujuan (min. 3 karakter).');
      return;
    }

    const recordType: SharingRecordType =
      category === 'HOUSE_DETAILS' ? 'HOUSE' : 'BUILDING';
    const recordId = category === 'HOUSE_DETAILS' && houseId ? houseId : buildingId;

    setBusy(true);
    try {
      await createSharingGrant(workspaceId, {
        recordType,
        recordId,
        category,
        authorizationBasis: trimmed,
      });
      setBasis('');
      toast.success('Persetujuan berbagi dicatat.');
      await loadGrants();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mencatat persetujuan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(): Promise<void> {
    if (!grantToRevoke) return;
    setBusy(true);
    try {
      await revokeSharingGrant(workspaceId, grantToRevoke.id);
      setGrantToRevoke(null);
      toast.success('Persetujuan berbagi dicabut.');
      await loadGrants();
    } catch (err) {
      setGrantToRevoke(null);
      toast.error(err instanceof ApiClientError ? err.message : 'Gagal mencabut persetujuan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2.5 border-t border-border pt-3">
      <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
        <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        Persetujuan berbagi (Mode Berbagi)
      </h3>
      <p className="text-[11px] text-muted-foreground">
        Anggota non-pemilik hanya dapat melihat data ini jika kategori diizinkan di Pengaturan{' '}
        <strong>dan</strong> persetujuan aktif tercatat.
      </p>

      {grants.length > 0 ? (
        <ul className="space-y-1.5">
          {grants.map((g) => (
            <li
              key={g.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-background px-2.5 py-2 text-[11px]"
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground">{CATEGORY_LABELS[g.category]}</p>
                <p className="truncate text-muted-foreground">{g.authorizationBasis}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label={`Cabut persetujuan ${CATEGORY_LABELS[g.category]}`}
                onClick={() => setGrantToRevoke(g)}
                className="inline-flex min-h-[32px] shrink-0 items-center rounded-[6px] border border-destructive/30 px-2 text-destructive hover:bg-destructive-surface"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[8px] border border-dashed border-border px-2.5 py-2 text-[11px] text-muted-foreground">
          Belum ada persetujuan berbagi aktif (tertutup secara bawaan).
        </p>
      )}

      <form onSubmit={handleGrant} className="space-y-2">
        <select
          aria-label="Kategori berbagi"
          value={category}
          onChange={(e) => setCategory(e.target.value as SharingCategory)}
          className="min-h-[36px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
        >
          <option value="BUILDING_GEOMETRY">Geometri &amp; profil bangunan</option>
          {houseId && <option value="HOUSE_DETAILS">Detail rumah &amp; status hunian</option>}
        </select>
        <input
          type="text"
          placeholder="Dasar persetujuan (mis. Izin warga Blok A)"
          value={basis}
          onChange={(e) => setBasis(e.target.value)}
          className="min-h-[36px] w-full rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-[36px] w-full rounded-[8px] border border-accent bg-accent-surface px-3 text-[12px] font-semibold text-accent hover:opacity-90 disabled:opacity-50"
        >
          Catat persetujuan berbagi
        </button>
      </form>

      <ConfirmationDialog
        open={grantToRevoke !== null}
        tone="warning"
        title="Cabut persetujuan berbagi?"
        description="Anggota non-pemilik akan langsung kehilangan akses ke kategori data ini."
        confirmLabel="Cabut persetujuan"
        isPending={busy}
        onCancel={() => setGrantToRevoke(null)}
        onConfirm={handleRevoke}
      />
    </div>
  );
}
