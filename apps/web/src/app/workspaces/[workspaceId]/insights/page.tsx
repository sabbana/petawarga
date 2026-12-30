'use client';

import type { AreaDto, InsightsSummaryDto } from '@petawarga/contracts';
import { CheckCircle2, HelpCircle, House } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { PageHeader } from '@/components/ui/page-header';
import { ApiClientError, getInsightsSummary, listAreas } from '@/lib/api-client';
import { MAP_STATUS_COLORS } from '@/lib/design-tokens';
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

  const knownRatio =
    summary && summary.registeredHouses > 0
      ? (summary.knownCount / summary.registeredHouses) * 100
      : 0;
  const partialRatio =
    summary && summary.registeredHouses > 0
      ? (summary.partialCount / summary.registeredHouses) * 100
      : 0;
  const unknownRatio =
    summary && summary.registeredHouses > 0
      ? Math.max(0, 100 - knownRatio - partialRatio)
      : 0;

  return (
    <main className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title={t('insightsTitle')}
        subtitle={t('insightsSubtitle')}
        actions={
          <Link
            href={`/workspaces/${workspaceId}/map`}
            className="pw-pressable inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:min-h-[36px]"
          >
            {t('openMapBtn')}
          </Link>
        }
      />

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
          className="mt-1.5 min-h-[44px] w-full max-w-xs rounded-[8px] border border-border bg-surface px-3 text-[13px] text-foreground shadow-[var(--pw-shadow-sm)] sm:min-h-[36px]"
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
            <article className="rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)]">
              <div className="flex items-center justify-between gap-2">
                <p className="pw-type-supporting font-medium">
                  {isEn ? 'Registered houses' : 'Rumah terdaftar'}
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-accent-surface text-accent">
                  <House className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="pw-type-kpi mt-2">{summary.registeredHouses}</p>
              <p className="pw-type-supporting mt-1 tabular-nums">
                {summary.totalActiveHouseholds}{' '}
                {isEn ? 'active households' : 'keluarga aktif'}
              </p>
            </article>
            <article className="rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)]">
              <div className="flex items-center justify-between gap-2">
                <p className="pw-type-supporting font-medium">
                  {isEn ? 'Known' : 'Sudah dikenal'}
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-success-surface text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="pw-type-kpi mt-2 text-success">{summary.knownCount}</p>
              <p className="pw-type-supporting mt-1 tabular-nums">
                {summary.knownPercent}% {isEn ? 'of active houses' : 'dari rumah aktif'}
              </p>
            </article>
            <article className="rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)]">
              <div className="flex items-center justify-between gap-2">
                <p className="pw-type-supporting font-medium">
                  {isEn ? 'Unknown' : 'Belum dikenal'}
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface-muted text-muted-foreground">
                  <HelpCircle className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="pw-type-kpi mt-2">{summary.unknownRecognitionCount}</p>
              <p className="pw-type-supporting mt-1 tabular-nums">
                {summary.partialCount} {isEn ? 'partially known' : 'dikenal sebagian'}
              </p>
            </article>
          </section>

          <section
            aria-label={isEn ? 'Personal recognition distribution' : 'Distribusi perkenalan pribadi'}
            className="rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)] sm:p-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="pw-type-section-title">
                {isEn
                  ? 'Recognition progress (you only)'
                  : 'Progres perkenalan (hanya Anda)'}
              </h2>
              <span className="text-[20px] font-semibold tabular-nums text-accent">
                {summary.knownPercent}%
              </span>
            </div>
            <div
              className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-surface-muted"
              role="img"
              aria-label={
                isEn
                  ? `${summary.knownCount} known, ${summary.partialCount} partial, ${summary.unknownRecognitionCount} unknown`
                  : `${summary.knownCount} sudah dikenal, ${summary.partialCount} dikenal sebagian, ${summary.unknownRecognitionCount} belum dikenal`
              }
            >
              {knownRatio > 0 && (
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${knownRatio}%`, backgroundColor: MAP_STATUS_COLORS.known }}
                />
              )}
              {partialRatio > 0 && (
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${partialRatio}%`, backgroundColor: MAP_STATUS_COLORS.partial }}
                />
              )}
              {unknownRatio > 0 && (
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${unknownRatio}%`, backgroundColor: MAP_STATUS_COLORS.unknown }}
                />
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: MAP_STATUS_COLORS.known }}
                  aria-hidden="true"
                />
                {isEn ? `Known: ${summary.knownCount}` : `Sudah dikenal: ${summary.knownCount}`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: MAP_STATUS_COLORS.partial }}
                  aria-hidden="true"
                />
                {isEn
                  ? `Partial: ${summary.partialCount}`
                  : `Dikenal sebagian: ${summary.partialCount}`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: MAP_STATUS_COLORS.unknown }}
                  aria-hidden="true"
                />
                {isEn
                  ? `Unknown: ${summary.unknownRecognitionCount}`
                  : `Belum dikenal: ${summary.unknownRecognitionCount}`}
              </span>
            </div>
            <p className="mt-3 border-t border-border/70 pt-3 text-[12px] text-muted-foreground tabular-nums">
              {isEn
                ? `Occupancy: ${summary.occupiedHouses} occupied · ${summary.vacantHouses} vacant · ${summary.unknownOccupancyHouses} unknown · Separate candidates: ${summary.candidateCount}`
                : `Hunian: ${summary.occupiedHouses} dihuni · ${summary.vacantHouses} kosong · ${summary.unknownOccupancyHouses} belum diketahui · Kandidat terpisah: ${summary.candidateCount}`}
            </p>
          </section>

          {summary.buildingTypeCounts && summary.buildingTypeCounts.length > 0 && (
            <section
              aria-label={isEn ? 'Buildings by type' : 'Jumlah bangunan berdasarkan jenis'}
              className="rounded-[12px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)] sm:p-5"
            >
              <h2 className="pw-type-section-title">
                {isEn
                  ? 'Registered buildings by type'
                  : 'Jumlah bangunan terdaftar per jenis'}
              </h2>
              <p className="pw-type-supporting mt-0.5">
                {isEn
                  ? 'Non-residential buildings are shown separately and do not affect house recognition percentages.'
                  : 'Bangunan non-hunian ditampilkan terpisah dan tidak memengaruhi persentase perkenalan rumah.'}
              </p>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {summary.buildingTypeCounts.map((entry) => (
                  <li
                    key={entry.classification}
                    className="flex items-center justify-between rounded-[8px] border border-border bg-background px-3 py-2.5 text-[13px]"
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
