'use client';

import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  type IncidentCategory,
  type IncidentSeverity,
  type PublicIncidentItemDto,
  type PublicIncidentMapDto,
} from '@petawarga/contracts';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Crosshair,
  Droplets,
  ExternalLink,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, getPublicIncidentMap, submitPublicIncident } from '@/lib/api-client';
import { requestDeviceLocation } from '@/lib/device-location';
import { useI18n } from '@/lib/i18n';
import {
  formatIncidentCategory,
  formatIncidentGeometryKind,
  formatIncidentSeverity,
  formatIncidentStatus,
  formatIncidentTtlRemaining,
  INCIDENT_SEVERITY_COLORS,
} from '@/lib/incident-labels';
import { buildGoogleMapsUrl } from '@/lib/public-share';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const SOURCE_ID = 'pw-public-incidents';
const DRAFT_PIN_SOURCE_ID = 'pw-public-draft-pin';

function toGeoJson(
  items: PublicIncidentItemDto[],
  selectedIndex: number | null,
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: items.map((item, idx) => ({
      type: 'Feature',
      id: idx,
      properties: {
        idx,
        severityColor: INCIDENT_SEVERITY_COLORS[item.severity],
        selected: idx === selectedIndex,
      },
      geometry: item.geometry as unknown as GeoJSON.Geometry,
    })),
  };
}

function toDraftPinGeoJson(pin: [number, number] | null): GeoJSON.FeatureCollection {
  if (!pin) {
    return { type: 'FeatureCollection', features: [] };
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: pin },
      },
    ],
  };
}

function PublicIncidentsMapCanvas({
  items,
  defaultCenter,
  selectedIndex,
  onSelectIndex,
  pickMode,
  draftPin,
  onPickLocation,
}: {
  items: PublicIncidentItemDto[];
  defaultCenter: [number, number] | null;
  selectedIndex: number | null;
  onSelectIndex: (index: number) => void;
  pickMode: boolean;
  draftPin: [number, number] | null;
  onPickLocation: (coords: [number, number]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const itemsRef = useRef(items);
  const defaultCenterRef = useRef(defaultCenter);
  const selectedRef = useRef(selectedIndex);
  const onSelectRef = useRef(onSelectIndex);
  const pickModeRef = useRef(pickMode);
  const draftPinRef = useRef(draftPin);
  const onPickRef = useRef(onPickLocation);
  itemsRef.current = items;
  defaultCenterRef.current = defaultCenter;
  selectedRef.current = selectedIndex;
  onSelectRef.current = onSelectIndex;
  pickModeRef.current = pickMode;
  draftPinRef.current = draftPin;
  onPickRef.current = onPickLocation;

  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;

    async function init(): Promise<void> {
      try {
        const canvas = document.createElement('canvas');
        if (!(canvas.getContext('webgl2') || canvas.getContext('webgl'))) {
          setFallback(true);
          return;
        }
        const maplibre = await import('maplibre-gl');
        if (cancelled || !containerRef.current) return;
        maplibreRef.current = maplibre;
        maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');

        const firstCenter: [number, number] =
          itemsRef.current[0]?.center ?? defaultCenterRef.current ?? [110.0, -7.0];
        const map = new maplibre.Map({
          container: containerRef.current,
          style: OPENFREEMAP_STYLE,
          center: firstCenter,
          zoom: 15,
          attributionControl: false,
        });
        mapRef.current = map;

        map.on('load', () => {
          if (cancelled) return;
          map.addSource(SOURCE_ID, {
            type: 'geojson',
            data: toGeoJson(itemsRef.current, selectedRef.current),
          });
          map.addLayer({
            id: 'pub-inc-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'fill-color': ['get', 'severityColor'],
              'fill-opacity': ['case', ['get', 'selected'], 0.55, 0.35],
            },
          });
          map.addLayer({
            id: 'pub-inc-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'line-color': ['get', 'severityColor'],
              'line-width': ['case', ['get', 'selected'], 4, 2.5],
            },
          });
          map.addLayer({
            id: 'pub-inc-line-casing',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['case', ['get', 'selected'], 10, 8],
            },
          });
          map.addLayer({
            id: 'pub-inc-line',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: {
              'line-color': ['get', 'severityColor'],
              'line-width': ['case', ['get', 'selected'], 6.5, 4.5],
              'line-dasharray': [2, 1.2],
            },
          });
          map.addLayer({
            id: 'pub-inc-point',
            type: 'circle',
            source: SOURCE_ID,
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-color': ['get', 'severityColor'],
              'circle-radius': ['case', ['get', 'selected'], 12, 9],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#FFFFFF',
            },
          });

          map.addSource(DRAFT_PIN_SOURCE_ID, {
            type: 'geojson',
            data: toDraftPinGeoJson(draftPinRef.current),
          });
          map.addLayer({
            id: 'pub-draft-pin-halo',
            type: 'circle',
            source: DRAFT_PIN_SOURCE_ID,
            paint: {
              'circle-color': '#176448',
              'circle-opacity': 0.25,
              'circle-radius': 18,
            },
          });
          map.addLayer({
            id: 'pub-draft-pin',
            type: 'circle',
            source: DRAFT_PIN_SOURCE_ID,
            paint: {
              'circle-color': '#176448',
              'circle-radius': 9,
              'circle-stroke-width': 3,
              'circle-stroke-color': '#FFFFFF',
            },
          });

          map.on('click', (e) => {
            if (!pickModeRef.current) return;
            onPickRef.current([
              Number(e.lngLat.lng.toFixed(6)),
              Number(e.lngLat.lat.toFixed(6)),
            ]);
          });

          for (const layerId of ['pub-inc-fill', 'pub-inc-line', 'pub-inc-point']) {
            map.on('click', layerId, (e) => {
              if (pickModeRef.current) return;
              const rawIdx = e.features?.[0]?.properties?.idx;
              if (typeof rawIdx === 'number') {
                onSelectRef.current(rawIdx);
              }
            });
            map.on('mouseenter', layerId, () => {
              if (!pickModeRef.current) {
                map.getCanvas().style.cursor = 'pointer';
              }
            });
            map.on('mouseleave', layerId, () => {
              map.getCanvas().style.cursor = pickModeRef.current ? 'crosshair' : '';
            });
          }

          setReady(true);
        });
      } catch {
        if (!cancelled) setFallback(true);
      }
    }

    void init();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode, ready]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const source = mapRef.current.getSource(DRAFT_PIN_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(toDraftPinGeoJson(draftPin));
    if (draftPin) {
      mapRef.current.flyTo({ center: draftPin, zoom: Math.max(mapRef.current.getZoom(), 15.5), duration: 350 });
    }
  }, [draftPin, ready]);

  useEffect(() => {
    if (!ready || !mapRef.current || !maplibreRef.current) return;
    const map = mapRef.current;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(toGeoJson(items, selectedIndex));

    if (items.length > 0 && selectedIndex === null && !pickMode) {
      const bounds = new maplibreRef.current.LngLatBounds();
      for (const item of items) {
        if (item.geometry.type === 'Point') {
          bounds.extend([item.geometry.coordinates[0], item.geometry.coordinates[1]]);
        } else if (item.geometry.type === 'LineString') {
          for (const pos of item.geometry.coordinates) {
            bounds.extend([pos[0], pos[1]]);
          }
        } else {
          for (const pos of item.geometry.coordinates[0] ?? []) {
            bounds.extend([pos[0], pos[1]]);
          }
        }
      }
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 16.5, duration: 400 });
      }
    }
  }, [items, pickMode, ready, selectedIndex]);

  useEffect(() => {
    if (!ready || !mapRef.current || selectedIndex === null) return;
    const selected = items[selectedIndex];
    if (!selected) return;
    mapRef.current.flyTo({ center: selected.center, zoom: 16.5, duration: 400 });
  }, [items, ready, selectedIndex]);

  if (fallback) {
    return (
      <div className="flex h-[220px] flex-col items-center justify-center rounded-[10px] border border-border bg-background p-4 text-center">
        <MapPin className="h-6 w-6 text-accent" aria-hidden="true" />
        <p className="mt-2 text-[13px] text-muted-foreground">
          {isEn
            ? 'Interactive map preview unavailable. Review the active incident list below.'
            : 'Pratinjau peta interaktif tidak tersedia. Lihat daftar kejadian aktif di bawah.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[46dvh] min-h-[290px] w-full overflow-hidden rounded-[10px] border border-border bg-background sm:h-[52vh]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={isEn ? 'Public incident map' : 'Peta kejadian publik'}
      />
      {pickMode && (
        <div className="pointer-events-none absolute top-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full border border-accent/40 bg-surface/95 px-3 py-1 text-[12px] font-semibold text-accent shadow-sm">
          {isEn ? 'Tap the map to drop incident pin' : 'Tap peta untuk menandai titik kejadian'}
        </div>
      )}
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-[6px] bg-surface/90 px-2 py-0.5 text-[11px] text-muted-foreground shadow-sm">
        OpenFreeMap © OpenMapTiles · OpenStreetMap contributors
      </div>
    </div>
  );
}

export default function PublicIncidentMapView({ token }: { token: string }) {
  const { locale, setLocale } = useI18n();
  const toast = useToast();
  const isEn = locale === 'en';
  const [data, setData] = useState<PublicIncidentMapDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | ''>('');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  // Anonymous citizen submission state (Model A / D39)
  const [reportOpen, setReportOpen] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reportCategory, setReportCategory] = useState<IncidentCategory>('FLOOD');
  const [reportSeverity, setReportSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportWaterDepth, setReportWaterDepth] = useState('');
  const [reportNickname, setReportNickname] = useState('');
  const [reportPhoto, setReportPhoto] = useState<File | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [draftPin, setDraftPin] = useState<[number, number] | null>(null);
  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getPublicIncidentMap(token)
      .then((res) => {
        if (!active) return;
        setData(res);
        const seed = res.items[0]?.center ?? res.defaultCenter ?? null;
        if (seed) {
          setDraftPin([seed[0], seed[1]]);
          setLonInput(String(seed[0]));
          setLatInput(String(seed[1]));
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiClientError && err.status === 404
            ? isEn
              ? 'This incident map link is invalid, revoked, or has expired.'
              : 'Tautan peta kejadian ini tidak valid, sudah dicabut, atau kedaluwarsa.'
            : err instanceof ApiClientError
              ? err.message
              : isEn
                ? 'Failed to load public incident map.'
                : 'Gagal memuat peta kejadian publik.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn, token]);

  const visibleItems = useMemo(() => {
    if (!data) return [];
    if (!categoryFilter) return data.items;
    return data.items.filter((i) => i.category === categoryFilter);
  }, [categoryFilter, data]);

  function handlePickLocation(coords: [number, number]): void {
    setDraftPin(coords);
    setLonInput(String(coords[0]));
    setLatInput(String(coords[1]));
  }

  async function handleUseGps(): Promise<void> {
    setLocating(true);
    try {
      const res = await requestDeviceLocation();
      if (!res.ok) {
        toast.warning(res.message);
        return;
      }
      handlePickLocation([
        Number(res.location.lon.toFixed(6)),
        Number(res.location.lat.toFixed(6)),
      ]);
      toast.success(
        isEn ? 'Current location selected.' : 'Lokasi saat ini berhasil dipilih.',
      );
    } finally {
      setLocating(false);
    }
  }

  function handlePhotoPick(e: ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0] ?? null;
    setReportPhoto(file);
  }

  async function handleSubmitReport(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const lon = Number(lonInput.trim());
    const lat = Number(latInput.trim());
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      toast.error(
        isEn
          ? 'Tap the map or enter valid coordinates first.'
          : 'Tap peta atau gunakan GPS untuk memilih titik lokasi dulu.',
      );
      return;
    }

    const formData = new FormData();
    formData.append('category', reportCategory);
    formData.append('severity', reportSeverity);
    formData.append('title', reportTitle.trim());
    formData.append('lon', String(lon));
    formData.append('lat', String(lat));
    if (reportDescription.trim()) {
      formData.append('description', reportDescription.trim());
    }
    if (reportCategory === 'FLOOD' && reportWaterDepth.trim()) {
      formData.append('waterDepthCm', reportWaterDepth.trim());
    }
    if (reportNickname.trim()) {
      formData.append('reporterLabel', reportNickname.trim());
    }
    if (honeypot) {
      formData.append('website', honeypot);
    }
    if (reportPhoto) {
      formData.append('file', reportPhoto);
    }

    setSubmitting(true);
    try {
      await submitPublicIncident(token, formData);
      setSubmittedOk(true);
      setReportTitle('');
      setReportDescription('');
      setReportWaterDepth('');
      setReportPhoto(null);
      toast.success(
        isEn
          ? 'Report sent! Waiting for admin verification.'
          : 'Laporan terkirim! Menunggu verifikasi pengurus.',
      );
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to submit report. Please try again.'
            : 'Gagal mengirim laporan. Coba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-[44px] items-center" aria-label="PetaWarga">
            <BrandLogo size="sm" />
          </Link>
          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-[8px] border border-border bg-background p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale('id')}
              aria-pressed={locale === 'id'}
              className={`min-h-[30px] rounded-[6px] px-2 ${
                locale === 'id' ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`min-h-[30px] rounded-[6px] px-2 ${
                locale === 'en' ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto max-w-4xl space-y-5 px-4 py-5 sm:px-6 ${
          data?.allowPublicSubmissions && !reportOpen ? 'pb-24 sm:pb-8' : 'pb-8'
        }`}
      >
        {loading ? (
          <AsyncState
            kind="loading"
            title={isEn ? 'Loading incident map...' : 'Memuat peta kejadian...'}
          />
        ) : error || !data ? (
          <AsyncState
            kind="error"
            title={isEn ? 'Incident map unavailable' : 'Peta kejadian tidak tersedia'}
            description={error ?? undefined}
            action={
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
              >
                {isEn ? 'Back to home' : 'Kembali ke beranda'}
              </Link>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive-surface px-2.5 py-0.5 text-[11px] font-semibold text-destructive">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {isEn ? 'Verified Active Incidents' : 'Kejadian Aktif Terverifikasi'}
                  </span>
                  {data.areaName && (
                    <span className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                      {data.areaName}
                    </span>
                  )}
                </div>
                <h1 className="pw-type-page-title">{data.workspaceName}</h1>
                <p className="pw-type-supporting tabular-nums">
                  {isEn
                    ? `${visibleItems.length} active incident(s) shown`
                    : `${visibleItems.length} kejadian aktif ditampilkan`}
                </p>
              </div>

              {data.allowPublicSubmissions && (
                <button
                  type="button"
                  onClick={() => {
                    setReportOpen((prev) => !prev);
                    setSubmittedOk(false);
                  }}
                  className="pw-pressable hidden min-h-[42px] items-center gap-1.5 rounded-[10px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:inline-flex"
                >
                  {reportOpen ? (
                    <>
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>{isEn ? 'Close form' : 'Tutup form'}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{isEn ? 'Report an incident' : 'Laporkan kondisi'}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Category filter chips */}
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={isEn ? 'Filter by category' : 'Filter kategori kejadian'}
            >
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('');
                  setSelectedIndex(null);
                }}
                className={`pw-pressable min-h-[40px] rounded-full border px-3.5 text-[12px] font-medium tabular-nums sm:min-h-[34px] ${
                  categoryFilter === ''
                    ? 'border-accent bg-accent-surface font-semibold text-accent'
                    : 'border-border bg-surface text-foreground hover:bg-surface-muted'
                }`}
              >
                {isEn ? 'All' : 'Semua'} ({data.items.length})
              </button>
              {INCIDENT_CATEGORIES.map((cat) => {
                const count = data.items.filter((i) => i.category === cat).length;
                if (count === 0) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setSelectedIndex(null);
                    }}
                    className={`pw-pressable min-h-[40px] rounded-full border px-3.5 text-[12px] font-medium tabular-nums sm:min-h-[34px] ${
                      categoryFilter === cat
                        ? 'border-accent bg-accent-surface font-semibold text-accent'
                        : 'border-border bg-surface text-foreground hover:bg-surface-muted'
                    }`}
                  >
                    {formatIncidentCategory(cat, locale)} ({count})
                  </button>
                );
              })}
            </div>

            <PublicIncidentsMapCanvas
              items={visibleItems}
              defaultCenter={data.defaultCenter ?? null}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
              pickMode={Boolean(data.allowPublicSubmissions && reportOpen && !submittedOk)}
              draftPin={reportOpen ? draftPin : null}
              onPickLocation={handlePickLocation}
            />

            {/* Anonymous Citizen Report Drawer (only when link OWNER enabled it) */}
            {data.allowPublicSubmissions && reportOpen && (
              <section
                aria-label={isEn ? 'Citizen incident report form' : 'Form laporan warga'}
                className="pw-sheet-in space-y-3.5 rounded-[14px] border border-accent/35 bg-surface p-4 shadow-[var(--pw-shadow-md)] sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-bold text-foreground">
                      {isEn ? 'Report a local condition (no login)' : 'Laporkan kondisi sekitar (tanpa login)'}
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                      {isEn
                        ? 'Tap the map above or use GPS to set the spot. Admins will verify before it shows publicly.'
                        : 'Tap peta di atas atau pakai GPS untuk memilih titik. Pengurus akan mengecek dulu sebelum tayang ke publik.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    aria-label={isEn ? 'Close report form' : 'Tutup form laporan'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-background text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {submittedOk ? (
                  <div className="space-y-3 rounded-[10px] border border-accent/30 bg-accent-surface/60 p-4">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                      <div className="text-[13.5px] leading-relaxed text-foreground">
                        <p className="font-semibold">
                          {isEn
                            ? 'Thank you! Your report has been received.'
                            : 'Terima kasih! Laporan kamu sudah masuk.'}
                        </p>
                        <p className="mt-0.5 text-muted-foreground">
                          {isEn
                            ? 'It is now in the admin verification queue and will appear on this map once confirmed.'
                            : 'Laporan sedang menunggu pengecekan pengurus dan akan langsung muncul di peta ini setelah diverifikasi.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubmittedOk(false)}
                      className="inline-flex min-h-[38px] items-center rounded-[8px] border border-border bg-surface px-3.5 text-[12.5px] font-semibold text-foreground hover:bg-background"
                    >
                      {isEn ? 'Send another report' : 'Kirim laporan lain'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReport} className="space-y-3">
                    {/* Honeypot hidden from humans */}
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      className="sr-only"
                    />

                    {/* Location picker row */}
                    <div className="rounded-[10px] border border-border bg-background p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                          <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          {isEn ? 'Location coordinates' : 'Titik lokasi kejadian'}
                        </span>
                        <button
                          type="button"
                          disabled={locating}
                          onClick={() => {
                            void handleUseGps();
                          }}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-[12px] font-semibold text-accent hover:bg-accent-surface disabled:opacity-50"
                        >
                          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {locating
                              ? isEn
                                ? 'Locating...'
                                : 'Mencari GPS...'
                              : isEn
                                ? 'Use my GPS'
                                : 'Pakai GPS saya'}
                          </span>
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="pub-report-lat"
                            className="block text-[11px] font-medium text-muted-foreground"
                          >
                            Latitude
                          </label>
                          <input
                            id="pub-report-lat"
                            type="text"
                            required
                            value={latInput}
                            onChange={(e) => setLatInput(e.target.value)}
                            placeholder="-7.005000"
                            className="mt-0.5 min-h-[36px] w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[12px] text-foreground"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pub-report-lon"
                            className="block text-[11px] font-medium text-muted-foreground"
                          >
                            Longitude
                          </label>
                          <input
                            id="pub-report-lon"
                            type="text"
                            required
                            value={lonInput}
                            onChange={(e) => setLonInput(e.target.value)}
                            placeholder="110.005000"
                            className="mt-0.5 min-h-[36px] w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[12px] text-foreground"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="pub-report-category"
                          className="block text-[12px] font-semibold text-foreground"
                        >
                          {isEn ? 'Category' : 'Kategori'}
                        </label>
                        <select
                          id="pub-report-category"
                          value={reportCategory}
                          onChange={(e) => setReportCategory(e.target.value as IncidentCategory)}
                          className="mt-1 min-h-[42px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground"
                        >
                          {INCIDENT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {formatIncidentCategory(cat, locale)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="pub-report-severity"
                          className="block text-[12px] font-semibold text-foreground"
                        >
                          {isEn ? 'Severity' : 'Tingkat keparahan'}
                        </label>
                        <select
                          id="pub-report-severity"
                          value={reportSeverity}
                          onChange={(e) => setReportSeverity(e.target.value as IncidentSeverity)}
                          className="mt-1 min-h-[42px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground"
                        >
                          {INCIDENT_SEVERITIES.map((sev) => (
                            <option key={sev} value={sev}>
                              {formatIncidentSeverity(sev, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="pub-report-title"
                        className="block text-[12px] font-semibold text-foreground"
                      >
                        {isEn ? 'Short title' : 'Judul singkat'}
                      </label>
                      <input
                        id="pub-report-title"
                        type="text"
                        required
                        maxLength={120}
                        value={reportTitle}
                        onChange={(e) => setReportTitle(e.target.value)}
                        placeholder={
                          isEn
                            ? 'E.g. South alley flooded near footbridge'
                            : 'Contoh: Gang selatan tergenang dekat jembatan kecil'
                        }
                        className="mt-1 min-h-[42px] w-full rounded-[8px] border border-border bg-background px-3 text-[13.5px] text-foreground"
                      />
                    </div>

                    {reportCategory === 'FLOOD' && (
                      <div>
                        <label
                          htmlFor="pub-report-depth"
                          className="block text-[12px] font-semibold text-foreground"
                        >
                          {isEn ? 'Estimated water depth in cm (optional)' : 'Perkiraan tinggi air dalam cm (opsional)'}
                        </label>
                        <input
                          id="pub-report-depth"
                          type="number"
                          min={1}
                          max={1000}
                          value={reportWaterDepth}
                          onChange={(e) => setReportWaterDepth(e.target.value)}
                          placeholder="40"
                          className="mt-1 min-h-[42px] w-full rounded-[8px] border border-border bg-background px-3 text-[13.5px] text-foreground"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="pub-report-desc"
                        className="block text-[12px] font-semibold text-foreground"
                      >
                        {isEn ? 'Details / detour notes (optional)' : 'Keterangan / jalur alternatif (opsional)'}
                      </label>
                      <textarea
                        id="pub-report-desc"
                        rows={2}
                        maxLength={400}
                        value={reportDescription}
                        onChange={(e) => setReportDescription(e.target.value)}
                        placeholder={
                          isEn
                            ? 'E.g. Motorbikes can detour via the east lane.'
                            : 'Contoh: Motor masih bisa lewat jalur timur.'
                        }
                        className="mt-1 w-full rounded-[8px] border border-border bg-background p-3 text-[13.5px] text-foreground"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="pub-report-nick"
                          className="block text-[12px] font-semibold text-foreground"
                        >
                          {isEn ? 'Your nickname (optional, admins only)' : 'Nama panggilan (opsional, khusus pengurus)'}
                        </label>
                        <input
                          id="pub-report-nick"
                          type="text"
                          maxLength={80}
                          value={reportNickname}
                          onChange={(e) => setReportNickname(e.target.value)}
                          placeholder={isEn ? 'Never shown publicly' : 'Tidak pernah tampil di publik'}
                          className="mt-1 min-h-[42px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pub-report-photo"
                          className="block text-[12px] font-semibold text-foreground"
                        >
                          {isEn ? 'Evidence photo (optional, max 4 MB)' : 'Foto kondisi (opsional, maks 4 MB)'}
                        </label>
                        <label
                          htmlFor="pub-report-photo"
                          className="mt-1 flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[8px] border border-border bg-background px-3 text-[12.5px] text-muted-foreground hover:bg-accent-surface"
                        >
                          <Camera className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                          <span className="truncate">
                            {reportPhoto
                              ? reportPhoto.name
                              : isEn
                                ? 'Choose photo (EXIF/GPS stripped)'
                                : 'Pilih foto (GPS dihapus otomatis)'}
                          </span>
                        </label>
                        <input
                          id="pub-report-photo"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handlePhotoPick}
                          className="sr-only"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submitting
                          ? isEn
                            ? 'Sending report...'
                            : 'Mengirim laporan...'
                          : isEn
                            ? 'Submit for admin verification'
                            : 'Kirim untuk dicek pengurus'}
                      </span>
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Severity legend */}
            <ul
              aria-label={isEn ? 'Severity legend' : 'Keterangan tingkat keparahan'}
              className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-[8px] border border-border bg-surface px-3 py-2 text-[12px] text-muted-foreground"
            >
              {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => (
                <li key={sev} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: INCIDENT_SEVERITY_COLORS[sev] }}
                    aria-hidden="true"
                  />
                  {formatIncidentSeverity(sev, locale)}
                </li>
              ))}
            </ul>

            {visibleItems.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-border bg-surface p-6 text-center text-[13px] text-muted-foreground">
                {isEn
                  ? 'No active verified incidents right now.'
                  : 'Tidak ada kejadian aktif terverifikasi saat ini.'}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleItems.map((item, idx) => {
                  const sevColor = INCIDENT_SEVERITY_COLORS[item.severity];
                  const isSelected = selectedIndex === idx;
                  return (
                    <article
                      key={`${item.title}:${idx}`}
                      className={`pw-card-interactive space-y-2.5 rounded-[12px] border p-4 ${
                        isSelected
                          ? 'border-accent bg-accent-surface/35'
                          : 'border-border bg-surface'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: sevColor }}
                        >
                          {formatIncidentSeverity(item.severity, locale)}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {formatIncidentCategory(item.category, locale)}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-accent/25 bg-accent-surface px-2 py-0.5 text-[11px] text-accent">
                          {formatIncidentStatus(item.status, locale)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedIndex(idx)}
                        className="block w-full text-left"
                      >
                        <h2 className="text-[15px] font-semibold text-foreground hover:text-accent">
                          {item.title}
                        </h2>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatIncidentGeometryKind(item.geometry.type, locale)}
                        </p>
                      </button>

                      {item.description && (
                        <p className="text-[13px] leading-relaxed text-muted-foreground">
                          {item.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[12px]">
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          {formatIncidentTtlRemaining(item.expiresAt, locale)}
                        </span>
                        {item.waterDepthCm !== null && (
                          <span className="inline-flex items-center gap-1 font-medium text-info tabular-nums">
                            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                            ±{item.waterDepthCm} cm
                          </span>
                        )}
                        <a
                          href={buildGoogleMapsUrl(item.center)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 font-medium text-accent hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Google Maps
                        </a>
                      </div>

                      {item.photoUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {item.photoUrls.map((url, pIdx) => (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block overflow-hidden rounded-[6px] border border-border"
                            >
                              <img
                                src={url}
                                alt={`${item.title} #${pIdx + 1}`}
                                className="h-16 w-16 object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {isEn
                  ? `Anonymous public incident link · expires ${new Date(data.expiresAt).toLocaleString('en-US')}. No private residential data or reporter identity is shown.`
                  : `Tautan publik kejadian anonim · kedaluwarsa ${new Date(data.expiresAt).toLocaleString('id-ID')}. Data hunian privat dan identitas pelapor tidak pernah ditampilkan.`}
              </span>
            </p>

            {/* Non-intrusive organic growth CTA for WhatsApp/social recipients */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface p-4">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground">
                  {isEn
                    ? 'Need an active incident map for your neighborhood?'
                    : 'Butuh peta info kejadian seperti ini untuk RT/RW kamu?'}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {isEn
                    ? 'Map floods, blocked roads, or local facilities and share verified links via WhatsApp.'
                    : 'Petakan banjir, akses terputus, atau fasilitas lingkungan dan bagikan tautan terverifikasi ke WhatsApp.'}
                </p>
              </div>
              <Link
                href="/register"
                className="pw-pressable inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] bg-primary px-4 text-[12.5px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:min-h-[40px]"
              >
                <span>
                  {isEn ? 'Create free map on PetaWarga' : 'Buat peta gratis di PetaWarga'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </main>

      {/* Mobile Thumb-Zone Sticky CTA for opt-in citizen reporting (<640px only so desktop & mobile each render strictly 1 visible button) */}
      {data?.allowPublicSubmissions && !reportOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-8px_rgba(23,46,38,0.16)] backdrop-blur-md sm:hidden">
          <button
            type="button"
            onClick={() => {
              setReportOpen(true);
              setSubmittedOk(false);
            }}
            className="pw-pressable inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Report an incident' : 'Laporkan kondisi'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
