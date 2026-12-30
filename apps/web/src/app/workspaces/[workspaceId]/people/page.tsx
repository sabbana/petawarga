'use client';

import type { PersonDirectoryItemDto } from '@petawarga/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { ApiClientError, listPeople } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

function getInitials(name: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0] ?? '').join('') || '?').toUpperCase();
}

export default function PeoplePage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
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
        setError(
          err instanceof ApiClientError
            ? err.message
            : isEn
              ? 'Failed to load people.'
              : 'Gagal memuat daftar warga.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn, router, workspaceId]);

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
    <main className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={t('peopleTitle')} subtitle={t('peopleSubtitle')} />

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label={isEn ? 'Search people' : 'Cari warga'}
          placeholder={
            isEn
              ? 'Search name, nickname, household, or house...'
              : 'Cari nama, panggilan, keluarga, atau rumah...'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-[44px] w-full rounded-[10px] border border-border bg-surface pr-3.5 pl-10 text-[14px] text-foreground shadow-[var(--pw-shadow-sm)] sm:min-h-[40px]"
        />
      </div>

      <div>
        {loading ? (
          <AsyncState
            kind="loading"
            title={isEn ? 'Loading people...' : 'Memuat daftar warga...'}
          />
        ) : error ? (
          <AsyncState
            kind="error"
            title={isEn ? 'Failed to load people' : 'Gagal memuat warga'}
            description={error}
          />
        ) : filtered.length === 0 ? (
          <AsyncState
            kind="empty"
            title={isEn ? 'No residents recorded yet' : 'Belum ada warga tercatat'}
            description={
              isEn
                ? 'Select a house on the map to add households and members gradually.'
                : 'Pilih rumah di peta untuk menambahkan keluarga dan anggota secara bertahap.'
            }
            action={
              <Link
                href={`/workspaces/${workspaceId}/map`}
                className="pw-pressable inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
              >
                {t('openMapBtn')}
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            <p className="pw-type-supporting tabular-nums">
              {isEn
                ? `Showing ${filtered.length} of ${people.length} residents`
                : `Menampilkan ${filtered.length} dari ${people.length} warga`}
            </p>
            <ul className="divide-y divide-border overflow-hidden rounded-[12px] border border-border bg-surface shadow-[var(--pw-shadow-sm)]">
              {filtered.map((person) => {
                const display =
                  person.displayName ??
                  person.nickname ??
                  (isEn ? 'Unnamed person' : 'Nama belum diketahui');
                return (
                  <li
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-accent-surface/30"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-surface text-[12px] font-semibold text-accent"
                      >
                        {getInitials(person.displayName ?? person.nickname)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-foreground">
                          {display}
                        </p>
                        <p className="pw-type-supporting truncate">
                          {person.relation ? `${person.relation} · ` : ''}
                          {person.householdLabel ??
                            (isEn ? 'Unlabeled household' : 'Keluarga tanpa label')}
                          {person.houseLabel ? ` · ${person.houseLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {person.isHead && (
                        <StatusBadge tone="accent">{isEn ? 'Head' : 'Kepala'}</StatusBadge>
                      )}
                      <Link
                        href={`/workspaces/${workspaceId}/map?buildingId=${encodeURIComponent(person.buildingId)}`}
                        className="pw-pressable inline-flex min-h-[44px] items-center rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-accent hover:bg-accent-surface sm:min-h-[36px]"
                      >
                        {isEn ? 'View' : 'Lihat'}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
