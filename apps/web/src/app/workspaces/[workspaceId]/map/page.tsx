'use client';

import type {
  AreaDto,
  BuildingClassification,
  BuildingDetailDto,
  BuildingGeometry,
  BuildingViewportItemDto,
  DiscoveryJobDto,
  RecognitionInsightsDto,
  SearchResultItemDto,
} from '@petawarga/contracts';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BuildingDetailSheet from '@/components/building-detail-sheet';
import type { DrawToolMode, MapCenterTarget } from '@/components/neighborhood-map';
import {
  ApiClientError,
  createManualBuilding,
  getBuildingDetail,
  getRecognitionInsights,
  listAreas,
  listBuildingsViewport,
  listDiscoveryJobs,
  retryDiscoveryJob,
  searchWorkspace,
  startDiscoveryJob,
} from '@/lib/api-client';
import {
  computeBboxAround,
  type DeviceLocation,
  requestDeviceLocation,
} from '@/lib/device-location';
import {
  formatAreaKind,
  formatBuildingState,
  formatClassification,
  formatMappingMethod,
  formatRecognition,
  formatSearchKind,
  stateBadgeClass,
} from '@/lib/labels';
import { type BasemapKind, getBasemapProviders } from '@/lib/map-providers';

const NeighborhoodMap = dynamic(() => import('@/components/neighborhood-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[60vh] min-h-[360px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
      Memuat peta...
    </div>
  ),
});

const CLASSIFICATIONS: Array<{ value: BuildingClassification; label: string }> = [
  { value: 'UNKNOWN', label: 'Belum Diketahui' },
  { value: 'RESIDENTIAL', label: 'Rumah Tinggal' },
  { value: 'COMMERCIAL', label: 'Komersial / Toko' },
  { value: 'RELIGIOUS', label: 'Tempat Ibadah' },
  { value: 'PUBLIC_FACILITY', label: 'Fasilitas Umum' },
  { value: 'EDUCATION', label: 'Pendidikan' },
  { value: 'STORAGE', label: 'Gudang' },
  { value: 'OTHER', label: 'Lainnya' },
];

const DEFAULT_BBOX = '109.992000,-7.008000,110.008000,-6.992000';

export default function MapPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  const providers = useMemo(
    () =>
      getBasemapProviders(process.env.NEXT_PUBLIC_ESRI_API_KEY, {
        streetStyleUrl: process.env.NEXT_PUBLIC_MAP_STREET_STYLE_URL,
        streetAttribution: process.env.NEXT_PUBLIC_MAP_STREET_ATTRIBUTION,
      }),
    [],
  );
  const satelliteEnabled = providers.some((p) => p.kind === 'satellite' && p.enabled);
  const [basemapKind, setBasemapKind] = useState<BasemapKind>('street');
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [webGlMissing, setWebGlMissing] = useState(false);

  const [areas, setAreas] = useState<AreaDto[]>([]);
  const [buildings, setBuildings] = useState<BuildingViewportItemDto[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<BuildingDetailDto | null>(null);
  const [drawMode, setDrawMode] = useState<DrawToolMode>('select');
  const [classification, setClassification] = useState<BuildingClassification>('RESIDENTIAL');
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [label, setLabel] = useState('');
  const [bbox, setBbox] = useState(DEFAULT_BBOX);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [manualLon, setManualLon] = useState('110.000000');
  const [manualLat, setManualLat] = useState('-7.000000');
  const [jobs, setJobs] = useState<DiscoveryJobDto[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [insights, setInsights] = useState<RecognitionInsightsDto | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItemDto[]>([]);
  const [searching, setSearching] = useState(false);

  const [userLocation, setUserLocation] = useState<DeviceLocation | null>(null);
  const [centerTarget, setCenterTarget] = useState<MapCenterTarget | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const locationRequestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const locateDevice = useCallback(
    async (options: { animate: boolean; fillManualInputs?: boolean }): Promise<void> => {
      setLocating(true);
      const result = await requestDeviceLocation({
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: options.animate ? 0 : 60_000,
      });
      if (!mountedRef.current) return;
      setLocating(false);

      if (!result.ok) {
        setLocationNotice(result.message);
        return;
      }

      const { location } = result;
      setUserLocation(location);
      locationRequestIdRef.current += 1;
      setCenterTarget({
        lon: location.lon,
        lat: location.lat,
        requestId: locationRequestIdRef.current,
        animate: options.animate,
      });
      setBbox(computeBboxAround(location.lon, location.lat));
      if (options.fillManualInputs) {
        setManualLon(location.lon.toFixed(6));
        setManualLat(location.lat.toFixed(6));
      }
      const accuracyLabel =
        location.accuracyMeters !== null ? ` (±${location.accuracyMeters} m)` : '';
      setLocationNotice(
        `Peta dipusatkan ke lokasi perangkat saat ini${accuracyLabel}. Tidak disimpan ke server.`,
      );
    },
    [],
  );

  useEffect(() => {
    void locateDevice({ animate: false, fillManualInputs: false });
  }, [locateDevice]);

  const activeBasemap =
    providers.find((p) => p.kind === basemapKind && p.enabled) ?? providers[0]!;

  useEffect(() => {
    void listAreas(workspaceId)
      .then(setAreas)
      .catch(() => {
        // Non-blocking for map viewport loading.
      });
    void listDiscoveryJobs(workspaceId)
      .then(setJobs)
      .catch(() => {
        // Non-blocking.
      });
  }, [workspaceId]);

  const loadInsights = useCallback(async (): Promise<void> => {
    try {
      const data = await getRecognitionInsights(workspaceId, selectedAreaId || undefined);
      setInsights(data);
    } catch {
      // Non-blocking for map interaction.
    }
  }, [selectedAreaId, workspaceId]);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  const selectedArea = areas.find((a) => a.id === selectedAreaId);
  const latestJob = jobs[0];

  const fetchViewport = useCallback(
    async (targetBbox: string): Promise<void> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await listBuildingsViewport(workspaceId, targetBbox, {
          areaId: selectedAreaId || undefined,
          signal: controller.signal,
        });
        setBuildings(res.items);
        setTruncated(res.truncated);
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err instanceof ApiClientError ? err.message : 'Gagal memuat bangunan.');
      }
    },
    [router, selectedAreaId, workspaceId],
  );

  useEffect(() => {
    void fetchViewport(bbox);
    return () => {
      abortRef.current?.abort();
    };
  }, [bbox, fetchViewport]);

  useEffect(() => {
    if (!selectedBuildingId) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    void getBuildingDetail(workspaceId, selectedBuildingId)
      .then((detail) => {
        if (active) setSelectedDetail(detail);
      })
      .catch(() => {
        if (active) setSelectedDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedBuildingId, workspaceId]);

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const res = await searchWorkspace(workspaceId, trimmed, selectedAreaId || undefined);
      setSearchResults(res.items);
      if (res.items.length === 0) {
        setNotice(`Tidak ada hasil untuk "${trimmed}".`);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mencari data.');
    } finally {
      setSearching(false);
    }
  }

  function handleSelectSearchResult(item: SearchResultItemDto): void {
    setSelectedBuildingId(item.buildingId);
    if (item.center) {
      const [lon, lat] = item.center;
      locationRequestIdRef.current += 1;
      setCenterTarget({
        lon,
        lat,
        requestId: locationRequestIdRef.current,
        animate: true,
      });
      setBbox(computeBboxAround(lon, lat));
    }
    setSearchResults([]);
  }

  async function handleStartDiscovery(): Promise<void> {
    if (!selectedAreaId) return;
    setError(null);
    setNotice(null);
    setDiscovering(true);
    try {
      const job = await startDiscoveryJob(workspaceId, selectedAreaId);
      setJobs((prev) => [job, ...prev.filter((j) => j.jobId !== job.jobId)]);
      setNotice(`Job discovery (${job.status}) dikirim.`);
      const refreshed = await listDiscoveryJobs(workspaceId);
      setJobs(refreshed);
      await fetchViewport(bbox);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal memulai discovery bangunan.');
    } finally {
      setDiscovering(false);
    }
  }

  async function handleRetryJob(jobId: string): Promise<void> {
    setError(null);
    try {
      await retryDiscoveryJob(workspaceId, jobId);
      setJobs(await listDiscoveryJobs(workspaceId));
      await fetchViewport(bbox);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengulang job discovery.');
    }
  }

  async function handleGeometryCreated(
    geometry: BuildingGeometry,
    method: 'MANUAL_POLYGON' | 'MANUAL_MARKER',
  ): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      const created = await createManualBuilding(workspaceId, {
        areaId: selectedAreaId || null,
        classification,
        mappingMethod: method,
        geometry,
        label: label.trim() || null,
      });
      setLabel('');
      setDrawMode('select');
      setSelectedBuildingId(created.id);
      setNotice('Bangunan berhasil disimpan.');
      await fetchViewport(bbox);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan bangunan.');
    }
  }

  async function handleManualMarkerSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const lon = Number(manualLon);
    const lat = Number(manualLat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      setError('Koordinat harus berupa angka valid.');
      return;
    }
    await handleGeometryCreated({ type: 'Point', coordinates: [lon, lat] }, 'MANUAL_MARKER');
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/workspaces" className="text-sm font-medium text-green-700 hover:underline">
            ← Kembali ke Ruang Kerja
          </Link>
          <Link
            href={`/workspaces/${workspaceId}/insights`}
            className="ml-4 text-sm font-medium text-slate-700 hover:underline"
          >
            Ringkasan →
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Peta Lingkungan
          </h1>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tampilan peta atau daftar">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'map' && !webGlMissing}
            disabled={webGlMissing}
            onClick={() => setViewMode('map')}
            className={`min-h-[44px] rounded-lg px-4 text-sm font-medium ${
              viewMode === 'map' && !webGlMissing
                ? 'bg-green-700 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            Peta
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list' || webGlMissing}
            onClick={() => setViewMode('list')}
            className={`min-h-[44px] rounded-lg px-4 text-sm font-medium ${
              viewMode === 'list' || webGlMissing
                ? 'bg-green-700 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            Daftar
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <select
          aria-label="Filter area"
          value={selectedAreaId}
          onChange={(e) => setSelectedAreaId(e.target.value)}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">Semua area</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name} ({formatAreaKind(area.kind)})
            </option>
          ))}
        </select>

        <select
          aria-label="Klasifikasi bangunan baru"
          value={classification}
          onChange={(e) => setClassification(e.target.value as BuildingClassification)}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          {CLASSIFICATIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          aria-label="Label bangunan opsional"
          placeholder="Label opsional"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="min-h-[44px] flex-1 min-w-[140px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />

        {providers.map((p) => (
          <button
            key={p.kind}
            type="button"
            disabled={!p.enabled}
            onClick={() => setBasemapKind(p.kind)}
            title={!p.enabled ? 'API key satelit belum dikonfigurasi' : undefined}
            className={`min-h-[44px] rounded-lg px-3 text-sm font-medium ${
              activeBasemap.kind === p.kind
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700 disabled:opacity-50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {!satelliteEnabled && (
        <p className="mt-2 text-xs text-slate-600">
          Layer Satelit nonaktif (isi <code>NEXT_PUBLIC_ESRI_API_KEY</code> di <code>.env</code>).
          Cek umur citra satelit area Anda di{' '}
          <a
            href="https://livingatlas.arcgis.com/wayback/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-green-700 underline"
          >
            Esri World Imagery Wayback
          </a>
          .
        </p>
      )}

      {viewMode === 'map' && !webGlMissing && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Alat gambar peta">
          {(
            [
              { id: 'select', label: 'Pilih' },
              { id: 'polygon', label: 'Gambar Poligon' },
              { id: 'point', label: 'Taruh Penanda' },
            ] as Array<{ id: DrawToolMode; label: string }>
          ).map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => setDrawMode(tool.id)}
              className={`min-h-[44px] rounded-lg px-4 text-sm font-medium ${
                drawMode === tool.id
                  ? 'bg-green-700 text-white'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {tool.label}
            </button>
          ))}
          <button
            type="button"
            disabled={locating}
            onClick={() => {
              void locateDevice({ animate: true, fillManualInputs: false });
            }}
            className="min-h-[44px] rounded-lg border border-blue-700 bg-blue-50 px-4 text-sm font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50"
          >
            {locating ? 'Mencari Lokasi...' : 'Lokasi Saya'}
          </button>
          <button
            type="button"
            disabled={!selectedArea?.boundary || discovering}
            onClick={() => {
              void handleStartDiscovery();
            }}
            title={
              !selectedArea?.boundary
                ? 'Pilih area yang memiliki batas poligon terlebih dahulu'
                : undefined
            }
            className="min-h-[44px] rounded-lg border border-green-700 bg-green-50 px-4 text-sm font-medium text-green-800 hover:bg-green-100 disabled:opacity-50"
          >
            {discovering ? 'Memindai...' : 'Temukan Bangunan'}
          </button>
        </div>
      )}

      {viewMode === 'map' && !webGlMissing && drawMode !== 'select' && (
        <div
          role="status"
          className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900"
        >
          {drawMode === 'polygon'
            ? 'Mode Gambar Poligon: ketuk titik-titik sudut bangunan pada peta, lalu ketuk titik pertama atau klik ganda untuk menyelesaikan.'
            : 'Mode Taruh Penanda: ketuk satu titik di posisi rumah/bangunan pada peta.'}
        </div>
      )}

      <form
        onSubmit={(e) => {
          void handleSearchSubmit(e);
        }}
        className="mt-3 flex flex-wrap gap-2"
        role="search"
        aria-label="Cari rumah, keluarga, atau catatan pribadi"
      >
        <input
          type="search"
          aria-label="Cari rumah, anggota, atau catatan pribadi"
          placeholder="Cari rumah, nomor, keluarga, atau catatan Anda..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!e.target.value.trim()) setSearchResults([]);
          }}
          className="min-h-[44px] flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        />
        <button
          type="submit"
          disabled={searching}
          className="min-h-[44px] rounded-lg bg-slate-900 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {searching ? 'Mencari...' : 'Cari'}
        </button>
      </form>

      {searchResults.length > 0 && (
        <ul
          aria-label="Hasil pencarian"
          className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white"
        >
          {searchResults.map((item) => (
            <li key={`${item.kind}:${item.id}`}>
              <button
                type="button"
                onClick={() => handleSelectSearchResult(item)}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-slate-50"
              >
                <span>
                  <strong className="text-slate-900">{item.title}</strong>
                  {item.subtitle ? (
                    <span className="ml-2 text-xs text-slate-500">{item.subtitle}</span>
                  ) : null}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {formatSearchKind(item.kind)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {insights && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
        >
          <span>
            Rumah aktif: <strong>{insights.totalHouses}</strong>
          </span>
          <span>
            Kenal: <strong>{insights.knownCount}</strong> ({insights.knownPercent}%)
          </span>
          <span>
            Sebagian: <strong>{insights.partialCount}</strong>
          </span>
          <span>
            Belum kenal: <strong>{insights.unknownCount}</strong>
          </span>
        </div>
      )}

      {latestJob && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
        >
          <span>
            Discovery terakhir: <strong>{latestJob.status}</strong> · {latestJob.processedCount}{' '}
            kandidat ({latestJob.pagesProcessed} hal.)
            {latestJob.errorCode ? ` · ${latestJob.errorCode}` : ''}
          </span>
          {latestJob.status === 'FAILED' && (
            <button
              type="button"
              onClick={() => {
                void handleRetryJob(latestJob.jobId);
              }}
              className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-800 hover:bg-slate-50"
            >
              Ulangi
            </button>
          )}
        </div>
      )}

      {locationNotice && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900"
        >
          {locationNotice}
        </div>
      )}

      {webGlMissing && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          WebGL tidak tersedia di perangkat ini. Menggunakan tampilan daftar sebagai alternatif.
        </div>
      )}

      {truncated && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          Menampilkan 500 bangunan pertama di viewport ini. Perbesar peta untuk melihat seluruhnya.
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="mt-4">
        {viewMode === 'map' && !webGlMissing ? (
          <>
            <NeighborhoodMap
              basemap={activeBasemap}
              buildings={buildings}
              drawMode={drawMode}
              selectedBuildingId={selectedBuildingId}
              centerTarget={centerTarget}
              userLocation={userLocation}
              onViewportChange={setBbox}
              onSelectBuilding={setSelectedBuildingId}
              onGeometryCreated={(geom, method) => {
                void handleGeometryCreated(geom, method);
              }}
              onWebGlUnavailable={() => {
                setWebGlMissing(true);
                setViewMode('list');
              }}
            />
            <ul
              aria-label="Keterangan warna peta"
              className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <li className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-green-700" aria-hidden="true" />
                Sudah Kenal
              </li>
              <li className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-amber-500" aria-hidden="true" />
                Kenal Sebagian
              </li>
              <li className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-slate-500" aria-hidden="true" />
                Belum Kenal
              </li>
              <li className="flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm border border-dashed border-slate-500 bg-slate-200"
                  aria-hidden="true"
                />
                Kandidat Otomatis
              </li>
              <li className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-blue-600" aria-hidden="true" />
                Rumah Saya
              </li>
            </ul>
          </>
        ) : (
          <section className="space-y-4" aria-label="Alternatif daftar bangunan">
            <form
              onSubmit={handleManualMarkerSubmit}
              className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
            >
              <div>
                <label htmlFor="manual-lon" className="block text-xs font-medium text-slate-700">
                  Longitude
                </label>
                <input
                  id="manual-lon"
                  type="text"
                  required
                  value={manualLon}
                  onChange={(e) => setManualLon(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="manual-lat" className="block text-xs font-medium text-slate-700">
                  Latitude
                </label>
                <input
                  id="manual-lat"
                  type="text"
                  required
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => {
                    void locateDevice({ animate: false, fillManualInputs: true });
                  }}
                  className="min-h-[44px] rounded-lg border border-blue-700 bg-blue-50 px-3 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                >
                  {locating ? 'Mencari...' : 'Lokasi Saya'}
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-lg bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800"
                >
                  Simpan Penanda
                </button>
              </div>
            </form>

            {buildings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
                Belum ada bangunan di viewport ini.
              </div>
            ) : (
              <div className="space-y-2">
                {buildings.map((item) => (
                  <button
                    key={item.buildingId}
                    type="button"
                    onClick={() => setSelectedBuildingId(item.buildingId)}
                    className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-4 text-left ${
                      selectedBuildingId === item.buildingId
                        ? 'border-green-700 bg-green-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {formatClassification(item.classification)}
                        {item.isHome ? ' · Rumah Saya' : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatMappingMethod(item.mappingMethod)}
                        {item.recognition ? ` · ${formatRecognition(item.recognition)}` : ''}
                        {item.overlapStatus === 'PARTIAL' ? ' · Sebagian di luar batas' : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${stateBadgeClass(item.state)}`}
                    >
                      {formatBuildingState(item.state)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {selectedDetail && (
        <BuildingDetailSheet
          key={`${selectedDetail.id}:${selectedDetail.version}`}
          workspaceId={workspaceId}
          building={selectedDetail}
          classifications={CLASSIFICATIONS}
          onUpdated={(updated, message) => {
            setNotice(message);
            setSelectedDetail(updated);
            if (!updated) setSelectedBuildingId(null);
            void fetchViewport(bbox);
            void loadInsights();
          }}
          onRecognitionChanged={() => {
            void fetchViewport(bbox);
            void loadInsights();
          }}
          onClose={() => setSelectedBuildingId(null)}
        />
      )}
    </main>
  );
}
