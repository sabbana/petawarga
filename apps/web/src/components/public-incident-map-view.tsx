'use client';

import {
  INCIDENT_CATEGORIES,
  type IncidentCategory,
  type PublicIncidentItemDto,
  type PublicIncidentMapDto,
} from '@petawarga/contracts';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Droplets,
  ExternalLink,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ApiClientError, getPublicIncidentMap } from '@/lib/api-client';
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

function PublicIncidentsMapCanvas({
  items,
  selectedIndex,
  onSelectIndex,
}: {
  items: PublicIncidentItemDto[];
  selectedIndex: number | null;
  onSelectIndex: (index: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const itemsRef = useRef(items);
  const selectedRef = useRef(selectedIndex);
  const onSelectRef = useRef(onSelectIndex);
  itemsRef.current = items;
  selectedRef.current = selectedIndex;
  onSelectRef.current = onSelectIndex;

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

        const firstCenter: [number, number] = itemsRef.current[0]?.center ?? [110.0, -7.0];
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

          for (const layerId of ['pub-inc-fill', 'pub-inc-line', 'pub-inc-point']) {
            map.on('click', layerId, (e) => {
              const rawIdx = e.features?.[0]?.properties?.idx;
              if (typeof rawIdx === 'number') {
                onSelectRef.current(rawIdx);
              }
            });
            map.on('mouseenter', layerId, () => {
              map.getCanvas().style.cursor = 'pointer';
            });
            map.on('mouseleave', layerId, () => {
              map.getCanvas().style.cursor = '';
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
    if (!ready || !mapRef.current || !maplibreRef.current) return;
    const map = mapRef.current;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(toGeoJson(items, selectedIndex));

    if (items.length > 0 && selectedIndex === null) {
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
  }, [items, ready, selectedIndex]);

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
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-[6px] bg-surface/90 px-2 py-0.5 text-[11px] text-muted-foreground shadow-sm">
        OpenFreeMap © OpenMapTiles · OpenStreetMap contributors
      </div>
    </div>
  );
}

export default function PublicIncidentMapView({ token }: { token: string }) {
  const { locale, setLocale } = useI18n();
  const isEn = locale === 'en';
  const [data, setData] = useState<PublicIncidentMapDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | ''>('');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getPublicIncidentMap(token)
      .then((res) => {
        if (active) setData(res);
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

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-5 sm:px-6">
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
              <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-foreground sm:text-[22px]">
                {data.workspaceName}
              </h1>
              <p className="text-[12px] text-muted-foreground">
                {isEn
                  ? `${visibleItems.length} active incident(s) shown`
                  : `${visibleItems.length} kejadian aktif ditampilkan`}
              </p>
            </div>

            {/* Category filter chips */}
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={isEn ? 'Filter by category' : 'Filter kategori kejadian'}
            >
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('');
                  setSelectedIndex(null);
                }}
                className={`min-h-[34px] rounded-full border px-3 text-[12px] font-medium ${
                  categoryFilter === ''
                    ? 'border-accent bg-accent-surface text-accent font-semibold'
                    : 'border-border bg-surface text-foreground hover:bg-background'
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
                    className={`min-h-[34px] rounded-full border px-3 text-[12px] font-medium ${
                      categoryFilter === cat
                        ? 'border-accent bg-accent-surface text-accent font-semibold'
                        : 'border-border bg-surface text-foreground hover:bg-background'
                    }`}
                  >
                    {formatIncidentCategory(cat, locale)} ({count})
                  </button>
                );
              })}
            </div>

            <PublicIncidentsMapCanvas
              items={visibleItems}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
            />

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
                      className={`space-y-2.5 rounded-[10px] border p-4 transition-colors ${
                        isSelected
                          ? 'border-accent bg-accent-surface/30'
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
                          <span className="inline-flex items-center gap-1 font-medium text-[#0284C7]">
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
                    : 'Butuh peta info kejadian seperti ini untuk RT/RW Anda?'}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {isEn
                    ? 'Map floods, blocked roads, or local facilities and share verified links via WhatsApp.'
                    : 'Petakan banjir, akses terputus, atau fasilitas lingkungan dan bagikan tautan terverifikasi ke WhatsApp.'}
                </p>
              </div>
              <Link
                href="/register"
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[8px] bg-primary px-4 text-[12px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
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
    </div>
  );
}
