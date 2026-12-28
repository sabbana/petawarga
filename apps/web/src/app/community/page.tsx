'use client';

import type { CommunityDiscoveryItemDto } from '@petawarga/contracts';
import { ArrowLeft, Compass, Search, Send, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  listCommunityWorkspaces,
  submitCommunityJoinRequest,
} from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

export default function CommunityDiscoveryPage() {
  const router = useRouter();
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';

  const [query, setQuery] = useState('');
  const [items, setItems] = useState<CommunityDiscoveryItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (q?: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await listCommunityWorkspaces(q);
        setItems(list);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(
          err instanceof ApiClientError
            ? err.message
            : isEn
              ? 'Failed to load communities.'
              : 'Gagal memuat daftar komunitas.',
        );
      } finally {
        setLoading(false);
      }
    },
    [isEn, router],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void load(query);
  }

  async function handleRequestJoin(workspaceId: string) {
    setBusyId(workspaceId);
    try {
      await submitCommunityJoinRequest(workspaceId);
      setItems((prev) =>
        prev.map((item) =>
          item.workspaceId === workspaceId ? { ...item, requestStatus: 'PENDING' } : item,
        ),
      );
      toast.success(
        isEn ? 'Join request sent for approval.' : 'Permintaan bergabung dikirim untuk disetujui.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to send join request.'
            : 'Gagal mengirim permintaan bergabung.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6">
      <main className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Link
              href="/workspaces"
              className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {isEn ? 'Back to workspaces' : 'Kembali ke ruang kerja'}
            </Link>
            <h1 className="mt-1 flex items-center gap-2 text-[22px] font-semibold tracking-tight text-foreground">
              <Compass className="h-5 w-5 text-accent" aria-hidden="true" />
              {isEn ? 'Discover communities' : 'Jelajahi komunitas'}
            </h1>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {isEn
                ? 'Closed membership: only coarse metadata is shown. Joining requires owner or admin approval.'
                : 'Keanggotaan tertutup: hanya metadata umum yang ditampilkan. Bergabung memerlukan persetujuan pemilik atau admin.'}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-[10px] border border-border bg-surface p-3 text-[12px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <span>
            {isEn
              ? 'No precise coordinates, house locations, or resident names are ever shown in community discovery.'
              : 'Koordinat presisi, lokasi rumah, maupun nama warga tidak pernah ditampilkan pada penemuan komunitas.'}
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isEn ? 'Search community name or region...' : 'Cari nama komunitas atau wilayah...'
              }
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-surface pr-3 pl-9 text-[14px] text-foreground"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90"
          >
            {isEn ? 'Search' : 'Cari'}
          </button>
        </form>

        {loading ? (
          <AsyncState kind="loading" title={isEn ? 'Loading communities...' : 'Memuat komunitas...'} />
        ) : error ? (
          <AsyncState kind="error" title={isEn ? 'Load failed' : 'Gagal memuat'} description={error} />
        ) : items.length === 0 ? (
          <AsyncState
            kind="empty"
            title={isEn ? 'No discoverable communities yet' : 'Belum ada komunitas yang dapat ditemukan'}
            description={
              isEn
                ? 'Communities only appear here when an owner explicitly enables discovery.'
                : 'Komunitas hanya muncul di sini jika pemilik mengaktifkan penemuan secara eksplisit.'
            }
          />
        ) : (
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li
                key={item.workspaceId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface p-4"
              >
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold text-foreground">{item.name}</h2>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                    <span>{item.regionLabel ?? (isEn ? 'Region not listed' : 'Wilayah tidak dicantumkan')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.memberCount} {isEn ? 'members' : 'anggota'}
                    </span>
                  </p>
                </div>

                {item.requestStatus === 'PENDING' ? (
                  <StatusBadge tone="partial">{isEn ? 'Pending approval' : 'Menunggu'}</StatusBadge>
                ) : item.requestStatus === 'APPROVED' ? (
                  <StatusBadge tone="known">{isEn ? 'Approved' : 'Disetujui'}</StatusBadge>
                ) : item.requestStatus === 'REJECTED' ? (
                  <StatusBadge tone="unknown">{isEn ? 'Declined' : 'Ditolak'}</StatusBadge>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item.workspaceId}
                    onClick={() => void handleRequestJoin(item.workspaceId)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {busyId === item.workspaceId
                      ? '...'
                      : isEn
                        ? 'Request to join'
                        : 'Ajukan gabung'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
