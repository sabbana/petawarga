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
import {
  Building2,
  GraduationCap,
  HelpCircle,
  Home,
  Landmark,
  Layers,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MousePointer2,
  Pentagon,
  Scan,
  Search,
  Store,
  Tag,
  Warehouse,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppShell from '@/components/layout/app-shell';
import type { DrawToolMode, MapCenterTarget } from '@/components/neighborhood-map';
import { StatusBadge } from '@/components/ui/badge';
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
import { MAP_STATUS_COLORS } from '@/lib/design-tokens';
import {
  BUILDING_FOCUS_ZOOM,
  BUILDING_TYPE_COLORS,
  getPolygonCenter,
} from '@/lib/map-markers';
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
} from '@/lib/labels';
import { type BasemapKind, getBasemapProviders } from '@/lib/map-providers';

const NeighborhoodMap = dynamic(() => import('@/components/neighborhood-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[58vh] min-h-[350px] items-center justify-center rounded-[10px] border border-border bg-surface text-[13px] text-muted-foreground min-[791px]:h-[calc(100vh-225px)]">
      Memuat peta...
    </div>
  ),
});

const BuildingDetailSheet = dynamic(() => import('@/components/building-detail-sheet'), {
  ssr: false,
  loading: () => (
    <div className="rounded-[10px] border border-border bg-surface p-4 text-[13px] text-muted-foreground">
      Memuat detail...
    </div>
  ),
});

const CLASSIFICATIONS: Array<{ value: BuildingClassification; label: string }> = [
  { value: 'UNKNOWN', label: 'Belum diketahui' },
  { value: 'RESIDENTIAL', label: 'Rumah tinggal' },
  { value: 'COMMERCIAL', label: 'Toko / usaha' },
  { value: 'RELIGIOUS', label: 'Tempat ibadah' },
  { value: 'PUBLIC_FACILITY', label: 'Fasilitas umum' },
  { value: 'EDUCATION', label: 'Sekolah / pendidikan' },
  { value: 'STORAGE', label: 'Gudang' },
  { value: 'OTHER', label: 'Lainnya' },
];

const DEFAULT_BBOX = '109.992000,-7.008000,110.008000,-6.992000';

export default function MapPage() {
  const params = useParams<{ workspaceId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const workspaceId = params.workspaceId;
  const initialBuildingId = searchParams.get('buildingId');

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
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(initialBuildingId);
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
  const focusedInitialIdRef = useRef<string | null>(null);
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
      setLocationNotice(`Peta dipusatkan ke lokasi perangkat${accuracyLabel} (tidak disimpan).`);
    },
    [],
  );

  useEffect(() => {
    if (!initialBuildingId) {
      void locateDevice({ animate: false, fillManualInputs: false });
    }
  }, [initialBuildingId, locateDevice]);

  const activeBasemap =
    providers.find((p) => p.kind === basemapKind && p.enabled) ?? providers[0]!;

  // Parallel initial metadata fetch (no waterfall).
  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      listAreas(workspaceId),
      listDiscoveryJobs(workspaceId),
      getRecognitionInsights(workspaceId, selectedAreaId || undefined),
    ]).then(([areasRes, jobsRes, insightsRes]) => {
      if (!active) return;
      if (areasRes.status === 'fulfilled') setAreas(areasRes.value);
      if (jobsRes.status === 'fulfilled') setJobs(jobsRes.value);
      if (insightsRes.status === 'fulfilled') setInsights(insightsRes.value);
    });
    return () => {
      active = false;
    };
  }, [selectedAreaId, workspaceId]);

  const loadInsights = useCallback(async (): Promise<void> => {
    try {
      setInsights(await getRecognitionInsights(workspaceId, selectedAreaId || undefined));
    } catch {
      // Non-blocking for map interaction.
    }
  }, [selectedAreaId, workspaceId]);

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
        if (err instanceof DOMException && err.name === 'AbortError') return;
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
        if (!active) return;
        setSelectedDetail(detail);
        if (
          initialBuildingId &&
          detail.id === initialBuildingId &&
          focusedInitialIdRef.current !== initialBuildingId
        ) {
          const center = getPolygonCenter(detail.geometry);
          if (center) {
            focusedInitialIdRef.current = initialBuildingId;
            const [lon, lat] = center;
            locationRequestIdRef.current += 1;
            setCenterTarget({
              lon,
              lat,
              zoom: BUILDING_FOCUS_ZOOM,
              requestId: locationRequestIdRef.current,
              animate: true,
            });
            setBbox(computeBboxAround(lon, lat));
          }
        }
      })
      .catch(() => {
        if (active) setSelectedDetail(null);
      });
    return () => {
      active = false;
    };
  }, [initialBuildingId, selectedBuildingId, workspaceId]);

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
      if (res.items.length === 0) setNotice(`Tidak ada hasil untuk "${trimmed}".`);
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
        zoom: BUILDING_FOCUS_ZOOM,
        requestId: locationRequestIdRef.current,
        animate: true,
      });
      setBbox(computeBboxAround(lon, lat));
    }
    setSearchResults([]);
  }

  async function pollDiscoveryJob(jobId: string): Promise<void> {
    const maxAttempts = 30;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      const latestJobs = await listDiscoveryJobs(workspaceId);
      setJobs(latestJobs);
      const current = latestJobs.find((j) => j.jobId === jobId);
      if (!current || current.status === 'SUCCEEDED' || current.status === 'FAILED') {
        await fetchViewport(bbox);
        if (current?.status === 'SUCCEEDED') {
          setNotice(
            `Pemindaian selesai (${current.provider}): ${current.processedCount} kandidat diproses.`,
          );
        } else if (current?.status === 'FAILED') {
          setError(`Pemindaian gagal (${current.errorCode ?? 'UNKNOWN'}). Coba ulangi.`);
        }
        return;
      }
    }
    setNotice('Pemindaian masih berjalan di latar belakang. Geser peta untuk menyegarkan.');
  }

  async function handleStartDiscovery(): Promise<void> {
    if (!selectedAreaId) return;
    setError(null);
    setNotice(null);
    setDiscovering(true);
    try {
      const job = await startDiscoveryJob(workspaceId, selectedAreaId);
      setJobs((prev) => [job, ...prev.filter((j) => j.jobId !== job.jobId)]);
      setNotice(`Job pemindaian (${job.provider}) sedang diproses...`);
      if (job.status === 'PENDING' || job.status === 'RUNNING') {
        await pollDiscoveryJob(job.jobId);
      } else {
        setJobs(await listDiscoveryJobs(workspaceId));
        await fetchViewport(bbox);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal memulai pemindaian bangunan.');
    } finally {
      setDiscovering(false);
    }
  }

  async function handleRetryJob(jobId: string): Promise<void> {
    setError(null);
    setDiscovering(true);
    try {
      const job = await retryDiscoveryJob(workspaceId, jobId);
      setNotice(`Mengulang pemindaian (${job.provider})...`);
      await pollDiscoveryJob(jobId);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal mengulang job pemindaian.');
    } finally {
      setDiscovering(false);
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
      await Promise.all([fetchViewport(bbox), loadInsights()]);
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
    <AppShell workspaceId={workspaceId} fullBleed>
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3">
        <div className="min-w-0">
          <h1 className="text-[20px] leading-[26px] font-semibold tracking-tight text-foreground min-[791px]:text-[22px]">
            Peta Lingkungan
          </h1>
          {insights && (
            <p className="text-[12px] text-muted-foreground">
              {insights.totalHouses} rumah terdaftar · {insights.knownCount} dikenal (
              {insights.knownPercent}%) · {insights.unknownCount} belum dikenal
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-[8px] border border-border bg-background p-0.5"
            role="tablist"
            aria-label="Tampilan peta atau daftar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'map' && !webGlMissing}
              disabled={webGlMissing}
              onClick={() => setViewMode('map')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium min-[791px]:min-h-[32px] ${
                viewMode === 'map' && !webGlMissing
                  ? 'bg-surface text-foreground shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Peta
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list' || webGlMissing}
              onClick={() => setViewMode('list')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium min-[791px]:min-h-[32px] ${
                viewMode === 'list' || webGlMissing
                  ? 'bg-surface text-foreground shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Daftar
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setViewMode('map');
              setDrawMode('point');
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground hover:opacity-90 min-[791px]:min-h-[36px]"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Tambah rumah
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="space-y-2 border-b border-border bg-surface px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              void handleSearchSubmit(e);
            }}
            className="relative flex min-w-[200px] flex-1 gap-1.5"
            role="search"
            aria-label="Cari rumah, keluarga, atau catatan pribadi"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari rumah, anggota, atau catatan pribadi"
                placeholder="Cari rumah, warga, atau catatan..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) setSearchResults([]);
                }}
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-background pr-3 pl-8 text-[13px] text-foreground min-[791px]:min-h-[36px]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="min-h-[44px] rounded-[8px] border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface min-[791px]:min-h-[36px]"
            >
              {searching ? '...' : 'Cari'}
            </button>
          </form>

          <select
            aria-label="Filter area"
            value={selectedAreaId}
            onChange={(e) => setSelectedAreaId(e.target.value)}
            className="min-h-[44px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground min-[791px]:min-h-[36px]"
          >
            <option value="">Semua area</option>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name} ({formatAreaKind(area.kind)})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1.5" aria-label="Lapisan peta">
            {providers.map((p) => (
              <button
                key={p.kind}
                type="button"
                disabled={!p.enabled}
                onClick={() => setBasemapKind(p.kind)}
                title={!p.enabled ? 'API key satelit belum dikonfigurasi' : undefined}
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-[8px] border px-2.5 text-[13px] font-medium min-[791px]:min-h-[36px] ${
                  activeBasemap.kind === p.kind
                    ? 'border-accent bg-accent-surface text-accent'
                    : 'border-border bg-background text-muted-foreground disabled:opacity-50'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {viewMode === 'map' && !webGlMissing && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Alat gambar peta">
            {(
              [
                { id: 'select', label: 'Pilih', icon: MousePointer2 },
                { id: 'polygon', label: 'Poligon', icon: Pentagon },
                { id: 'point', label: 'Penanda', icon: MapPin },
              ] as Array<{ id: DrawToolMode; label: string; icon: typeof MousePointer2 }>
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setDrawMode(tool.id)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium min-[791px]:min-h-[36px] ${
                    drawMode === tool.id
                      ? 'border-accent bg-accent-surface text-accent font-semibold'
                      : 'border-border bg-surface text-foreground hover:bg-background'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tool.label}
                </button>
              );
            })}

            <button
              type="button"
              disabled={locating}
              onClick={() => {
                void locateDevice({ animate: true, fillManualInputs: false });
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-foreground hover:bg-background disabled:opacity-50 min-[791px]:min-h-[36px]"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[#3976CA]" aria-hidden="true" />
              {locating ? 'Mencari...' : 'Lokasi saya'}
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 min-[791px]:min-h-[36px]"
            >
              <Scan className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {discovering ? 'Memindai...' : 'Temukan bangunan'}
            </button>

            {drawMode !== 'select' && (
              <select
                aria-label="Klasifikasi bangunan baru"
                value={classification}
                onChange={(e) => setClassification(e.target.value as BuildingClassification)}
                className="min-h-[44px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground min-[791px]:min-h-[36px]"
              >
                {CLASSIFICATIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {searchResults.length > 0 && (
          <ul
            aria-label="Hasil pencarian"
            className="divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface"
          >
            {searchResults.map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <button
                  type="button"
                  onClick={() => handleSelectSearchResult(item)}
                  className="flex min-h-[44px] w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-accent-surface/50"
                >
                  <span className="truncate">
                    <strong className="text-foreground">{item.title}</strong>
                    {item.subtitle ? (
                      <span className="ml-2 text-[12px] text-muted-foreground">
                        {item.subtitle}
                      </span>
                    ) : null}
                  </span>
                  <StatusBadge tone="unknown">{formatSearchKind(item.kind)}</StatusBadge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Inline status banners */}
      <div className="space-y-2 px-4 pt-2 empty:hidden">
        {viewMode === 'map' && !webGlMissing && drawMode !== 'select' && (
          <p
            role="status"
            className="rounded-[8px] border border-accent/25 bg-accent-surface px-3 py-2 text-[12px] text-accent"
          >
            {drawMode === 'polygon'
              ? 'Mode Poligon: ketuk titik sudut bangunan di peta, lalu ketuk titik pertama atau klik ganda untuk menyimpan.'
              : 'Mode Penanda: ketuk satu titik di posisi rumah pada peta.'}
          </p>
        )}
        {!satelliteEnabled && (
          <p className="text-[12px] text-muted-foreground">
            Satelit nonaktif (isi <code>NEXT_PUBLIC_ESRI_API_KEY</code> di <code>.env</code>). Cek
            umur citra di{' '}
            <a
              href="https://livingatlas.arcgis.com/wayback/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-accent underline"
            >
              Esri Wayback
            </a>
            .
          </p>
        )}
        {latestJob && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface px-3 py-1.5 text-[12px] text-muted-foreground"
          >
            <span>
              Pemindaian terakhir: <strong className="text-foreground">{latestJob.status}</strong> ·{' '}
              {latestJob.processedCount} kandidat ({latestJob.pagesProcessed} hal.)
              {latestJob.errorCode ? ` · ${latestJob.errorCode}` : ''}
            </span>
            {latestJob.status === 'FAILED' && (
              <button
                type="button"
                onClick={() => {
                  void handleRetryJob(latestJob.jobId);
                }}
                className="rounded-[6px] border border-border px-2 py-0.5 font-medium text-foreground hover:bg-background"
              >
                Ulangi
              </button>
            )}
          </div>
        )}
        {locationNotice && (
          <p
            role="status"
            className="rounded-[8px] border border-[#3976CA]/30 bg-[#3976CA]/10 px-3 py-1.5 text-[12px] text-foreground"
          >
            {locationNotice}
          </p>
        )}
        {webGlMissing && (
          <p
            role="status"
            className="rounded-[8px] border border-warning/30 bg-warning-surface px-3 py-2 text-[13px] text-foreground"
          >
            WebGL tidak tersedia. Menggunakan tampilan daftar.
          </p>
        )}
        {truncated && (
          <p
            role="status"
            className="rounded-[8px] border border-warning/30 bg-warning-surface px-3 py-2 text-[13px] text-foreground"
          >
            Menampilkan 500 bangunan pertama. Perbesar peta untuk melihat seluruhnya.
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-[8px] border border-accent/25 bg-accent-surface px-3 py-2 text-[13px] text-accent"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-[8px] border border-destructive/40 bg-surface px-3 py-2 text-[13px] text-destructive"
          >
            {error}
          </p>
        )}
      </div>

      {/* Main dominant map + contextual detail panel */}
      <div className="grid flex-1 gap-3 p-4 min-[791px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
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
              <div className="mt-2 space-y-2 rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-muted-foreground">
                <ul
                  aria-label="Keterangan warna peta"
                  className="flex flex-wrap gap-x-4 gap-y-1.5"
                >
                  {[
                    { color: MAP_STATUS_COLORS.known, label: 'Sudah dikenal' },
                    { color: MAP_STATUS_COLORS.partial, label: 'Dikenal sebagian' },
                    { color: MAP_STATUS_COLORS.unknown, label: 'Belum dikenal' },
                    { color: MAP_STATUS_COLORS.candidate, label: 'Kandidat', dashed: true },
                    { color: MAP_STATUS_COLORS.ownHomeOverlay, label: 'Rumah saya' },
                  ].map((item) => (
                    <li key={item.label} className="flex items-center gap-1.5">
                      <span
                        className={`inline-block h-3 w-3 rounded-[3px] ${item.dashed ? 'border border-dashed border-muted-foreground' : ''}`}
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </li>
                  ))}
                </ul>
                <ul
                  aria-label="Keterangan ikon jenis bangunan"
                  className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-border pt-2"
                >
                  {[
                    { Icon: Home, color: MAP_STATUS_COLORS.known, label: 'Rumah' },
                    { Icon: Store, color: BUILDING_TYPE_COLORS.COMMERCIAL, label: 'Toko / Usaha' },
                    { Icon: Landmark, color: BUILDING_TYPE_COLORS.RELIGIOUS, label: 'Tempat Ibadah' },
                    { Icon: Building2, color: BUILDING_TYPE_COLORS.PUBLIC_FACILITY, label: 'Fasilitas Umum' },
                    { Icon: GraduationCap, color: BUILDING_TYPE_COLORS.EDUCATION, label: 'Sekolah' },
                    { Icon: Warehouse, color: BUILDING_TYPE_COLORS.STORAGE, label: 'Gudang' },
                    { Icon: Tag, color: BUILDING_TYPE_COLORS.OTHER, label: 'Lainnya' },
                    { Icon: HelpCircle, color: BUILDING_TYPE_COLORS.UNKNOWN, label: 'Belum Diketahui' },
                  ].map(({ Icon, color, label: itemLabel }) => (
                    <li key={itemLabel} className="flex items-center gap-1.5">
                      <span
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      >
                        <Icon className="h-2.5 w-2.5" strokeWidth={2.4} />
                      </span>
                      {itemLabel}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <section className="space-y-3" aria-label="Alternatif daftar bangunan">
              <form
                onSubmit={handleManualMarkerSubmit}
                className="grid gap-3 rounded-[10px] border border-border bg-surface p-4 sm:grid-cols-3"
              >
                <div>
                  <label
                    htmlFor="manual-lon"
                    className="block text-[12px] font-medium text-muted-foreground"
                  >
                    Longitude
                  </label>
                  <input
                    id="manual-lon"
                    type="text"
                    required
                    value={manualLon}
                    onChange={(e) => setManualLon(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 font-mono text-[14px] text-foreground"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-lat"
                    className="block text-[12px] font-medium text-muted-foreground"
                  >
                    Latitude
                  </label>
                  <input
                    id="manual-lat"
                    type="text"
                    required
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 font-mono text-[14px] text-foreground"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    disabled={locating}
                    onClick={() => {
                      void locateDevice({ animate: false, fillManualInputs: true });
                    }}
                    className="min-h-[44px] rounded-[8px] border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface"
                  >
                    Lokasi
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                  >
                    Simpan
                  </button>
                </div>
              </form>

              {buildings.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border bg-surface p-6 text-center text-[13px] text-muted-foreground">
                  Belum ada bangunan di viewport ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {buildings.map((item) => (
                    <button
                      key={item.buildingId}
                      type="button"
                      onClick={() => {
                        setSelectedBuildingId(item.buildingId);
                        const center = getPolygonCenter(item.geometry);
                        if (center) {
                          locationRequestIdRef.current += 1;
                          setCenterTarget({
                            lon: center[0],
                            lat: center[1],
                            zoom: BUILDING_FOCUS_ZOOM,
                            requestId: locationRequestIdRef.current,
                            animate: true,
                          });
                        }
                      }}
                      className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-[10px] border p-3.5 text-left ${
                        selectedBuildingId === item.buildingId
                          ? 'border-accent bg-accent-surface/60'
                          : 'border-border bg-surface hover:bg-background'
                      }`}
                    >
                      <div>
                        <p className="text-[14px] font-semibold text-foreground">
                          {formatClassification(item.classification)}
                          {item.isHome ? ' · Rumah saya' : ''}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatMappingMethod(item.mappingMethod)}
                          {item.recognition ? ` · ${formatRecognition(item.recognition)}` : ''}
                        </p>
                      </div>
                      <StatusBadge tone={item.state === 'REGISTERED' ? 'known' : 'candidate'}>
                        {formatBuildingState(item.state)}
                      </StatusBadge>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right contextual panel (stacked on mobile) */}
        <aside
          aria-label="Panel detail bangunan"
          className="min-w-0 min-[791px]:max-h-[calc(100vh-190px)] min-[791px]:overflow-y-auto"
        >
          {selectedDetail ? (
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
          ) : (
            <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface px-4 py-8 text-center">
              <MapPin className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-semibold text-foreground">Pilih bangunan</p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Ketuk bangunan pada peta atau daftar untuk melihat detail, keluarga, foto, dan
                catatan pribadi.
              </p>
            </div>
          )}
        </aside>
      </div>
    </AppShell>
  );
}
