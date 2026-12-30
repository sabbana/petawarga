'use client';

import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  type AreaDto,
  type BuildingClassification,
  type BuildingDetailDto,
  type BuildingGeometry,
  type BuildingViewportItemDto,
  type DiscoveryJobDto,
  type IncidentCategory,
  type IncidentGeometry,
  type IncidentReportDto,
  type IncidentSeverity,
  type OccupancyStatus,
  type RecognitionInsightsDto,
  type RecognitionStatus,
  type SearchResultItemDto,
} from '@petawarga/contracts';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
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
  Maximize2,
  Minimize2,
  MousePointer2,
  Pentagon,
  Route,
  Scan,
  Search,
  Share2,
  SlidersHorizontal,
  Store,
  Tag,
  Warehouse,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspaceContext } from '@/components/layout/workspace-context';
import { useI18n } from '@/lib/i18n';
import type { DrawToolMode, MapCenterTarget, MapLayerMode } from '@/components/neighborhood-map';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import {
  ApiClientError,
  createIncident,
  createManualBuilding,
  getBuildingDetail,
  getRecognitionInsights,
  listAreas,
  listBuildingsOverview,
  listBuildingsViewport,
  listDiscoveryJobs,
  listIncidents,
  retryDiscoveryJob,
  searchWorkspace,
  startDiscoveryJob,
  updateBuildingGeometry,
} from '@/lib/api-client';
import { MAP_STATUS_COLORS } from '@/lib/design-tokens';
import {
  formatIncidentCategory,
  formatIncidentGeometryKind,
  formatIncidentSeverity,
  formatIncidentStatus,
  formatIncidentTtlRemaining,
  INCIDENT_SEVERITY_COLORS,
} from '@/lib/incident-labels';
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

const IncidentDetailSheet = dynamic(() => import('@/components/incident-detail-sheet'), {
  ssr: false,
  loading: () => (
    <div className="rounded-[10px] border border-border bg-surface p-4 text-[13px] text-muted-foreground">
      Memuat detail kejadian...
    </div>
  ),
});

const IncidentSharePanel = dynamic(() => import('@/components/incident-share-panel'), {
  ssr: false,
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

  const toast = useToast();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const localizedClassifications = useMemo(
    () =>
      CLASSIFICATIONS.map((c) => ({
        value: c.value,
        label: formatClassification(c.value, locale),
      })),
    [locale],
  );
  const [areas, setAreas] = useState<AreaDto[]>([]);
  const workspaceCtx = useWorkspaceContext();
  const currentWorkspace = workspaceCtx?.workspace ?? null;
  const isOwner = Boolean(currentWorkspace && currentWorkspace.role === 'OWNER');
  const isModerator = Boolean(
    currentWorkspace && (currentWorkspace.role === 'OWNER' || currentWorkspace.role === 'ADMIN'),
  );
  const canDirectEdit = Boolean(
    !currentWorkspace ||
      currentWorkspace.role === 'OWNER' ||
      currentWorkspace.role === 'ADMIN' ||
      currentWorkspace.role === 'EDITOR',
  );
  const canManageSharing = Boolean(isOwner && currentWorkspace?.visibility === 'SHARED');

  // Phase 4: Layer Kejadian & Bencana Publik state (strictly separated from private buildings)
  const initialLayerParam = searchParams.get('layer');
  const [layerMode, setLayerMode] = useState<MapLayerMode>(
    initialLayerParam === 'incidents' ? 'incidents' : 'buildings',
  );
  const [incidentScope, setIncidentScope] = useState<'active' | 'history'>('active');
  const [incidentCategoryFilter, setIncidentCategoryFilter] = useState<IncidentCategory | ''>('');
  const [incidents, setIncidents] = useState<IncidentReportDto[]>([]);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [incidentShareOpen, setIncidentShareOpen] = useState(false);
  const [newIncidentTitle, setNewIncidentTitle] = useState('');
  const [newIncidentCategory, setNewIncidentCategory] = useState<IncidentCategory>('FLOOD');
  const [newIncidentSeverity, setNewIncidentSeverity] = useState<IncidentSeverity>('HIGH');
  const [newIncidentDepthCm, setNewIncidentDepthCm] = useState('');

  const [buildings, setBuildings] = useState<BuildingViewportItemDto[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(initialBuildingId);
  const [selectedDetail, setSelectedDetail] = useState<BuildingDetailDto | null>(null);
  const [drawMode, setDrawMode] = useState<DrawToolMode>('select');
  const [classification, setClassification] = useState<BuildingClassification>('RESIDENTIAL');
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [filterClassification, setFilterClassification] = useState<BuildingClassification | ''>('');
  const [filterRecognition, setFilterRecognition] = useState<RecognitionStatus | ''>('');
  const [filterOccupancy, setFilterOccupancy] = useState<OccupancyStatus | ''>('');
  const [upgradingBuilding, setUpgradingBuilding] = useState<BuildingDetailDto | null>(null);
  const [label, setLabel] = useState('');
  const [bbox, setBbox] = useState(DEFAULT_BBOX);
  const [viewportReady, setViewportReady] = useState(false);
  const [isZoomedOut, setIsZoomedOut] = useState(false);
  const [fitAllRequestId, setFitAllRequestId] = useState(0);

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
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hasActiveFilterOrTool = Boolean(
    selectedAreaId ||
      filterClassification ||
      filterRecognition ||
      filterOccupancy ||
      drawMode !== 'select',
  );

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const abortRef = useRef<AbortController | null>(null);
  const locationRequestIdRef = useRef(0);
  const autoLocateRanRef = useRef(false);
  const focusedInitialIdRef = useRef<string | null>(null);
  const truncatedNotifiedRef = useRef(false);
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
      let result = await requestDeviceLocation({
        enableHighAccuracy: options.animate,
        timeout: options.animate ? 10_000 : 6_000,
        maximumAge: options.animate ? 0 : 300_000,
      });
      // Fallback to low-accuracy Wi-Fi/network positioning when high-accuracy fails (e.g., macOS CoreLocation).
      if (
        options.animate &&
        !result.ok &&
        (result.reason === 'unavailable' || result.reason === 'timeout')
      ) {
        result = await requestDeviceLocation({
          enableHighAccuracy: false,
          timeout: 8_000,
          maximumAge: 300_000,
        });
      }
      if (!mountedRef.current) return;
      setLocating(false);

      const activeEn =
        typeof document !== 'undefined' ? document.documentElement.lang === 'en' : isEn;
      if (!result.ok) {
        // Avoid noisy warnings on passive mount when a desktop/indoor device has no location fix.
        if (options.animate || result.reason === 'denied') {
          if (activeEn) {
            const enMsg =
              result.reason === 'denied'
                ? 'Location permission denied. Using temporary default map location.'
                : result.reason === 'timeout'
                  ? 'Location request timed out. Using temporary default map location.'
                  : result.reason === 'unsupported'
                    ? 'Browser does not support device location. Using temporary default map location.'
                    : 'Device location unavailable. Using temporary default map location.';
            toast.warning(enMsg);
          } else {
            toast.warning(result.message);
          }
        }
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
      toast.info(
        activeEn
          ? `Map centered on device location${accuracyLabel} (not saved).`
          : `Peta dipusatkan ke lokasi perangkat${accuracyLabel} (tidak disimpan).`,
      );
    },
    [isEn, toast],
  );

  useEffect(() => {
    if (!initialBuildingId && !autoLocateRanRef.current) {
      autoLocateRanRef.current = true;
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
      isModerator
        ? listIncidents(workspaceId, { scope: 'active', status: 'REPORTED' })
        : Promise.resolve([] as IncidentReportDto[]),
    ]).then(([areasRes, jobsRes, insightsRes, pendingRes]) => {
      if (!active) return;
      if (areasRes.status === 'fulfilled') setAreas(areasRes.value);
      if (jobsRes.status === 'fulfilled') setJobs(jobsRes.value);
      if (insightsRes.status === 'fulfilled') setInsights(insightsRes.value);
      if (pendingRes.status === 'fulfilled') setPendingReportsCount(pendingRes.value.length);
    });
    return () => {
      active = false;
    };
  }, [isModerator, selectedAreaId, workspaceId]);

  const loadInsights = useCallback(async (): Promise<void> => {
    try {
      setInsights(await getRecognitionInsights(workspaceId, selectedAreaId || undefined));
    } catch {
      // Non-blocking for map interaction.
    }
  }, [selectedAreaId, workspaceId]);

  const fetchIncidents = useCallback(async (): Promise<void> => {
    try {
      const items = await listIncidents(workspaceId, {
        scope: incidentScope,
        areaId: selectedAreaId || undefined,
        category: incidentCategoryFilter || undefined,
      });
      setIncidents(items);
      if (incidentScope === 'active' && !incidentCategoryFilter && !selectedAreaId) {
        setPendingReportsCount(items.filter((i) => i.status === 'REPORTED').length);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace('/login');
        return;
      }
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to load incidents.'
            : 'Gagal memuat laporan kejadian.',
      );
    }
  }, [incidentCategoryFilter, incidentScope, isEn, router, selectedAreaId, toast, workspaceId]);

  useEffect(() => {
    if (layerMode !== 'incidents') return;
    void fetchIncidents();
  }, [fetchIncidents, layerMode]);

  const selectedIncident = useMemo(
    () => incidents.find((item) => item.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId],
  );

  const selectedArea = areas.find((a) => a.id === selectedAreaId);
  const latestJob = jobs[0];

  const fetchViewport = useCallback(
    async (targetBbox: string, useOverview = isZoomedOut): Promise<void> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const commonOpts = {
          areaId: selectedAreaId || undefined,
          classification: filterClassification || undefined,
          recognition: filterRecognition || undefined,
          occupancyStatus: filterOccupancy || undefined,
          signal: controller.signal,
        };
        const res = useOverview
          ? await listBuildingsOverview(workspaceId, commonOpts)
          : await listBuildingsViewport(workspaceId, targetBbox, commonOpts);
        setBuildings(res.items);
        if (res.truncated && !truncatedNotifiedRef.current) {
          truncatedNotifiedRef.current = true;
          const activeEn =
            typeof document !== 'undefined' ? document.documentElement.lang === 'en' : isEn;
          toast.warning(
            activeEn
              ? 'Showing the first 500 buildings. Zoom in to see all.'
              : 'Menampilkan 500 bangunan pertama. Perbesar peta untuk melihat seluruhnya.',
          );
        } else if (!res.truncated) {
          truncatedNotifiedRef.current = false;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        const activeEn =
          typeof document !== 'undefined' ? document.documentElement.lang === 'en' : isEn;
        toast.error(
          err instanceof ApiClientError
            ? err.message
            : activeEn
              ? 'Failed to load buildings.'
              : 'Gagal memuat bangunan.',
        );
      }
    },
    [
      filterClassification,
      filterOccupancy,
      filterRecognition,
      isEn,
      isZoomedOut,
      router,
      selectedAreaId,
      toast,
      workspaceId,
    ],
  );

  useEffect(() => {
    // Wait for MapLibre's first real bounds when in map view so we don't fire a wasted DEFAULT_BBOX fetch.
    if (viewMode === 'map' && !webGlMissing && !viewportReady) return;
    void fetchViewport(bbox, isZoomedOut);
    return () => {
      abortRef.current?.abort();
    };
  }, [bbox, fetchViewport, isZoomedOut, viewMode, viewportReady, webGlMissing]);

  async function handleFitAllMarkers(): Promise<void> {
    setIsZoomedOut(true);
    await fetchViewport(bbox, true);
    setFitAllRequestId((prev) => prev + 1);
  }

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
    try {
      const res = await searchWorkspace(workspaceId, trimmed, selectedAreaId || undefined);
      setSearchResults(res.items);
      if (res.items.length === 0)
        toast.info(
          isEn ? `No results for "${trimmed}".` : `Tidak ada hasil untuk "${trimmed}".`,
        );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to search data.'
            : 'Gagal mencari data.',
      );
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
          toast.success(
            isEn
              ? `Scan complete (${current.provider}): ${current.processedCount} candidates processed.`
              : `Pemindaian selesai (${current.provider}): ${current.processedCount} kandidat diproses.`,
          );
        } else if (current?.status === 'FAILED') {
          toast.error(
            isEn
              ? `Scan failed (${current.errorCode ?? 'UNKNOWN'}). Please retry.`
              : `Pemindaian gagal (${current.errorCode ?? 'UNKNOWN'}). Coba ulangi.`,
          );
        }
        return;
      }
    }
    toast.warning(
      isEn
        ? 'Scan is still running in the background. Pan the map to refresh.'
        : 'Pemindaian masih berjalan di latar belakang. Geser peta untuk menyegarkan.',
    );
  }

  async function handleStartDiscovery(): Promise<void> {
    if (!selectedAreaId) return;
    setDiscovering(true);
    try {
      const job = await startDiscoveryJob(workspaceId, selectedAreaId);
      setJobs((prev) => [job, ...prev.filter((j) => j.jobId !== job.jobId)]);
      toast.info(
        isEn
          ? `Scanning job (${job.provider}) in progress...`
          : `Job pemindaian (${job.provider}) sedang diproses...`,
      );
      if (job.status === 'PENDING' || job.status === 'RUNNING') {
        await pollDiscoveryJob(job.jobId);
      } else {
        setJobs(await listDiscoveryJobs(workspaceId));
        await fetchViewport(bbox);
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to start building scan.'
            : 'Gagal memulai pemindaian bangunan.',
      );
    } finally {
      setDiscovering(false);
    }
  }

  async function handleRetryJob(jobId: string): Promise<void> {
    setDiscovering(true);
    try {
      const job = await retryDiscoveryJob(workspaceId, jobId);
      toast.info(
        isEn
          ? `Retrying scan (${job.provider})...`
          : `Mengulang pemindaian (${job.provider})...`,
      );
      await pollDiscoveryJob(jobId);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to retry scanning job.'
            : 'Gagal mengulang job pemindaian.',
      );
    } finally {
      setDiscovering(false);
    }
  }

  async function handleGeometryCreated(
    geometry: BuildingGeometry,
    method: 'MANUAL_POLYGON' | 'MANUAL_MARKER',
  ): Promise<void> {
    try {
      if (upgradingBuilding && method === 'MANUAL_POLYGON') {
        const updated = await updateBuildingGeometry(
          workspaceId,
          upgradingBuilding.id,
          upgradingBuilding.version,
          { mappingMethod: 'MANUAL_POLYGON', geometry },
        );
        setUpgradingBuilding(null);
        setDrawMode('select');
        setSelectedBuildingId(updated.id);
        setSelectedDetail(updated);
        toast.success(
          isEn
            ? 'Marker upgraded to polygon (same ID preserved).'
            : 'Penanda berhasil diubah ke poligon (ID & data tetap tersimpan).',
        );
        await Promise.all([fetchViewport(bbox), loadInsights()]);
        return;
      }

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
      toast.success(isEn ? 'Building saved.' : 'Bangunan berhasil disimpan.');
      await Promise.all([fetchViewport(bbox), loadInsights()]);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save building.'
            : 'Gagal menyimpan bangunan.',
      );
    }
  }

  async function handleIncidentGeometryCreated(geometry: IncidentGeometry): Promise<void> {
    const title =
      newIncidentTitle.trim() ||
      formatIncidentCategory(newIncidentCategory, locale);
    const depth =
      newIncidentCategory === 'FLOOD' && newIncidentDepthCm.trim() !== ''
        ? Number(newIncidentDepthCm.trim())
        : null;
    try {
      const created = await createIncident(workspaceId, {
        areaId: selectedAreaId || null,
        category: newIncidentCategory,
        severity: newIncidentSeverity,
        title,
        waterDepthCm: depth && Number.isFinite(depth) ? Math.round(depth) : null,
        geometry,
      });
      setNewIncidentTitle('');
      setNewIncidentDepthCm('');
      setDrawMode('select');
      setIncidentScope('active');
      setSelectedIncidentId(created.id);
      setIncidentShareOpen(false);
      toast.success(
        created.status === 'VERIFIED'
          ? isEn
            ? 'Incident reported and verified.'
            : 'Laporan kejadian dibuat dan terverifikasi.'
          : isEn
            ? 'Incident submitted for admin verification.'
            : 'Laporan kejadian dikirim, menunggu verifikasi pengurus.',
      );
      await fetchIncidents();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save incident report.'
            : 'Gagal menyimpan laporan kejadian.',
      );
    }
  }

  async function handleManualMarkerSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const lon = Number(manualLon);
    const lat = Number(manualLat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      toast.warning(
        isEn ? 'Coordinates must be valid numbers.' : 'Koordinat harus berupa angka valid.',
      );
      return;
    }
    if (layerMode === 'incidents') {
      await handleIncidentGeometryCreated({ type: 'Point', coordinates: [lon, lat] });
      return;
    }
    await handleGeometryCreated({ type: 'Point', coordinates: [lon, lat] }, 'MANUAL_MARKER');
  }

  return (
    <>
      {/* Compact Header — wraps cleanly on 320-360px so title never collapses, single row on >=640px */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 sm:flex-nowrap sm:px-4 sm:py-2.5">
        <div className="min-w-[140px] flex-1">
          <h1 className="truncate text-[17px] leading-[22px] font-semibold tracking-[-0.02em] text-foreground min-[791px]:text-[21px] min-[791px]:leading-[26px]">
            {t('mapTitle')}
          </h1>
          {insights && (
            <p className="truncate text-[12px] text-muted-foreground tabular-nums">
              {isEn
                ? `${insights.totalHouses} houses · ${insights.knownCount} known (${insights.knownPercent}%)`
                : `${insights.totalHouses} rumah · ${insights.knownCount} dikenal (${insights.knownPercent}%)`}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Layer switch: Private Buildings vs Public Incidents (D36) */}
          <div
            className="inline-flex rounded-[8px] border border-border bg-surface-muted p-0.5"
            role="group"
            aria-label={isEn ? 'Map layer mode' : 'Mode layer peta'}
          >
            <button
              type="button"
              aria-pressed={layerMode === 'buildings'}
              onClick={() => {
                setLayerMode('buildings');
                setDrawMode('select');
                setIncidentShareOpen(false);
              }}
              className={`pw-pressable inline-flex min-h-[38px] items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium min-[791px]:min-h-[32px] ${
                layerMode === 'buildings'
                  ? 'bg-surface font-semibold text-foreground shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">
                {isEn ? 'Buildings' : 'Bangunan'}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={layerMode === 'incidents'}
              onClick={() => {
                setLayerMode('incidents');
                setDrawMode('select');
                setSelectedBuildingId(null);
                setUpgradingBuilding(null);
              }}
              className={`pw-pressable inline-flex min-h-[38px] items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium min-[791px]:min-h-[32px] ${
                layerMode === 'incidents'
                  ? 'bg-destructive-surface font-semibold text-destructive shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isEn ? 'Incidents' : 'Kejadian'}</span>
            </button>
          </div>

          <div
            className="inline-flex rounded-[8px] border border-border bg-surface-muted p-0.5"
            role="tablist"
            aria-label="Tampilan peta atau daftar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'map' && !webGlMissing}
              aria-label={t('viewMap')}
              disabled={webGlMissing}
              onClick={() => setViewMode('map')}
              className={`pw-pressable inline-flex min-h-[38px] items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium min-[791px]:min-h-[32px] min-[791px]:px-3 min-[791px]:text-[13px] ${
                viewMode === 'map' && !webGlMissing
                  ? 'bg-surface font-semibold text-foreground shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('viewMap')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list' || webGlMissing}
              aria-label={t('viewList')}
              onClick={() => {
                setIsFullscreen(false);
                setViewMode('list');
              }}
              className={`pw-pressable inline-flex min-h-[38px] items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium min-[791px]:min-h-[32px] min-[791px]:px-3 min-[791px]:text-[13px] ${
                viewMode === 'list' || webGlMissing
                  ? 'bg-surface font-semibold text-foreground shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('viewList')}</span>
            </button>
          </div>

          <Link
            href={`/workspaces/${workspaceId}/settings#marker-transfer`}
            title={isEn ? 'Export or import markers' : 'Ekspor atau impor marker'}
            className="pw-pressable hidden min-h-[36px] items-center gap-1.5 rounded-[8px] border border-border bg-background px-3 text-[13px] font-medium text-foreground hover:bg-accent-surface min-[791px]:inline-flex"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>{isEn ? 'Export / Import' : 'Ekspor / Impor'}</span>
          </Link>

          {viewMode === 'map' && !webGlMissing && (
            <button
              type="button"
              aria-label={isEn ? 'Fullscreen map' : 'Layar penuh peta'}
              title={isEn ? 'Fullscreen map' : 'Layar penuh peta'}
              onClick={() => setIsFullscreen(true)}
              className="pw-pressable hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-[8px] border border-border bg-background text-foreground hover:bg-accent-surface min-[621px]:inline-flex min-[791px]:min-h-[36px] min-[791px]:min-w-[36px]"
            >
              <Maximize2 className="h-4 w-4 text-accent" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setViewMode('map');
              setDrawMode('point');
              setMobileToolsOpen(true);
            }}
            className={`pw-pressable min-h-[38px] items-center gap-1 rounded-[8px] bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:px-3.5 sm:text-[13px] min-[791px]:min-h-[36px] ${
              viewMode === 'map' && !webGlMissing ? 'hidden min-[621px]:inline-flex' : 'inline-flex'
            }`}
          >
            {layerMode === 'incidents' ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {isEn ? 'Report incident' : 'Lapor kejadian'}
                </span>
                <span className="sm:hidden">{isEn ? 'Report' : 'Lapor'}</span>
              </>
            ) : (
              <>
                <MapPin className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('addHouseBtn')}</span>
                <span className="sm:hidden">{isEn ? 'Add' : 'Tambah'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live in-app moderation alert banner for Owners & Admins when pending citizen/member reports exist (D40) */}
      {isModerator && pendingReportsCount > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning-surface px-3 py-2 text-[12.5px] text-warning-text sm:px-4"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {isEn
                ? `${pendingReportsCount} new incident report(s) waiting for admin verification.`
                : `${pendingReportsCount} laporan kejadian baru menunggu verifikasi pengurus.`}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLayerMode('incidents');
                setIncidentScope('active');
                setDrawMode('select');
                const firstPending = incidents.find((i) => i.status === 'REPORTED');
                if (firstPending) {
                  setSelectedIncidentId(firstPending.id);
                }
              }}
              className="inline-flex min-h-[30px] items-center rounded-[6px] bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground hover:opacity-90"
            >
              {isEn ? 'Review queue' : 'Tinjau antrean'}
            </button>
            <Link
              href={`/workspaces/${workspaceId}/settings#incident-notifications`}
              className="text-[12px] font-semibold underline hover:opacity-80"
            >
              {isEn ? 'Alert settings' : 'Atur notifikasi'}
            </Link>
          </div>
        </div>
      )}

      {/* Slim Search Row + Collapsible Mobile Filter/Tools Panel */}
      <div className="space-y-2 border-b border-border bg-surface px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <form
            onSubmit={(e) => {
              void handleSearchSubmit(e);
            }}
            className="relative flex min-w-0 flex-1 gap-1.5"
            role="search"
            aria-label={
              isEn
                ? 'Search houses, families, or private notes'
                : 'Cari rumah, keluarga, atau catatan pribadi'
            }
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={
                  isEn
                    ? 'Search houses, members, or private notes'
                    : 'Cari rumah, anggota, atau catatan pribadi'
                }
                placeholder={t('searchPlaceholder')}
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
              className="pw-pressable min-h-[44px] shrink-0 rounded-[8px] border border-border bg-background px-3 text-[12px] font-medium text-foreground hover:bg-accent-surface sm:text-[13px] min-[791px]:min-h-[36px]"
            >
              {searching ? '...' : t('searchBtn')}
            </button>
          </form>

          {/* Mobile Tools / Filter Drawer Toggle */}
          <button
            type="button"
            aria-expanded={mobileToolsOpen}
            aria-label={isEn ? 'Filters and map tools' : 'Filter dan alat peta'}
            onClick={() => setMobileToolsOpen((prev) => !prev)}
            className={`pw-pressable relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-medium min-[791px]:hidden ${
              mobileToolsOpen || hasActiveFilterOrTool
                ? 'border-accent bg-accent-surface text-accent'
                : 'border-border bg-background text-foreground'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Tools' : 'Alat'}</span>
            {hasActiveFilterOrTool && (
              <span
                className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-surface"
                aria-hidden="true"
              />
            )}
          </button>

          {/* Desktop inline area + basemap controls */}
          <div className="hidden items-center gap-2 min-[791px]:flex">
            <select
              aria-label={isEn ? 'Area filter' : 'Filter area'}
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
              className="min-h-[36px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
            >
              <option value="">{t('allAreas')}</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name} ({formatAreaKind(area.kind, locale)})
                </option>
              ))}
            </select>

            <div className="flex gap-1.5" aria-label={isEn ? 'Map layers' : 'Lapisan peta'}>
              {providers.map((p) => (
                <button
                  key={p.kind}
                  type="button"
                  disabled={!p.enabled}
                  onClick={() => setBasemapKind(p.kind)}
                  title={
                    !p.enabled
                      ? isEn
                        ? 'Satellite API key is not configured'
                        : 'API key satelit belum dikonfigurasi'
                      : undefined
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border px-2.5 text-[13px] font-medium ${
                    activeBasemap.kind === p.kind
                      ? 'border-accent bg-accent-surface text-accent'
                      : 'border-border bg-background text-muted-foreground disabled:opacity-50'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  {p.kind === 'satellite'
                    ? isEn
                      ? 'Satellite'
                      : 'Satelit'
                    : isEn
                      ? 'Street Map'
                      : 'Peta Jalan'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible secondary tools (collapsed on mobile by default; always visible on desktop) */}
        <div
          className={`${mobileToolsOpen ? 'flex' : 'hidden'} flex-wrap items-center gap-1.5 border-t border-border pt-2 min-[791px]:flex min-[791px]:border-t-0 min-[791px]:pt-0`}
        >
          {/* Mobile-only Area & Basemap inside drawer */}
          <div className="flex w-full flex-wrap items-center gap-1.5 min-[791px]:hidden">
            <select
              aria-label={isEn ? 'Area filter (mobile)' : 'Filter area (mobile)'}
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
              className="min-h-[40px] min-w-[140px] flex-1 rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground"
            >
              <option value="">{t('allAreas')}</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name} ({formatAreaKind(area.kind, locale)})
                </option>
              ))}
            </select>
            {providers.map((p) => (
              <button
                key={p.kind}
                type="button"
                disabled={!p.enabled}
                onClick={() => setBasemapKind(p.kind)}
                className={`inline-flex min-h-[40px] items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-medium ${
                  activeBasemap.kind === p.kind
                    ? 'border-accent bg-accent-surface text-accent'
                    : 'border-border bg-background text-muted-foreground disabled:opacity-50'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {p.kind === 'satellite'
                  ? isEn
                    ? 'Satellite'
                    : 'Satelit'
                  : isEn
                    ? 'Street'
                    : 'Jalan'}
              </button>
            ))}
          </div>

          {viewMode === 'map' && !webGlMissing && layerMode === 'incidents' && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              aria-label={isEn ? 'Incident map tools' : 'Alat peta kejadian'}
            >
              <div className="inline-flex rounded-[8px] border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setIncidentScope('active')}
                  className={`min-h-[34px] rounded-[6px] px-2.5 text-[12px] font-medium ${
                    incidentScope === 'active'
                      ? 'bg-surface text-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground'
                  }`}
                >
                  {isEn ? 'Active' : 'Aktif'}
                </button>
                <button
                  type="button"
                  onClick={() => setIncidentScope('history')}
                  className={`min-h-[34px] rounded-[6px] px-2.5 text-[12px] font-medium ${
                    incidentScope === 'history'
                      ? 'bg-surface text-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground'
                  }`}
                >
                  {isEn ? 'History' : 'Riwayat'}
                </button>
              </div>

              {(
                [
                  { id: 'select', label: isEn ? 'Select' : 'Pilih', icon: MousePointer2 },
                  { id: 'point', label: isEn ? 'Point' : 'Titik', icon: MapPin },
                  { id: 'linestring', label: isEn ? 'Road / Line' : 'Ruas Jalan', icon: Route },
                  { id: 'polygon', label: isEn ? 'Affected Area' : 'Area Genangan', icon: Pentagon },
                ] as Array<{ id: DrawToolMode; label: string; icon: typeof MousePointer2 }>
              ).map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setDrawMode(tool.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-medium min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px] ${
                      drawMode === tool.id
                        ? 'border-destructive bg-destructive-surface text-destructive font-semibold'
                        : 'border-border bg-surface text-foreground hover:bg-background'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {tool.label}
                  </button>
                );
              })}

              <select
                aria-label={isEn ? 'Filter incident category' : 'Filter kategori kejadian'}
                value={incidentCategoryFilter}
                onChange={(e) =>
                  setIncidentCategoryFilter(e.target.value as IncidentCategory | '')
                }
                className="min-h-[40px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground min-[791px]:min-h-[36px] min-[791px]:text-[13px]"
              >
                <option value="">{isEn ? 'All categories' : 'Semua kategori'}</option>
                {INCIDENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatIncidentCategory(cat, locale)}
                  </option>
                ))}
              </select>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setIncidentShareOpen((prev) => !prev);
                    setSelectedIncidentId(null);
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px] ${
                    incidentShareOpen
                      ? 'border-accent bg-accent-surface text-accent'
                      : 'border-accent/40 bg-accent-surface/60 text-accent hover:bg-accent-surface'
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn ? 'Share Public Map' : 'Bagikan Peta Kejadian'}
                </button>
              )}
            </div>
          )}

          {viewMode === 'map' && !webGlMissing && layerMode === 'buildings' && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              aria-label={isEn ? 'Map drawing tools' : 'Alat gambar peta'}
            >
              {(
                [
                  { id: 'select', label: isEn ? 'Select' : 'Pilih', icon: MousePointer2 },
                  { id: 'polygon', label: isEn ? 'Polygon' : 'Poligon', icon: Pentagon },
                  { id: 'point', label: isEn ? 'Marker' : 'Penanda', icon: MapPin },
                ] as Array<{ id: DrawToolMode; label: string; icon: typeof MousePointer2 }>
              ).map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setDrawMode(tool.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-medium min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px] ${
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
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-background disabled:opacity-50 min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-info" aria-hidden="true" />
                {locating
                  ? isEn
                    ? 'Locating...'
                    : 'Mencari...'
                  : isEn
                    ? 'My location'
                    : 'Lokasi saya'}
              </button>

              <button
                type="button"
                disabled={!selectedArea?.boundary || discovering}
                onClick={() => {
                  void handleStartDiscovery();
                }}
                title={
                  !selectedArea?.boundary
                    ? isEn
                      ? 'Select an area with a polygon boundary first'
                      : 'Pilih area yang memiliki batas poligon terlebih dahulu'
                    : undefined
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface disabled:opacity-50 min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px]"
              >
                <Scan className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {discovering
                  ? isEn
                    ? 'Scanning...'
                    : 'Memindai...'
                  : isEn
                    ? 'Discover buildings'
                    : 'Temukan bangunan'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleFitAllMarkers();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface min-[791px]:min-h-[36px] min-[791px]:px-3 min-[791px]:text-[13px]"
              >
                <Maximize2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {isEn ? 'Show all markers' : 'Lihat semua marker'}
              </button>

              <Link
                href={`/workspaces/${workspaceId}/settings#marker-transfer`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground hover:bg-accent-surface min-[791px]:hidden"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {isEn ? 'Export / Import' : 'Ekspor / Impor'}
              </Link>

              <select
                aria-label={isEn ? 'Filter by classification' : 'Filter klasifikasi bangunan'}
                value={filterClassification}
                onChange={(e) =>
                  setFilterClassification(e.target.value as BuildingClassification | '')
                }
                className="min-h-[40px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground min-[791px]:min-h-[36px] min-[791px]:text-[13px]"
              >
                <option value="">{isEn ? 'All types' : 'Semua jenis'}</option>
                {localizedClassifications.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                aria-label={isEn ? 'Filter by recognition' : 'Filter status perkenalan'}
                value={filterRecognition}
                onChange={(e) => setFilterRecognition(e.target.value as RecognitionStatus | '')}
                className="min-h-[40px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground min-[791px]:min-h-[36px] min-[791px]:text-[13px]"
              >
                <option value="">{isEn ? 'All recognition' : 'Semua status kenal'}</option>
                <option value="KNOWN">{isEn ? 'Known' : 'Sudah dikenal'}</option>
                <option value="PARTIAL">{isEn ? 'Partial' : 'Sebagian'}</option>
                <option value="UNKNOWN">{isEn ? 'Unknown' : 'Belum dikenal'}</option>
              </select>

              <select
                aria-label={isEn ? 'Filter by occupancy' : 'Filter status hunian'}
                value={filterOccupancy}
                onChange={(e) => setFilterOccupancy(e.target.value as OccupancyStatus | '')}
                className="min-h-[40px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground min-[791px]:min-h-[36px] min-[791px]:text-[13px]"
              >
                <option value="">{isEn ? 'All occupancy' : 'Semua hunian'}</option>
                <option value="OCCUPIED">{isEn ? 'Occupied' : 'Dihuni'}</option>
                <option value="VACANT">{isEn ? 'Vacant' : 'Kosong'}</option>
                <option value="UNKNOWN">{isEn ? 'Occupancy unknown' : 'Hunian belum tahu'}</option>
              </select>

              {drawMode !== 'select' && !upgradingBuilding && (
                <select
                  aria-label={isEn ? 'New building classification' : 'Klasifikasi bangunan baru'}
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as BuildingClassification)}
                  className="min-h-[40px] rounded-[8px] border border-border bg-background px-2.5 text-[12px] text-foreground min-[791px]:min-h-[36px] min-[791px]:text-[13px]"
                >
                  {localizedClassifications.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {searchResults.length > 0 && (
          <ul
            aria-label={isEn ? 'Search results' : 'Hasil pencarian'}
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
                  <StatusBadge tone="unknown">{formatSearchKind(item.kind, locale)}</StatusBadge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Inline status banners */}
      <div className="space-y-2 px-4 pt-2 empty:hidden">
        {layerMode === 'incidents' && (drawMode !== 'select' || viewMode === 'list') && (
          <div
            role="region"
            aria-label={isEn ? 'New incident details' : 'Detail kejadian baru'}
            className="grid gap-2 rounded-[10px] border border-destructive/30 bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <input
              type="text"
              maxLength={120}
              aria-label={isEn ? 'Incident title' : 'Judul kejadian'}
              placeholder={
                isEn
                  ? 'Title (e.g. Main alley flooded 50cm)'
                  : 'Judul (mis. Banjir gang utama 50cm)'
              }
              value={newIncidentTitle}
              onChange={(e) => setNewIncidentTitle(e.target.value)}
              className="min-h-[38px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
            />
            <select
              aria-label={isEn ? 'Incident category' : 'Kategori kejadian'}
              value={newIncidentCategory}
              onChange={(e) => setNewIncidentCategory(e.target.value as IncidentCategory)}
              className="min-h-[38px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
            >
              {INCIDENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatIncidentCategory(cat, locale)}
                </option>
              ))}
            </select>
            <select
              aria-label={isEn ? 'Incident severity' : 'Tingkat keparahan'}
              value={newIncidentSeverity}
              onChange={(e) => setNewIncidentSeverity(e.target.value as IncidentSeverity)}
              className="min-h-[38px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
            >
              {INCIDENT_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {formatIncidentSeverity(sev, locale)}
                </option>
              ))}
            </select>
            {newIncidentCategory === 'FLOOD' && (
              <input
                type="number"
                min={1}
                max={1000}
                aria-label={isEn ? 'Water depth (cm)' : 'Tinggi air (cm)'}
                placeholder={isEn ? 'Water depth cm (opt.)' : 'Tinggi air cm (opsional)'}
                value={newIncidentDepthCm}
                onChange={(e) => setNewIncidentDepthCm(e.target.value)}
                className="min-h-[38px] rounded-[8px] border border-border bg-background px-2.5 text-[13px] text-foreground"
              />
            )}
          </div>
        )}
        {viewMode === 'map' && !webGlMissing && drawMode !== 'select' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-accent/25 bg-accent-surface px-3 py-2 text-[12px] text-accent"
          >
            <span>
              {layerMode === 'incidents'
                ? drawMode === 'linestring'
                  ? isEn
                    ? 'Road/Line Mode: click points along the blocked road or bridge, then double-click to save.'
                    : 'Mode Ruas Jalan: ketuk titik sepanjang jalan/jembatan terputus, lalu klik ganda untuk menyimpan.'
                  : drawMode === 'polygon'
                    ? isEn
                      ? 'Affected Area Mode: draw the flooded/affected polygon corners, then close to save.'
                      : 'Mode Area Genangan: gambar sudut area terdampak pada peta, lalu tutup poligon untuk menyimpan.'
                    : isEn
                      ? 'Incident Point Mode: click once at the incident location on the map.'
                      : 'Mode Titik Kejadian: ketuk satu titik di lokasi kejadian pada peta.'
                : upgradingBuilding
                  ? isEn
                    ? `Upgrade mode: draw a polygon to replace "${upgradingBuilding.label ?? 'marker'}" (same ID & data kept).`
                    : `Mode upgrade poligon: gambar poligon untuk mengganti "${upgradingBuilding.label ?? 'penanda'}" (ID & data tetap tersimpan).`
                  : drawMode === 'polygon'
                    ? isEn
                      ? 'Polygon Mode: click building corners on the map, then click the first point or double-click to save.'
                      : 'Mode Poligon: ketuk titik sudut bangunan di peta, lalu ketuk titik pertama atau klik ganda untuk menyimpan.'
                    : isEn
                      ? 'Marker Mode: click once at the house location on the map.'
                      : 'Mode Penanda: ketuk satu titik di posisi rumah pada peta.'}
            </span>
            {upgradingBuilding && (
              <button
                type="button"
                onClick={() => {
                  setUpgradingBuilding(null);
                  setDrawMode('select');
                }}
                className="rounded-[6px] border border-accent/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
            )}
          </div>
        )}
        {!satelliteEnabled && (
          <p className="text-[12px] text-muted-foreground">
            {isEn ? (
              <>
                Satellite disabled (set <code>NEXT_PUBLIC_ESRI_API_KEY</code> in <code>.env</code>
                ). Check imagery date on{' '}
              </>
            ) : (
              <>
                Satelit nonaktif (isi <code>NEXT_PUBLIC_ESRI_API_KEY</code> di <code>.env</code>).
                Cek umur citra di{' '}
              </>
            )}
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
              {isEn ? 'Last scan' : 'Pemindaian terakhir'}:{' '}
              <strong className="text-foreground">{latestJob.status}</strong> ·{' '}
              {latestJob.processedCount} {isEn ? 'candidates' : 'kandidat'} (
              {latestJob.pagesProcessed} {isEn ? 'p.' : 'hal.'})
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
                {isEn ? 'Retry' : 'Ulangi'}
              </button>
            )}
          </div>
        )}
        {webGlMissing && (
          <p
            role="status"
            className="rounded-[8px] border border-warning/30 bg-warning-surface px-3 py-2 text-[13px] text-foreground"
          >
            {isEn
              ? 'WebGL is unavailable. Using list view instead.'
              : 'WebGL tidak tersedia. Menggunakan tampilan daftar.'}
          </p>
        )}
      </div>

      {/* Main dominant map + contextual detail panel */}
      <div className="grid flex-1 gap-3 p-4 min-[791px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {viewMode === 'map' && !webGlMissing ? (
            <>
              <div
                className={
                  isFullscreen
                    ? 'fixed inset-0 z-50 h-dvh w-screen bg-background'
                    : 'relative'
                }
              >
                <NeighborhoodMap
                  basemap={activeBasemap}
                  buildings={buildings}
                  incidents={incidents}
                  layerMode={layerMode}
                  drawMode={drawMode}
                  selectedBuildingId={selectedBuildingId}
                  selectedIncidentId={selectedIncidentId}
                  centerTarget={centerTarget}
                  userLocation={userLocation}
                  fullscreen={isFullscreen}
                  fitAllRequestId={fitAllRequestId}
                  onViewportChange={(nextBbox, zoomedOut) => {
                    setViewportReady(true);
                    setBbox(nextBbox);
                    setIsZoomedOut(Boolean(zoomedOut));
                  }}
                  onSelectBuilding={setSelectedBuildingId}
                  onSelectIncident={(id) => {
                    setSelectedIncidentId(id);
                    setIncidentShareOpen(false);
                  }}
                  onGeometryCreated={(geom, method) => {
                    void handleGeometryCreated(geom, method);
                  }}
                  onIncidentGeometryCreated={(geom) => {
                    void handleIncidentGeometryCreated(geom);
                  }}
                  onWebGlUnavailable={() => {
                    setWebGlMissing(true);
                    setIsFullscreen(false);
                    setViewMode('list');
                  }}
                />

                {/* Floating thumb-zone quick controls over the map (44x44 touch targets + mobile primary FAB, clear of wrapped attribution) */}
                {!isFullscreen ? (
                  <div className="pointer-events-auto absolute right-2.5 bottom-14 z-10 flex flex-col items-end gap-2 min-[621px]:bottom-9">
                    <button
                      type="button"
                      disabled={locating}
                      aria-label={isEn ? 'My location' : 'Lokasi saya'}
                      title={isEn ? 'My location' : 'Lokasi saya'}
                      onClick={() => {
                        void locateDevice({ animate: true, fillManualInputs: false });
                      }}
                      className="pw-pressable inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-border bg-surface/95 text-info shadow-[var(--pw-shadow-floating)] backdrop-blur-sm hover:bg-surface disabled:opacity-50"
                    >
                      <LocateFixed className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={isEn ? 'Expand fullscreen map' : 'Perbesar peta layar penuh'}
                      title={isEn ? 'Expand fullscreen map' : 'Perbesar peta layar penuh'}
                      onClick={() => setIsFullscreen(true)}
                      className="pw-pressable inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-border bg-surface/95 text-foreground shadow-[var(--pw-shadow-floating)] backdrop-blur-sm hover:bg-surface"
                    >
                      <Maximize2 className="h-[18px] w-[18px] text-accent" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('map');
                        setDrawMode('point');
                        setMobileToolsOpen(true);
                      }}
                      className="pw-pressable inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-floating)] hover:opacity-92 min-[621px]:hidden"
                    >
                      {layerMode === 'incidents' ? (
                        <>
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          <span>{isEn ? 'Report' : 'Lapor'}</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                          <span>{isEn ? 'Add' : 'Tambah'}</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Sleek floating controls inside fullscreen mode — thumb-zone bottom dock on mobile, top bar on desktop */}
                    <div
                      className={`pointer-events-auto absolute inset-x-0 z-20 flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3 ${
                        (layerMode === 'incidents' && selectedIncident) ||
                        (layerMode === 'buildings' && selectedDetail)
                          ? 'top-0'
                          : 'bottom-[env(safe-area-inset-bottom)] min-[791px]:top-0 min-[791px]:bottom-auto'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setIsFullscreen(false)}
                        className="pw-pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-surface/95 px-3.5 text-[13px] font-semibold text-foreground shadow-[var(--pw-shadow-floating)] backdrop-blur-sm hover:bg-surface min-[791px]:min-h-[40px]"
                      >
                        <Minimize2 className="h-4 w-4 text-accent" aria-hidden="true" />
                        <span>{isEn ? 'Exit' : 'Keluar'}</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1 rounded-[12px] border border-border bg-surface/95 p-1 shadow-[var(--pw-shadow-floating)] backdrop-blur-sm">
                        {(
                          [
                            { id: 'select', label: isEn ? 'Select' : 'Pilih', icon: MousePointer2 },
                            { id: 'polygon', label: isEn ? 'Polygon' : 'Poligon', icon: Pentagon },
                            { id: 'point', label: isEn ? 'Marker' : 'Penanda', icon: MapPin },
                          ] as Array<{ id: DrawToolMode; label: string; icon: typeof MousePointer2 }>
                        ).map((tool) => {
                          const Icon = tool.icon;
                          return (
                            <button
                              key={tool.id}
                              type="button"
                              aria-label={tool.label}
                              title={tool.label}
                              onClick={() => setDrawMode(tool.id)}
                              className={`pw-pressable inline-flex min-h-[40px] items-center gap-1 rounded-[8px] px-2.5 text-[12px] font-medium min-[791px]:min-h-[34px] ${
                                drawMode === tool.id
                                  ? 'bg-accent-surface font-semibold text-accent'
                                  : 'text-foreground hover:bg-surface-muted'
                              }`}
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                              <span className="hidden sm:inline">{tool.label}</span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          disabled={locating}
                          aria-label={isEn ? 'My location' : 'Lokasi saya'}
                          title={isEn ? 'My location' : 'Lokasi saya'}
                          onClick={() => {
                            void locateDevice({ animate: true, fillManualInputs: false });
                          }}
                          className="pw-pressable inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[8px] text-info hover:bg-surface-muted disabled:opacity-50 min-[791px]:min-h-[34px] min-[791px]:min-w-[34px]"
                        >
                          <LocateFixed className="h-4 w-4" aria-hidden="true" />
                        </button>

                        {satelliteEnabled && (
                          <button
                            type="button"
                            aria-label={
                              basemapKind === 'satellite'
                                ? isEn
                                  ? 'Switch to Street Map'
                                  : 'Pindah ke Peta Jalan'
                                : isEn
                                  ? 'Switch to Satellite'
                                  : 'Pindah ke Satelit'
                            }
                            title={
                              basemapKind === 'satellite'
                                ? isEn
                                  ? 'Street Map'
                                  : 'Peta Jalan'
                                : isEn
                                  ? 'Satellite'
                                  : 'Satelit'
                            }
                            onClick={() =>
                              setBasemapKind((prev) =>
                                prev === 'satellite' ? 'street' : 'satellite',
                              )
                            }
                            className={`pw-pressable inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[8px] hover:bg-surface-muted min-[791px]:min-h-[34px] min-[791px]:min-w-[34px] ${
                              basemapKind === 'satellite'
                                ? 'bg-accent-surface text-accent'
                                : 'text-foreground'
                            }`}
                          >
                            <Layers className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Floating building or incident detail sheet inside fullscreen */}
                    {layerMode === 'incidents' && selectedIncident && (
                      <div className="pw-sheet-in pointer-events-auto absolute inset-x-0 bottom-0 z-20 max-h-[58dvh] overflow-y-auto rounded-t-[20px] border-t border-border bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--pw-shadow-floating)] min-[791px]:inset-x-auto min-[791px]:top-16 min-[791px]:right-3 min-[791px]:bottom-3 min-[791px]:max-h-none min-[791px]:w-[380px] min-[791px]:rounded-[14px] min-[791px]:border min-[791px]:pb-3">
                        <div className="mb-2 flex justify-center min-[791px]:hidden" aria-hidden="true">
                          <span className="h-1 w-10 rounded-full bg-border" />
                        </div>
                        <IncidentDetailSheet
                          key={`fs-inc-${selectedIncident.id}:${selectedIncident.version}`}
                          workspaceId={workspaceId}
                          incident={selectedIncident}
                          isModerator={isModerator}
                          canEditDetails={canDirectEdit}
                          canDeletePhoto={canDirectEdit}
                          onUpdated={(updated, message) => {
                            toast.success(message);
                            setIncidents((prev) =>
                              prev.map((item) => (item.id === updated.id ? updated : item)),
                            );
                            void fetchIncidents();
                          }}
                          onClose={() => setSelectedIncidentId(null)}
                        />
                      </div>
                    )}
                    {layerMode === 'buildings' && selectedDetail && (
                      <div className="pw-sheet-in pointer-events-auto absolute inset-x-0 bottom-0 z-20 max-h-[58dvh] overflow-y-auto rounded-t-[20px] border-t border-border bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--pw-shadow-floating)] min-[791px]:inset-x-auto min-[791px]:top-16 min-[791px]:right-3 min-[791px]:bottom-3 min-[791px]:max-h-none min-[791px]:w-[380px] min-[791px]:rounded-[14px] min-[791px]:border min-[791px]:pb-3">
                        <div className="mb-2 flex justify-center min-[791px]:hidden" aria-hidden="true">
                          <span className="h-1 w-10 rounded-full bg-border" />
                        </div>
                        <BuildingDetailSheet
                          key={`fs-${selectedDetail.id}:${selectedDetail.version}`}
                          workspaceId={workspaceId}
                          building={selectedDetail}
                          classifications={localizedClassifications}
                          canManageSharing={canManageSharing}
                          isOwner={isOwner}
                          canDirectEdit={canDirectEdit}
                          onStartUpgradeToPolygon={(b) => {
                            setUpgradingBuilding(b);
                            setViewMode('map');
                            setDrawMode('polygon');
                            setSelectedBuildingId(null);
                            toast.info(
                              isEn
                                ? 'Draw the building polygon on the map to replace this marker.'
                                : 'Gambar poligon bangunan pada peta untuk mengganti titik ini.',
                            );
                          }}
                          onUpdated={(updated, message) => {
                            toast.success(message);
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
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="mt-2 space-y-2 rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-muted-foreground">
                <ul
                  aria-label={isEn ? 'Map color legend' : 'Keterangan warna peta'}
                  className="flex flex-wrap gap-x-4 gap-y-1.5"
                >
                  {[
                    { color: MAP_STATUS_COLORS.known, label: isEn ? 'Known' : 'Sudah dikenal' },
                    {
                      color: MAP_STATUS_COLORS.partial,
                      label: isEn ? 'Partially known' : 'Dikenal sebagian',
                    },
                    {
                      color: MAP_STATUS_COLORS.unknown,
                      label: isEn ? 'Unknown' : 'Belum dikenal',
                    },
                    {
                      color: MAP_STATUS_COLORS.candidate,
                      label: isEn ? 'Candidate' : 'Kandidat',
                      dashed: true,
                    },
                    {
                      color: MAP_STATUS_COLORS.ownHomeOverlay,
                      label: isEn ? 'My home' : 'Rumah saya',
                    },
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
                  aria-label={isEn ? 'Building type icon legend' : 'Keterangan ikon jenis bangunan'}
                  className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-border pt-2"
                >
                  {[
                    { Icon: Home, color: MAP_STATUS_COLORS.known, label: isEn ? 'House' : 'Rumah' },
                    {
                      Icon: Store,
                      color: BUILDING_TYPE_COLORS.COMMERCIAL,
                      label: isEn ? 'Shop / Business' : 'Toko / Usaha',
                    },
                    {
                      Icon: Landmark,
                      color: BUILDING_TYPE_COLORS.RELIGIOUS,
                      label: isEn ? 'Place of Worship' : 'Tempat Ibadah',
                    },
                    {
                      Icon: Building2,
                      color: BUILDING_TYPE_COLORS.PUBLIC_FACILITY,
                      label: isEn ? 'Public Facility' : 'Fasilitas Umum',
                    },
                    {
                      Icon: GraduationCap,
                      color: BUILDING_TYPE_COLORS.EDUCATION,
                      label: isEn ? 'School' : 'Sekolah',
                    },
                    {
                      Icon: Warehouse,
                      color: BUILDING_TYPE_COLORS.STORAGE,
                      label: isEn ? 'Storage' : 'Gudang',
                    },
                    { Icon: Tag, color: BUILDING_TYPE_COLORS.OTHER, label: isEn ? 'Other' : 'Lainnya' },
                    {
                      Icon: HelpCircle,
                      color: BUILDING_TYPE_COLORS.UNKNOWN,
                      label: isEn ? 'Unknown' : 'Belum Diketahui',
                    },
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
            <section
              className="space-y-3"
              aria-label={isEn ? 'Building list alternative' : 'Alternatif daftar bangunan'}
            >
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
                    {isEn ? 'Locate' : 'Lokasi'}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                  >
                    {isEn ? 'Save' : 'Simpan'}
                  </button>
                </div>
              </form>

              {layerMode === 'incidents' ? (
                incidents.length === 0 ? (
                  <div className="rounded-[10px] border border-dashed border-border bg-surface p-6 text-center text-[13px] text-muted-foreground">
                    {incidentScope === 'active'
                      ? isEn
                        ? 'No active incidents reported in this workspace.'
                        : 'Belum ada laporan kejadian aktif di workspace ini.'
                      : isEn
                        ? 'No historical incidents yet.'
                        : 'Belum ada riwayat kejadian.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {incidents.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedIncidentId(item.id);
                          setIncidentShareOpen(false);
                          locationRequestIdRef.current += 1;
                          setCenterTarget({
                            lon: item.center[0],
                            lat: item.center[1],
                            zoom: 16.5,
                            requestId: locationRequestIdRef.current,
                            animate: true,
                          });
                        }}
                        className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-[10px] border p-3.5 text-left ${
                          selectedIncidentId === item.id
                            ? 'border-destructive bg-destructive-surface/40'
                            : 'border-border bg-surface hover:bg-background'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-foreground">
                            {item.title}
                          </p>
                          <p className="text-[12px] text-muted-foreground">
                            {formatIncidentCategory(item.category, locale)} ·{' '}
                            {formatIncidentGeometryKind(item.geometry.type, locale)} ·{' '}
                            {formatIncidentTtlRemaining(item.expiresAt, locale)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: INCIDENT_SEVERITY_COLORS[item.severity] }}
                          >
                            {formatIncidentSeverity(item.severity, locale)}
                          </span>
                          <StatusBadge
                            tone={item.status === 'VERIFIED' || item.status === 'IN_PROGRESS' ? 'known' : 'candidate'}
                          >
                            {formatIncidentStatus(item.status, locale)}
                          </StatusBadge>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : buildings.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border bg-surface p-6 text-center text-[13px] text-muted-foreground">
                  {isEn
                    ? 'No buildings in this viewport yet.'
                    : 'Belum ada bangunan di viewport ini.'}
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
                          {formatClassification(item.classification, locale)}
                          {item.isHome ? (isEn ? ' · My home' : ' · Rumah saya') : ''}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatMappingMethod(item.mappingMethod, locale)}
                          {item.recognition
                            ? ` · ${formatRecognition(item.recognition, locale)}`
                            : ''}
                        </p>
                      </div>
                      <StatusBadge tone={item.state === 'REGISTERED' ? 'known' : 'candidate'}>
                        {formatBuildingState(item.state, locale)}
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
          aria-label={
            layerMode === 'incidents'
              ? isEn
                ? 'Incident detail panel'
                : 'Panel detail kejadian'
              : isEn
                ? 'Building detail panel'
                : 'Panel detail bangunan'
          }
          className="min-w-0 min-[791px]:max-h-[calc(100vh-190px)] min-[791px]:overflow-y-auto"
        >
          {layerMode === 'incidents' ? (
            incidentShareOpen && isOwner ? (
              <IncidentSharePanel
                workspaceId={workspaceId}
                workspaceName={currentWorkspace?.name ?? 'PetaWarga'}
                areas={areas}
                primaryIncidentTitle={
                  incidents.find((i) => i.status === 'VERIFIED' || i.status === 'IN_PROGRESS')
                    ?.title ?? null
                }
                onClose={() => setIncidentShareOpen(false)}
              />
            ) : selectedIncident ? (
              <IncidentDetailSheet
                key={`${selectedIncident.id}:${selectedIncident.version}`}
                workspaceId={workspaceId}
                incident={selectedIncident}
                isModerator={isModerator}
                canEditDetails={canDirectEdit}
                canDeletePhoto={canDirectEdit}
                onUpdated={(updated, message) => {
                  toast.success(message);
                  setIncidents((prev) =>
                    prev.map((item) => (item.id === updated.id ? updated : item)),
                  );
                  void fetchIncidents();
                }}
                onClose={() => setSelectedIncidentId(null)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface px-4 py-8 text-center">
                <AlertTriangle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 text-[14px] font-semibold text-foreground">
                  {isEn ? 'Public Incident & Hazard Layer' : 'Layer Kejadian & Darurat'}
                </p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {isEn
                    ? 'Select an incident on the map or choose Point, Road/Line, or Affected Area to report a flood, landslide, or blocked road.'
                    : 'Ketuk kejadian pada peta atau pilih Titik, Ruas Jalan, atau Area Genangan untuk melaporkan banjir, longsor, atau jalan terputus.'}
                </p>
              </div>
            )
          ) : selectedDetail ? (
            <BuildingDetailSheet
              key={`${selectedDetail.id}:${selectedDetail.version}`}
              workspaceId={workspaceId}
              building={selectedDetail}
              classifications={localizedClassifications}
              canManageSharing={canManageSharing}
              isOwner={isOwner}
              canDirectEdit={canDirectEdit}
              onStartUpgradeToPolygon={(b) => {
                setUpgradingBuilding(b);
                setViewMode('map');
                setDrawMode('polygon');
                toast.info(
                  isEn
                    ? 'Draw the building polygon on the map to replace this marker.'
                    : 'Gambar poligon bangunan pada peta untuk mengganti titik ini.',
                );
              }}
              onUpdated={(updated, message) => {
                toast.success(message);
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
              <p className="mt-2 text-[14px] font-semibold text-foreground">
                {isEn ? 'Select a building' : 'Pilih bangunan'}
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {isEn
                  ? 'Tap a building on the map or list to view details, households, photos, and private notes.'
                  : 'Ketuk bangunan pada peta atau daftar untuk melihat detail, keluarga, foto, dan catatan pribadi.'}
              </p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
