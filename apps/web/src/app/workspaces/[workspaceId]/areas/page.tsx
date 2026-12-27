'use client';

import type { AreaBoundary, AreaDto, AreaKind } from '@petawarga/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ApiClientError, createArea, listAreas } from '@/lib/api-client';
import { formatAreaKind } from '@/lib/labels';

const AREA_KINDS: Array<{ value: AreaKind; label: string }> = [
  { value: 'VILLAGE', label: 'Desa / Kelurahan' },
  { value: 'HAMLET', label: 'Dusun / Lingkungan' },
  { value: 'RW', label: 'RW' },
  { value: 'RT', label: 'RT' },
  { value: 'CUSTOM', label: 'Area Kustom' },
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

  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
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
      setError(err instanceof ApiClientError ? err.message : 'Gagal memuat daftar area.');
    } finally {
      setLoading(false);
    }
  }, [router, workspaceId]);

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
    setGpsStatus(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus(
        'Lokasi perangkat tidak tersedia. Anda tetap dapat membuat area secara manual di bawah.',
      );
      return;
    }

    setGpsStatus('Meminta izin lokasi perangkat...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsReading({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null,
        });
        setGpsStatus('Lokasi berhasil diambil (hanya ditampilkan lokal, tidak otomatis disimpan).');
      },
      () => {
        setGpsReading(null);
        setGpsStatus(
          'Izin lokasi ditolak atau gagal. Anda tetap dapat mendefinisikan area secara manual tanpa GPS.',
        );
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    let boundary: AreaBoundary | null = null;
    const trimmedBoundary = boundaryText.trim();
    if (trimmedBoundary.length > 0) {
      try {
        boundary = JSON.parse(trimmedBoundary) as AreaBoundary;
      } catch {
        setError('Format JSON batas area tidak valid.');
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
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan area.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/workspaces" className="text-sm font-medium text-green-700 hover:underline">
            ← Kembali ke Ruang Kerja
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Hierarki &amp; Batas Area
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelompokkan rumah per Desa, Dusun, RW, atau RT. Batas peta bersifat opsional.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestGps}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Gunakan Lokasi Saat Ini
        </button>
      </div>

      {gpsStatus && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
        >
          {gpsStatus}
          {gpsReading && (
            <span className="mt-1 block font-mono text-xs text-slate-600">
              lon: {gpsReading.lon.toFixed(6)}, lat: {gpsReading.lat.toFixed(6)}
              {gpsReading.accuracyMeters !== null ? ` (±${gpsReading.accuracyMeters} m)` : ''}
            </span>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-medium text-slate-900">Tambah Area</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="area-name" className="block text-sm font-medium text-slate-700">
                Nama area
              </label>
              <input
                id="area-name"
                type="text"
                required
                maxLength={120}
                placeholder="Contoh: RT 001 (sintetis)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="area-kind" className="block text-sm font-medium text-slate-700">
                Jenis
              </label>
              <select
                id="area-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as AreaKind)}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
              >
                {AREA_KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="area-parent" className="block text-sm font-medium text-slate-700">
              Area induk (opsional)
            </label>
            <select
              id="area-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
            >
              <option value="">Tanpa induk (level atas)</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name} ({formatAreaKind(area.kind)})
                </option>
              ))}
            </select>
          </div>

          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <summary className="cursor-pointer text-xs font-medium text-slate-700">
              Pengaturan lanjutan: Tempel batas GeoJSON (opsional)
            </summary>
            <p className="mt-1.5 text-xs text-slate-500">
              Tidak wajib diisi — Anda cukup mengisi Nama dan Jenis Area di atas.
            </p>
            <label htmlFor="area-boundary" className="sr-only">
              Batas GeoJSON Polygon/MultiPolygon (opsional)
            </label>
            <textarea
              id="area-boundary"
              rows={4}
              placeholder='{"type":"Polygon","coordinates":[[[110.0,-7.0],[110.002,-7.0],[110.002,-7.002],[110.0,-7.002],[110.0,-7.0]]]}'
              value={boundaryText}
              onChange={(e) => setBoundaryText(e.target.value)}
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900"
            />
          </details>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Area'}
          </button>
        </form>
      </section>

      <section className="mt-6 space-y-3" aria-label="Daftar area">
        <h2 className="text-base font-medium text-slate-900">Daftar Area</h2>
        {loading ? (
          <p className="text-sm text-slate-600">Memuat area...</p>
        ) : areas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
            Belum ada area. Tambahkan area berdasarkan label atau batas poligon.
          </div>
        ) : (
          areas.map((area) => {
            const parent = area.parentId ? areaById.get(area.parentId) : undefined;
            return (
              <article
                key={area.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-medium text-slate-900">{area.name}</h3>
                    <p className="text-xs text-slate-500">
                      {formatAreaKind(area.kind)}
                      {parent ? ` · Induk: ${parent.name}` : ' · Level atas'}
                      {area.areaSqm !== null
                        ? ` · ${(area.areaSqm / 1_000_000).toFixed(2)} km²`
                        : ' · Tanpa batas peta'}
                    </p>
                  </div>
                  {area.areaWarning && (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">
                      Area &gt; 1 km²
                    </span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
