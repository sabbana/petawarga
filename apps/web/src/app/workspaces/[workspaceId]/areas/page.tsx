'use client';

import type { AreaBoundary, AreaDto, AreaKind } from '@petawarga/contracts';
import { LocateFixed, MapPinned, Plus } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, createArea, listAreas } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatAreaKind } from '@/lib/labels';

const AREA_KINDS: Array<{ value: AreaKind; labelId: string; labelEn: string }> = [
  { value: 'VILLAGE', labelId: 'Desa / Kelurahan', labelEn: 'Village / Sub-district' },
  { value: 'HAMLET', labelId: 'Dusun / Lingkungan', labelEn: 'Hamlet / Neighborhood' },
  { value: 'RW', labelId: 'RW', labelEn: 'RW' },
  { value: 'RT', labelId: 'RT', labelEn: 'RT' },
  { value: 'CUSTOM', labelId: 'Area Kustom', labelEn: 'Custom Area' },
];

interface GpsReading {
  lat: number;
  lon: number;
  accuracyMeters: number | null;
}

export default function AreasPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const toast = useToast();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';

  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [gpsReading, setGpsReading] = useState<GpsReading | null>(null);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<AreaKind>('RT');
  const [parentId, setParentId] = useState('');
  const [boundaryText, setBoundaryText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAreas = useCallback(async (): Promise<void> => {
    try {
      const items = await listAreas(workspaceId);
      setAreas(items);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace('/login');
        return;
      }
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to load areas.'
            : 'Gagal memuat daftar area.',
      );
    } finally {
      setLoading(false);
    }
  }, [isEn, router, toast, workspaceId]);

  useEffect(() => {
    void loadAreas();
  }, [loadAreas]);

  const areaById = useMemo(() => {
    const map = new Map<string, AreaDto>();
    for (const area of areas) {
      map.set(area.id, area);
    }
    return map;
  }, [areas]);

  function handleRequestGps(): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.warning(
        isEn
          ? 'Device location is unavailable. You can still create areas manually below.'
          : 'Lokasi perangkat tidak tersedia. Anda tetap dapat membuat area secara manual di bawah.',
      );
      return;
    }

    toast.info(isEn ? 'Requesting device location...' : 'Meminta izin lokasi perangkat...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsReading({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null,
        });
        toast.success(
          isEn
            ? 'Location captured (shown locally only, not saved automatically).'
            : 'Lokasi berhasil diambil (hanya ditampilkan lokal, tidak otomatis disimpan).',
        );
      },
      () => {
        setGpsReading(null);
        toast.warning(
          isEn
            ? 'Location permission denied or failed. You can define areas manually without GPS.'
            : 'Izin lokasi ditolak atau gagal. Anda tetap dapat mendefinisikan area secara manual tanpa GPS.',
        );
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    let boundary: AreaBoundary | null = null;
    const trimmedBoundary = boundaryText.trim();
    if (trimmedBoundary.length > 0) {
      try {
        boundary = JSON.parse(trimmedBoundary) as AreaBoundary;
      } catch {
        toast.error(
          isEn ? 'Invalid GeoJSON boundary format.' : 'Format JSON batas area tidak valid.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await createArea(workspaceId, {
        name,
        kind,
        parentId: parentId || null,
        boundary,
      });
      setAreas((prev) => [...prev, created]);
      setName('');
      setBoundaryText('');
      toast.success(isEn ? 'Area saved.' : 'Area berhasil disimpan.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save area.'
            : 'Gagal menyimpan area.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      {/* Standard page header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-foreground sm:text-[23px] sm:leading-[30px]">
            {t('areasTitle')}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{t('areasSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleRequestGps}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-accent-surface sm:min-h-[36px]"
        >
          <LocateFixed className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{isEn ? 'Use current location' : 'Gunakan Lokasi Saat Ini'}</span>
        </button>
      </div>

      {gpsReading && (
        <div
          role="status"
          className="rounded-[10px] border border-border bg-surface px-3.5 py-2.5 font-mono text-[12px] text-muted-foreground"
        >
          lon: {gpsReading.lon.toFixed(6)}, lat: {gpsReading.lat.toFixed(6)}
          {gpsReading.accuracyMeters !== null ? ` (±${gpsReading.accuracyMeters} m)` : ''}
        </div>
      )}

      {/* Create area form */}
      <section className="space-y-4 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
          <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{isEn ? 'Add Area' : 'Tambah Area'}</span>
        </h2>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="area-name"
                className="block text-[12px] font-medium text-muted-foreground"
              >
                {isEn ? 'Area name' : 'Nama area'}
              </label>
              <input
                id="area-name"
                type="text"
                required
                maxLength={120}
                placeholder={isEn ? 'e.g. RT 001 (synthetic)' : 'Contoh: RT 001 (sintetis)'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground placeholder:text-muted-foreground/70 sm:min-h-[38px]"
              />
            </div>

            <div>
              <label
                htmlFor="area-kind"
                className="block text-[12px] font-medium text-muted-foreground"
              >
                {isEn ? 'Type' : 'Jenis'}
              </label>
              <select
                id="area-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as AreaKind)}
                className="mt-1 block min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[38px]"
              >
                {AREA_KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {isEn ? option.labelEn : option.labelId}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="area-parent"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {isEn ? 'Parent area (optional)' : 'Area induk (opsional)'}
            </label>
            <select
              id="area-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="mt-1 block min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[38px]"
            >
              <option value="">
                {isEn ? 'No parent (top level)' : 'Tanpa induk (level atas)'}
              </option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name} ({formatAreaKind(area.kind)})
                </option>
              ))}
            </select>
          </div>

          <details className="rounded-[8px] border border-border bg-background p-3">
            <summary className="cursor-pointer text-[12px] font-medium text-foreground">
              {isEn
                ? 'Advanced: Paste GeoJSON boundary (optional)'
                : 'Pengaturan lanjutan: Tempel batas GeoJSON (opsional)'}
            </summary>
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              {isEn
                ? 'Optional — you only need to fill Name and Area Type above.'
                : 'Tidak wajib diisi — Anda cukup mengisi Nama dan Jenis Area di atas.'}
            </p>
            <label htmlFor="area-boundary" className="sr-only">
              {isEn
                ? 'GeoJSON Polygon/MultiPolygon boundary (optional)'
                : 'Batas GeoJSON Polygon/MultiPolygon (opsional)'}
            </label>
            <textarea
              id="area-boundary"
              rows={4}
              placeholder='{"type":"Polygon","coordinates":[[[110.0,-7.0],[110.002,-7.0],[110.002,-7.002],[110.0,-7.002],[110.0,-7.0]]]}'
              value={boundaryText}
              onChange={(e) => setBoundaryText(e.target.value)}
              className="mt-2 block w-full rounded-[8px] border border-border bg-surface p-3 font-mono text-[12px] text-foreground placeholder:text-muted-foreground/60"
            />
          </details>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60 sm:min-h-[38px]"
          >
            {submitting
              ? isEn
                ? 'Saving...'
                : 'Menyimpan...'
              : isEn
                ? 'Save Area'
                : 'Simpan Area'}
          </button>
        </form>
      </section>

      {/* Area list */}
      <section
        className="space-y-2.5"
        aria-label={isEn ? 'Area list' : 'Daftar area'}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
            <MapPinned className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{isEn ? 'Area List' : 'Daftar Area'}</span>
          </h2>
          {!loading && (
            <span className="text-[12px] text-muted-foreground tabular-nums">
              {areas.length} {isEn ? (areas.length === 1 ? 'area' : 'areas') : 'area'}
            </span>
          )}
        </div>

        {loading ? (
          <AsyncState kind="loading" title={isEn ? 'Loading areas...' : 'Memuat area...'} />
        ) : areas.length === 0 ? (
          <AsyncState
            kind="empty"
            title={isEn ? 'No areas yet' : 'Belum ada area'}
            description={
              isEn
                ? 'Add an area using a label or optional polygon boundary above.'
                : 'Tambahkan area berdasarkan label atau batas poligon opsional di atas.'
            }
          />
        ) : (
          <div className="space-y-2">
            {areas.map((area) => {
              const parent = area.parentId ? areaById.get(area.parentId) : undefined;
              return (
                <article
                  key={area.id}
                  className="rounded-[10px] border border-border bg-surface px-4 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold text-foreground">
                        {area.name}
                      </h3>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">
                        {parent
                          ? `${isEn ? 'Parent' : 'Induk'}: ${parent.name}`
                          : isEn
                            ? 'Top level'
                            : 'Level atas'}
                        {area.areaSqm !== null
                          ? ` · ${(area.areaSqm / 1_000_000).toFixed(2)} km²`
                          : isEn
                            ? ' · No map boundary'
                            : ' · Tanpa batas peta'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone="accent">{formatAreaKind(area.kind)}</StatusBadge>
                      {area.areaWarning && (
                        <StatusBadge tone="partial">
                          {isEn ? 'Area > 1 km²' : 'Area > 1 km²'}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
