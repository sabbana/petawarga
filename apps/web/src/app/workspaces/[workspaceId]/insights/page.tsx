'use client';

import type { AreaDto, InsightsSummaryDto } from '@petawarga/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ApiClientError, getInsightsSummary, listAreas } from '@/lib/api-client';

export default function InsightsPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [summary, setSummary] = useState<InsightsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listAreas(workspaceId)
      .then(setAreas)
      .catch(() => {
        // Non-blocking for summary display.
      });
  }, [workspaceId]);

  const loadSummary = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const data = await getInsightsSummary(workspaceId, selectedAreaId || undefined);
      setSummary(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace('/login');
        return;
      }
      setError(err instanceof ApiClientError ? err.message : 'Gagal memuat ringkasan.');
    } finally {
      setLoading(false);
    }
  }, [router, selectedAreaId, workspaceId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/workspaces" className="text-sm font-medium text-green-700 hover:underline">
            ← Kembali ke Ruang Kerja
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Ringkasan Lingkungan
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Kandidat dan rumah yang diarsipkan tidak dihitung dalam persentase perkenalan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/workspaces/${workspaceId}/map`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800"
          >
            Buka Peta
          </Link>
          <Link
            href={`/workspaces/${workspaceId}/areas`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Kelola Area
          </Link>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="insights-area-filter" className="block text-xs font-medium text-slate-700">
          Filter Area
        </label>
        <select
          id="insights-area-filter"
          value={selectedAreaId}
          onChange={(e) => setSelectedAreaId(e.target.value)}
          className="mt-1 min-h-[44px] w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">Semua area</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name} ({area.kind})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          Memuat ringkasan...
        </div>
      ) : summary ? (
        <div className="mt-6 space-y-4">
          <section
            aria-label="Progres perkenalan pribadi"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Perkenalan Pribadi (Anda)</h2>
              <span className="text-2xl font-bold text-green-700">{summary.knownPercent}%</span>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-green-700 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, summary.knownPercent))}%` }}
                aria-hidden="true"
              />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-green-50 p-3">
                <dt className="text-xs text-green-800">Sudah Kenal</dt>
                <dd className="mt-1 text-lg font-semibold text-green-900">{summary.knownCount}</dd>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <dt className="text-xs text-amber-800">Sebagian</dt>
                <dd className="mt-1 text-lg font-semibold text-amber-900">
                  {summary.partialCount}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-100 p-3">
                <dt className="text-xs text-slate-700">Belum Kenal</dt>
                <dd className="mt-1 text-lg font-semibold text-slate-900">
                  {summary.unknownRecognitionCount}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Statistik rumah dan hunian"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-600">Rumah Terdaftar</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {summary.registeredHouses}
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-600">Keluarga Aktif</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {summary.totalActiveHouseholds}
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-600">Dihuni / Kosong</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {summary.occupiedHouses} / {summary.vacantHouses}
              </p>
            </article>
            <article className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
              <p className="text-xs text-slate-600">Kandidat (terpisah)</p>
              <p className="mt-1 text-2xl font-semibold text-slate-700">{summary.candidateCount}</p>
            </article>
          </section>
        </div>
      ) : null}
    </main>
  );
}
