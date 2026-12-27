'use client';

import type { WorkspaceDto } from '@petawarga/contracts';
import { Lock, MapPinned, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/layout/app-shell';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { ApiClientError, listWorkspaces } from '@/lib/api-client';
import { formatRole, formatWorkspaceVisibility } from '@/lib/labels';

export default function SettingsPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listWorkspaces()
      .then((list) => {
        if (!active) return;
        const found = list.find((w) => w.id === workspaceId) ?? null;
        if (!found) {
          setError('Ruang kerja tidak ditemukan.');
        } else {
          setWorkspace(found);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err instanceof ApiClientError ? err.message : 'Gagal memuat pengaturan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, workspaceId]);

  return (
    <AppShell workspaceId={workspaceId}>
      <main className="mx-auto max-w-2xl space-y-4">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            Pengaturan
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Ruang kerja, privasi, dan pengelolaan area lingkungan.
          </p>
        </div>

        {loading ? (
          <AsyncState kind="loading" title="Memuat pengaturan..." />
        ) : error ? (
          <AsyncState kind="error" title="Gagal memuat" description={error} />
        ) : workspace ? (
          <>
            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">{workspace.name}</h2>
                  <p className="text-[12px] text-muted-foreground">
                    Peran Anda: {formatRole(workspace.role)}
                  </p>
                </div>
                <StatusBadge tone="accent">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {formatWorkspaceVisibility(workspace.visibility)}
                </StatusBadge>
              </div>
            </section>

            <section className="rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                Visibilitas ruang kerja
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Tahap 1 hanya mendukung mode Pribadi. Catatan pribadi, status perkenalan, dan lokasi
                rumah Anda tidak pernah dibagikan otomatis.
              </p>

              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between rounded-[8px] border border-accent bg-accent-surface px-3 py-2.5">
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">Pribadi</p>
                    <p className="text-[12px] text-muted-foreground">
                      Hanya Anda yang dapat mengakses ruang kerja ini.
                    </p>
                  </div>
                  <StatusBadge tone="known">Aktif</StatusBadge>
                </div>

                <div className="flex items-center justify-between rounded-[8px] border border-border bg-background px-3 py-2.5 opacity-60">
                  <div>
                    <p className="text-[13px] font-medium text-foreground">Berbagi (Undangan)</p>
                    <p className="text-[12px] text-muted-foreground">
                      Tersedia pada tahap berikutnya.
                    </p>
                  </div>
                  <StatusBadge tone="unknown">Nonaktif</StatusBadge>
                </div>

                <div className="flex items-center justify-between rounded-[8px] border border-border bg-background px-3 py-2.5 opacity-60">
                  <div>
                    <p className="text-[13px] font-medium text-foreground">Komunitas tertutup</p>
                    <p className="text-[12px] text-muted-foreground">
                      Tersedia pada tahap berikutnya.
                    </p>
                  </div>
                  <StatusBadge tone="unknown">Nonaktif</StatusBadge>
                </div>
              </div>
            </section>

            <section className="flex flex-wrap gap-2 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
              <Link
                href={`/workspaces/${workspaceId}/areas`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <MapPinned className="h-4 w-4 text-accent" aria-hidden="true" />
                Kelola area &amp; batas
              </Link>
              <Link
                href="/privacy"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-border bg-background px-4 text-[13px] font-semibold text-foreground hover:bg-accent-surface sm:min-h-[36px]"
              >
                <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
                Pemberitahuan privasi
              </Link>
            </section>
          </>
        ) : null}
      </main>
    </AppShell>
  );
}
