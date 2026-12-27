'use client';

import type { AreaDto, InsightsSummaryDto } from '@petawarga/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { ApiClientError, getInsightsSummary, listAreas } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatClassification } from '@/lib/labels';

export default function InsightsPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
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
      setSummary(await getInsightsSummary(workspaceId, selectedAreaId || undefined));
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace('/login');
        return;
      }
      setError(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to load summary.'
            : 'Gagal memuat ringkasan.',
      );
    } finally {
      setLoading(false);
    }
  }, [isEn, router, selectedAreaId, workspaceId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            {t('insightsTitle')}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{t('insightsSubtitle')}</p>
        </div>
        <Link
          href={`/workspaces/${workspaceId}/map`}
          className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90 sm:min-h-[36px]"
        >
          {t('openMapBtn')}
        </Link>
      </div>

      <div>
        <label
          htmlFor="insights-area-filter"
          className="block text-[12px] font-medium text-muted-foreground"
        >
          {isEn ? 'Area filter' : 'Filter area'}
        </label>
        <select
          id="insights-area-filter"
          value={selectedAreaId}
          onChange={(e) => setSelectedAreaId(e.target.value)}
          className="mt-1 min-h-[44px] w-full max-w-xs rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground sm:min-h-[36px]"
        >
          <option value="">{t('allAreas')}</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name}
            </option>
          ))}
        </select>
      </div>

      {loading && !summary ? (
        <AsyncState
          kind="loading"
          title={isEn ? 'Loading summary...' : 'Memuat ringkasan...'}
        />
      ) : error ? (
        <AsyncState
          kind="error"
          title={isEn ? 'Failed to load summary' : 'Gagal memuat ringkasan'}
          description={error}
        />
      ) : summary ? (
        <>
          <section
            aria-label={isEn ? 'Primary recognition summary' : 'Ringkasan perkenalan utama'}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <article className="rounded-[10px] border border-border bg-surface p-4">
              <p className="text-[12px] text-muted-foreground">
                {isEn ? 'Registered houses' : 'Rumah terdaftar'}
              </p>
              <p className="mt-1 text-[24px] font-semibold tabular-nums text-foreground">
                {summary.registeredHouses}
              </p>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {summary.totalActiveHouseholds}{' '}
                {isEn ? 'active households' : 'keluarga aktif'}
              </p>
            </article>
            <article className="rounded-[10px] border border-border bg-surface p-4">
              <p className="text-[12px] text-muted-foreground">
                {isEn ? 'Known' : 'Sudah dikenal'}
              </p>
              <p className="mt-1 text-[24px] font-semibold tabular-nums text-accent">
                {summary.knownCount}
              </p>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {summary.knownPercent}% {isEn ? 'of active houses' : 'dari rumah aktif'}
              </p>
            </article>
            <article className="rounded-[10px] border border-border bg-surface p-4">
              <p className="text-[12px] text-muted-foreground">
                {isEn ? 'Unknown' : 'Belum dikenal'}
              </p>
              <p className="mt-1 text-[24px] font-semibold tabular-nums text-foreground">
                {summary.unknownRecognitionCount}
              </p>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {summary.partialCount} {isEn ? 'partially known' : 'dikenal sebagian'}
              </p>
            </article>
          </section>

          <section
            aria-label={isEn ? 'Personal recognition distribution' : 'Distribusi perkenalan pribadi'}
            className="rounded-[10px] border border-border bg-surface p-4 sm:p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-foreground">
                {isEn
                  ? 'Recognition progress (you only)'
                  : 'Progres perkenalan (hanya Anda)'}
              </h2>
              <span className="text-[20px] font-semibold tabular-nums text-accent">
                {summary.knownPercent}%
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-background">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.min(100, Math.max(0, summary.knownPercent))}%` }}
                aria-hidden="true"
              />
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">
              {isEn
                ? `Occupancy: ${summary.occupiedHouses} occupied · ${summary.vacantHouses} vacant · ${summary.unknownOccupancyHouses} unknown · Separate candidates: ${summary.candidateCount}`
                : `Hunian: ${summary.occupiedHouses} dihuni · ${summary.vacantHouses} kosong · ${summary.unknownOccupancyHouses} belum diketahui · Kandidat terpisah: ${summary.candidateCount}`}
            </p>
          </section>

          {summary.buildingTypeCounts && summary.buildingTypeCounts.length > 0 && (
            <section
              aria-label={isEn ? 'Buildings by type' : 'Jumlah bangunan berdasarkan jenis'}
              className="rounded-[10px] border border-border bg-surface p-4 sm:p-5"
            >
              <h2 className="text-[14px] font-semibold text-foreground">
                {isEn
                  ? 'Registered buildings by type'
                  : 'Jumlah bangunan terdaftar per jenis'}
              </h2>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {isEn
                  ? 'Non-residential buildings are shown separately and do not affect house recognition percentages.'
                  : 'Bangunan non-hunian ditampilkan terpisah dan tidak memengaruhi persentase perkenalan rumah.'}
              </p>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {summary.buildingTypeCounts.map((entry) => (
                  <li
                    key={entry.classification}
                    className="flex items-center justify-between rounded-[8px] border border-border bg-background px-3 py-2 text-[13px]"
                  >
                    <span className="text-foreground">
                      {formatClassification(entry.classification, locale)}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {entry.count}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : null}
    </main>
  );
}
