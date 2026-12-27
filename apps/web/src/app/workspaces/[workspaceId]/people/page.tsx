'use client';

import type { PersonDirectoryItemDto } from '@petawarga/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/layout/app-shell';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { ApiClientError, listPeople } from '@/lib/api-client';

function getInitials(name: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0] ?? '').join('') || '?').toUpperCase();
}

export default function PeoplePage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const [people, setPeople] = useState<PersonDirectoryItemDto[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listPeople(workspaceId)
      .then((items) => {
        if (active) setPeople(items);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err instanceof ApiClientError ? err.message : 'Gagal memuat daftar warga.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, workspaceId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        (p.displayName ?? '').toLowerCase().includes(q) ||
        (p.nickname ?? '').toLowerCase().includes(q) ||
        (p.householdLabel ?? '').toLowerCase().includes(q) ||
        (p.houseLabel ?? '').toLowerCase().includes(q),
    );
  }, [people, query]);

  return (
    <AppShell workspaceId={workspaceId}>
      <main className="mx-auto max-w-4xl">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            Warga
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Anggota keluarga aktif yang sudah Anda catat. Tidak memerlukan NIK, KK, atau nomor
            telepon.
          </p>
        </div>

        <div className="relative mt-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Cari warga"
            placeholder="Cari nama, panggilan, keluarga, atau rumah..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface pr-3 pl-9 text-[14px] text-foreground sm:min-h-[36px]"
          />
        </div>

        <div className="mt-4">
          {loading ? (
            <AsyncState kind="loading" title="Memuat daftar warga..." />
          ) : error ? (
            <AsyncState kind="error" title="Gagal memuat warga" description={error} />
          ) : filtered.length === 0 ? (
            <AsyncState
              kind="empty"
              title="Belum ada warga tercatat"
              description="Pilih rumah di peta untuk menambahkan keluarga dan anggota secara bertahap."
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
              {filtered.map((person) => {
                const display =
                  person.displayName ?? person.nickname ?? 'Nama belum diketahui';
                return (
                  <li
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-surface text-[12px] font-semibold text-accent"
                      >
                        {getInitials(person.displayName ?? person.nickname)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-foreground">
                          {display}
                        </p>
                        <p className="truncate text-[12px] text-muted-foreground">
                          {person.relation ? `${person.relation} · ` : ''}
                          {person.householdLabel ?? 'Keluarga tanpa label'}
                          {person.houseLabel ? ` · ${person.houseLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {person.isHead && <StatusBadge tone="accent">Kepala</StatusBadge>}
                      <Link
                        href={`/workspaces/${workspaceId}/map?buildingId=${encodeURIComponent(person.buildingId)}`}
                        className="inline-flex min-h-[44px] items-center rounded-[8px] border border-border px-3 text-[13px] font-medium text-accent hover:bg-accent-surface sm:min-h-[36px]"
                      >
                        Lihat
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>
    </AppShell>
  );
}
