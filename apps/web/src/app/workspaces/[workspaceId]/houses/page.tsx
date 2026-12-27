'use client';

import type { AreaDto, HouseDto } from '@petawarga/contracts';
import { House, MapPin, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/layout/app-shell';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { ApiClientError, listAreas, listHouses } from '@/lib/api-client';

function formatOccupancy(status: HouseDto['occupancyStatus']): string {
  if (status === 'OCCUPIED') return 'Dihuni';
  if (status === 'VACANT') return 'Kosong';
  return 'Belum diketahui';
}

export default function HousesPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const [houses, setHouses] = useState<HouseDto[]>([]);
  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [query, setQuery] = useState('');
  const [areaId, setAreaId] = useState('');
  const [occupancyFilter, setOccupancyFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([listHouses(workspaceId), listAreas(workspaceId)])
      .then(([houseItems, areaItems]) => {
        if (!active) return;
        setHouses(houseItems);
        setAreas(areaItems);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err instanceof ApiClientError ? err.message : 'Gagal memuat daftar rumah.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, workspaceId]);

  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return houses.filter((h) => {
      if (areaId && h.areaId !== areaId) return false;
      if (occupancyFilter && h.occupancyStatus !== occupancyFilter) return false;
      if (!q) return true;
      return (
        (h.label ?? '').toLowerCase().includes(q) ||
        (h.houseNumber ?? '').toLowerCase().includes(q) ||
        (h.address ?? '').toLowerCase().includes(q)
      );
    });
  }, [areaId, houses, occupancyFilter, query]);

  return (
    <AppShell workspaceId={workspaceId}>
      <main className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
              Rumah terdaftar
            </h1>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Daftar bangunan hunian aktif. Status hunian terpisah dari progres perkenalan Anda.
            </p>
          </div>
          <Link
            href={`/workspaces/${workspaceId}/map`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 sm:min-h-[36px]"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Tambah rumah di peta
          </Link>
        </div>

        <div className="mt-4 grid gap-2 rounded-[10px] border border-border bg-surface p-3 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Cari rumah"
              placeholder="Cari label, nomor, atau alamat..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-background pr-3 pl-9 text-[14px] text-foreground sm:min-h-[36px]"
            />
          </div>
          <select
            aria-label="Filter area rumah"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className="min-h-[44px] rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
          >
            <option value="">Semua area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status hunian"
            value={occupancyFilter}
            onChange={(e) => setOccupancyFilter(e.target.value)}
            className="min-h-[44px] rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
          >
            <option value="">Semua hunian</option>
            <option value="OCCUPIED">Dihuni</option>
            <option value="VACANT">Kosong</option>
            <option value="UNKNOWN">Belum diketahui</option>
          </select>
        </div>

        <div className="mt-4">
          {loading ? (
            <AsyncState kind="loading" title="Memuat daftar rumah..." />
          ) : error ? (
            <AsyncState kind="error" title="Gagal memuat rumah" description={error} />
          ) : filtered.length === 0 ? (
            <AsyncState
              kind="empty"
              title="Belum ada rumah yang cocok"
              description="Tambahkan rumah tinggal melalui peta agar muncul di daftar ini."
              action={
                <Link
                  href={`/workspaces/${workspaceId}/map`}
                  className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                >
                  Buka peta
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface">
              {filtered.map((h) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-surface text-accent">
                      <House className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-foreground">
                        {h.label ?? (h.houseNumber ? `Rumah No. ${h.houseNumber}` : 'Rumah tinggal')}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {h.areaId ? (areaById.get(h.areaId) ?? 'Area') : 'Belum ada area'}
                        {h.address ? ` · ${h.address}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={h.occupancyStatus === 'OCCUPIED' ? 'known' : 'unknown'}>
                      {formatOccupancy(h.occupancyStatus)}
                    </StatusBadge>
                    <Link
                      href={`/workspaces/${workspaceId}/map?buildingId=${encodeURIComponent(h.buildingId)}`}
                      className="inline-flex min-h-[44px] items-center rounded-[8px] border border-border px-3 text-[13px] font-medium text-accent hover:bg-accent-surface sm:min-h-[36px]"
                    >
                      Lihat peta
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </AppShell>
  );
}
