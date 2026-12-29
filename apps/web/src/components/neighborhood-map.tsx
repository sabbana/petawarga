'use client';

import type {
  BuildingGeometry,
  BuildingViewportItemDto,
  IncidentGeometry,
  IncidentReportDto,
} from '@petawarga/contracts';
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { DeviceLocation } from '@/lib/device-location';
import { MAP_STATUS_COLORS } from '@/lib/design-tokens';
import { useI18n } from '@/lib/i18n';
import { INCIDENT_SEVERITY_COLORS } from '@/lib/incident-labels';
import {
  DEFAULT_MAP_ZOOM,
  getAllMarkerSpriteDefinitions,
  getPolygonCenter,
  resolveMarkerStyle,
} from '@/lib/map-markers';
import type { BasemapProviderConfig } from '@/lib/map-providers';

export type DrawToolMode = 'select' | 'polygon' | 'point' | 'linestring';
export type MapLayerMode = 'buildings' | 'incidents';

export interface MapCenterTarget {
  lon: number;
  lat: number;
  zoom?: number;
  requestId: number;
  animate?: boolean;
}

interface NeighborhoodMapProps {
  basemap: BasemapProviderConfig;
  buildings: BuildingViewportItemDto[];
  incidents?: IncidentReportDto[];
  layerMode?: MapLayerMode;
  drawMode: DrawToolMode;
  selectedBuildingId: string | null;
  selectedIncidentId?: string | null;
  centerTarget?: MapCenterTarget | null;
  userLocation?: DeviceLocation | null;
  fullscreen?: boolean;
  fitAllRequestId?: number;
  onViewportChange: (bbox: string, isZoomedOut?: boolean) => void;
  onSelectBuilding: (buildingId: string) => void;
  onSelectIncident?: (incidentId: string) => void;
  onGeometryCreated: (geometry: BuildingGeometry, method: 'MANUAL_POLYGON' | 'MANUAL_MARKER') => void;
  onIncidentGeometryCreated?: (geometry: IncidentGeometry) => void;
  onWebGlUnavailable: () => void;
}

const BUILDINGS_SOURCE_ID = 'pw-buildings-source';
const POLYGON_BADGES_SOURCE_ID = 'pw-polygon-badges-source';
const INCIDENTS_SOURCE_ID = 'pw-incidents-source';
// Neutral synthetic default center (non-residential public/synthetic reference point).
const DEFAULT_CENTER: [number, number] = [110.0, -7.0];
const DEFAULT_ZOOM = DEFAULT_MAP_ZOOM;

function isWebGlSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function toFeatureCollection(
  buildings: BuildingViewportItemDto[],
  selectedId: string | null,
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: buildings.map((item) => {
      const style = resolveMarkerStyle({
        classification: item.classification,
        state: item.state,
        recognition: item.recognition,
        isHome: item.isHome,
      });
      const selected = item.buildingId === selectedId;
      return {
        type: 'Feature',
        id: item.buildingId,
        properties: {
          buildingId: item.buildingId,
          state: item.state,
          classification: item.classification,
          recognition: item.recognition ?? 'UNKNOWN',
          isHome: Boolean(item.isHome),
          selected,
          markerColor: style.color,
          pinIcon: selected ? `pw-pin-${style.spriteKey}-selected` : `pw-pin-${style.spriteKey}`,
        },
        geometry: item.geometry as unknown as GeoJSON.Geometry,
      };
    }),
  };
}

function toPolygonBadgeCollection(
  buildings: BuildingViewportItemDto[],
  selectedId: string | null,
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const item of buildings) {
    if (item.geometry.type === 'Point') continue;
    // Keep candidate footprints clean and show badges on registered non-residential / own-home / selected polygons.
    const showBadge =
      item.state === 'REGISTERED' &&
      (Boolean(item.isHome) ||
        item.classification !== 'RESIDENTIAL' ||
        item.buildingId === selectedId);
    if (!showBadge) continue;

    const center = getPolygonCenter(item.geometry);
    if (!center) continue;

    const style = resolveMarkerStyle({
      classification: item.classification,
      state: item.state,
      recognition: item.recognition,
      isHome: item.isHome,
    });
    const selected = item.buildingId === selectedId;
    features.push({
      type: 'Feature',
      id: item.buildingId,
      properties: {
        buildingId: item.buildingId,
        selected,
        badgeIcon: selected
          ? `pw-badge-${style.spriteKey}-selected`
          : `pw-badge-${style.spriteKey}`,
      },
      geometry: {
        type: 'Point',
        coordinates: center,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

function toIncidentFeatureCollection(
  incidents: IncidentReportDto[],
  selectedIncidentId: string | null,
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: incidents.map((item) => ({
      type: 'Feature',
      id: item.id,
      properties: {
        incidentId: item.id,
        severityColor: INCIDENT_SEVERITY_COLORS[item.severity],
        selected: item.id === selectedIncidentId,
        pending: item.status === 'REPORTED',
        closed: item.status === 'RESOLVED' || item.status === 'REJECTED' || item.isExpired,
      },
      geometry: item.geometry as unknown as GeoJSON.Geometry,
    })),
  };
}

function loadSvgImage(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(width, height);
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

const SPRITE_DEF_BY_ID = new Map(getAllMarkerSpriteDefinitions().map((def) => [def.id, def]));

/**
 * Lazy-registers only the marker sprites actually needed by the current buildings,
 * avoiding upfront decoding of all 48 SVG sprites on initial map load.
 */
async function ensureMarkerSpritesForBuildings(
  map: MapLibreMap,
  buildings: BuildingViewportItemDto[],
  selectedId: string | null,
): Promise<void> {
  const neededIds = new Set<string>();
  for (const item of buildings) {
    const style = resolveMarkerStyle({
      classification: item.classification,
      state: item.state,
      recognition: item.recognition,
      isHome: item.isHome,
    });
    const selected = item.buildingId === selectedId;
    if (item.geometry.type === 'Point') {
      neededIds.add(selected ? `pw-pin-${style.spriteKey}-selected` : `pw-pin-${style.spriteKey}`);
    } else {
      neededIds.add(
        selected ? `pw-badge-${style.spriteKey}-selected` : `pw-badge-${style.spriteKey}`,
      );
    }
  }

  const missing = [...neededIds].filter((id) => !map.hasImage(id));
  if (missing.length === 0) return;

  await Promise.all(
    missing.map(async (id) => {
      const def = SPRITE_DEF_BY_ID.get(id);
      if (!def || map.hasImage(id)) return;
      const img = await loadSvgImage(def.svg, def.width, def.height);
      if (!map.hasImage(id)) {
        map.addImage(id, img, { pixelRatio: 2 });
      }
    }),
  );
}

function clampBboxToMaxSpan(
  west: number,
  south: number,
  east: number,
  north: number,
): { bbox: string; isZoomedOut: boolean } {
  const maxSpan = 0.019;
  const isZoomedOut = east - west > maxSpan || north - south > maxSpan;
  const centerLon = (west + east) / 2;
  const centerLat = (south + north) / 2;
  const spanLon = Math.min(east - west, maxSpan);
  const spanLat = Math.min(north - south, maxSpan);
  const w = Math.max(-180, centerLon - spanLon / 2);
  const e = Math.min(180, centerLon + spanLon / 2);
  const s = Math.max(-90, centerLat - spanLat / 2);
  const n = Math.min(90, centerLat + spanLat / 2);
  return { bbox: `${w.toFixed(6)},${s.toFixed(6)},${e.toFixed(6)},${n.toFixed(6)}`, isZoomedOut };
}

export default function NeighborhoodMap({
  basemap,
  buildings,
  incidents = [],
  layerMode = 'buildings',
  drawMode,
  selectedBuildingId,
  selectedIncidentId = null,
  centerTarget,
  userLocation,
  fullscreen = false,
  fitAllRequestId = 0,
  onViewportChange,
  onSelectBuilding,
  onSelectIncident,
  onGeometryCreated,
  onIncidentGeometryCreated,
  onWebGlUnavailable,
}: NeighborhoodMapProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const userInteractedRef = useRef(false);
  const lastAppliedTargetIdRef = useRef<number | null>(null);
  const lastFitAllIdRef = useRef(0);
  const drawRef = useRef<TerraDraw | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const onViewportRef = useRef(onViewportChange);
  const onSelectRef = useRef(onSelectBuilding);
  const onSelectIncidentRef = useRef(onSelectIncident);
  const onCreatedRef = useRef(onGeometryCreated);
  const onIncidentCreatedRef = useRef(onIncidentGeometryCreated);
  const onWebGlUnavailableRef = useRef(onWebGlUnavailable);
  onViewportRef.current = onViewportChange;
  onSelectRef.current = onSelectBuilding;
  onSelectIncidentRef.current = onSelectIncident;
  onCreatedRef.current = onGeometryCreated;
  onIncidentCreatedRef.current = onIncidentGeometryCreated;
  onWebGlUnavailableRef.current = onWebGlUnavailable;

  const buildingsRef = useRef(buildings);
  const incidentsRef = useRef(incidents);
  const layerModeRef = useRef(layerMode);
  const selectedIdRef = useRef(selectedBuildingId);
  const selectedIncidentIdRef = useRef(selectedIncidentId);
  const centerTargetRef = useRef(centerTarget);
  buildingsRef.current = buildings;
  incidentsRef.current = incidents;
  layerModeRef.current = layerMode;
  selectedIdRef.current = selectedBuildingId;
  selectedIncidentIdRef.current = selectedIncidentId;
  centerTargetRef.current = centerTarget;

  useEffect(() => {
    if (!containerRef.current) return;
    if (!isWebGlSupported()) {
      onWebGlUnavailableRef.current();
      return;
    }

    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    async function init(): Promise<void> {
      const maplibre = await import('maplibre-gl');
      if (cancelled || !containerRef.current) return;
      maplibreRef.current = maplibre;

      // MapLibre GL v6 loads maplibre-gl-worker.mjs via import.meta.url, which breaks under Turbopack.
      maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');

      const initialTarget = centerTargetRef.current;
      const initialCenter: [number, number] = initialTarget
        ? [initialTarget.lon, initialTarget.lat]
        : DEFAULT_CENTER;
      const initialZoom = initialTarget?.zoom ?? DEFAULT_ZOOM;
      if (initialTarget) {
        lastAppliedTargetIdRef.current = initialTarget.requestId;
      }

      const map = new maplibre.Map({
        container: containerRef.current,
        style: basemap.styleUrl,
        center: initialCenter,
        zoom: initialZoom,
        attributionControl: false,
      });
      mapRef.current = map;

      const markInteracted = (): void => {
        userInteractedRef.current = true;
      };
      map.on('dragstart', markInteracted);
      map.on('wheel', markInteracted);
      map.on('touchstart', markInteracted);

      const emitBounds = (): void => {
        const b = map.getBounds();
        const clamped = clampBboxToMaxSpan(b.getWest(), b.getSouth(), b.getEast(), b.getNorth());
        onViewportRef.current(clamped.bbox, clamped.isZoomedOut);
      };

      const syncLayers = async (): Promise<void> => {
        await ensureMarkerSpritesForBuildings(map, buildingsRef.current, selectedIdRef.current);
        if (cancelled) return;

        if (!map.getSource(BUILDINGS_SOURCE_ID)) {
          map.addSource(BUILDINGS_SOURCE_ID, {
            type: 'geojson',
            data: toFeatureCollection(buildingsRef.current, selectedIdRef.current),
          });
        }
        if (!map.getSource(POLYGON_BADGES_SOURCE_ID)) {
          map.addSource(POLYGON_BADGES_SOURCE_ID, {
            type: 'geojson',
            data: toPolygonBadgeCollection(buildingsRef.current, selectedIdRef.current),
          });
        }
        if (!map.getLayer('pw-buildings-fill')) {
          map.addLayer({
            id: 'pw-buildings-fill',
            type: 'fill',
            source: BUILDINGS_SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'fill-color': [
                'case',
                ['get', 'selected'],
                MAP_STATUS_COLORS.selected,
                ['get', 'markerColor'],
              ],
              'fill-opacity': [
                'case',
                ['get', 'selected'],
                0.42,
                ['get', 'isHome'],
                0.34,
                ['==', ['get', 'state'], 'CANDIDATE'],
                0.16,
                0.3,
              ],
            },
          });
        }
        if (!map.getLayer('pw-buildings-line')) {
          map.addLayer({
            id: 'pw-buildings-line',
            type: 'line',
            source: BUILDINGS_SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'line-color': [
                'case',
                ['get', 'selected'],
                MAP_STATUS_COLORS.selectedStroke,
                ['get', 'markerColor'],
              ],
              'line-width': ['case', ['get', 'selected'], 3.5, ['get', 'isHome'], 2.5, 1.5],
              'line-dasharray': [2, 1],
            },
          });
        }
        if (!map.getLayer('pw-buildings-polygon-badge')) {
          map.addLayer({
            id: 'pw-buildings-polygon-badge',
            type: 'symbol',
            source: POLYGON_BADGES_SOURCE_ID,
            layout: {
              'icon-image': ['get', 'badgeIcon'],
              'icon-size': [
                'interpolate',
                ['linear'],
                ['zoom'],
                9,
                ['case', ['get', 'selected'], 0.65, 0.48],
                13,
                ['case', ['get', 'selected'], 0.85, 0.68],
                16,
                ['case', ['get', 'selected'], 1.15, 0.95],
              ],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            },
          });
        }
        if (!map.getLayer('pw-buildings-point')) {
          map.addLayer({
            id: 'pw-buildings-point',
            type: 'symbol',
            source: BUILDINGS_SOURCE_ID,
            filter: ['==', ['geometry-type'], 'Point'],
            layout: {
              'icon-image': ['get', 'pinIcon'],
              'icon-anchor': 'bottom',
              'icon-size': [
                'interpolate',
                ['linear'],
                ['zoom'],
                9,
                ['case', ['get', 'selected'], 0.72, 0.52],
                13,
                ['case', ['get', 'selected'], 0.92, 0.75],
                16,
                ['case', ['get', 'selected'], 1.18, 1],
              ],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'symbol-sort-key': ['case', ['get', 'selected'], 2, ['get', 'isHome'], 1, 0],
            },
          });
        }
        if (!map.getSource(INCIDENTS_SOURCE_ID)) {
          map.addSource(INCIDENTS_SOURCE_ID, {
            type: 'geojson',
            data: toIncidentFeatureCollection(
              layerModeRef.current === 'incidents' ? incidentsRef.current : [],
              selectedIncidentIdRef.current,
            ),
          });
        }
        if (!map.getLayer('pw-incidents-fill')) {
          map.addLayer({
            id: 'pw-incidents-fill',
            type: 'fill',
            source: INCIDENTS_SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'fill-color': ['get', 'severityColor'],
              'fill-opacity': [
                'case',
                ['get', 'selected'],
                0.55,
                ['get', 'closed'],
                0.18,
                ['get', 'pending'],
                0.22,
                0.38,
              ],
            },
          });
        }
        if (!map.getLayer('pw-incidents-outline')) {
          map.addLayer({
            id: 'pw-incidents-outline',
            type: 'line',
            source: INCIDENTS_SOURCE_ID,
            filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
            paint: {
              'line-color': ['get', 'severityColor'],
              'line-width': ['case', ['get', 'selected'], 4, 2.5],
            },
          });
        }
        if (!map.getLayer('pw-incidents-line-casing')) {
          map.addLayer({
            id: 'pw-incidents-line-casing',
            type: 'line',
            source: INCIDENTS_SOURCE_ID,
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['case', ['get', 'selected'], 10, 8],
              'line-opacity': ['case', ['get', 'closed'], 0.5, 0.95],
            },
          });
        }
        if (!map.getLayer('pw-incidents-line')) {
          map.addLayer({
            id: 'pw-incidents-line',
            type: 'line',
            source: INCIDENTS_SOURCE_ID,
            filter: ['==', ['geometry-type'], 'LineString'],
            paint: {
              'line-color': ['get', 'severityColor'],
              'line-width': ['case', ['get', 'selected'], 6.5, 4.5],
              'line-dasharray': [2, 1.2],
              'line-opacity': ['case', ['get', 'closed'], 0.45, 1],
            },
          });
        }
        if (!map.getLayer('pw-incidents-point')) {
          map.addLayer({
            id: 'pw-incidents-point',
            type: 'circle',
            source: INCIDENTS_SOURCE_ID,
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-color': ['get', 'severityColor'],
              'circle-radius': ['case', ['get', 'selected'], 12, 9],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#FFFFFF',
              'circle-opacity': [
                'case',
                ['get', 'closed'],
                0.45,
                ['get', 'pending'],
                0.65,
                1,
              ],
            },
          });
        }
      };

      map.on('load', () => {
        if (cancelled) return;
        void syncLayers().then(() => {
          if (cancelled) return;

          const draw = new TerraDraw({
            adapter: new TerraDrawMapLibreGLAdapter({ map }),
            modes: [
              new TerraDrawSelectMode({ flags: {} }),
              new TerraDrawPolygonMode(),
              new TerraDrawPointMode(),
              new TerraDrawLineStringMode(),
            ],
          });
          draw.start();
          draw.on('finish', (id) => {
            const snapshot = draw.getSnapshot();
            const feature = snapshot.find((item) => item.id === id);
            if (!feature) return;
            if (layerModeRef.current === 'incidents' && onIncidentCreatedRef.current) {
              if (
                feature.geometry.type === 'Point' ||
                feature.geometry.type === 'Polygon' ||
                feature.geometry.type === 'LineString'
              ) {
                onIncidentCreatedRef.current(
                  feature.geometry as unknown as IncidentGeometry,
                );
              }
            } else if (feature.geometry.type === 'Polygon') {
              onCreatedRef.current(
                feature.geometry as unknown as BuildingGeometry,
                'MANUAL_POLYGON',
              );
            } else if (feature.geometry.type === 'Point') {
              onCreatedRef.current(
                feature.geometry as unknown as BuildingGeometry,
                'MANUAL_MARKER',
              );
            }
            draw.removeFeatures([id]);
            draw.setMode('select');
          });
          drawRef.current = draw;
          setMapReady(true);
          emitBounds();
        });
      });

      map.on('moveend', () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(emitBounds, 300);
      });

      for (const layerId of ['pw-buildings-fill', 'pw-buildings-polygon-badge', 'pw-buildings-point']) {
        map.on('click', layerId, (e) => {
          if (layerModeRef.current === 'incidents') return;
          const feat = e.features?.[0];
          const bid = feat?.properties?.buildingId;
          if (typeof bid === 'string') {
            onSelectRef.current(bid);
          }
        });
        map.on('mouseenter', layerId, () => {
          if (layerModeRef.current !== 'incidents') {
            map.getCanvas().style.cursor = 'pointer';
          }
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
      }

      for (const layerId of ['pw-incidents-fill', 'pw-incidents-line', 'pw-incidents-point']) {
        map.on('click', layerId, (e) => {
          const feat = e.features?.[0];
          const iid = feat?.properties?.incidentId;
          if (typeof iid === 'string' && onSelectIncidentRef.current) {
            onSelectIncidentRef.current(iid);
          }
        });
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      try {
        drawRef.current?.stop();
      } catch {
        // Ignore teardown errors if style unloaded early.
      }
      drawRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      maplibreRef.current = null;
      setMapReady(false);
    };
  }, [basemap.styleUrl]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !centerTarget) return;
    if (lastAppliedTargetIdRef.current === centerTarget.requestId) return;
    // Skip automatic initial centering if the user has already started panning.
    if (!centerTarget.animate && userInteractedRef.current) return;

    lastAppliedTargetIdRef.current = centerTarget.requestId;
    const map = mapRef.current;
    const targetZoom = centerTarget.zoom ?? DEFAULT_ZOOM;
    if (centerTarget.animate) {
      map.flyTo({ center: [centerTarget.lon, centerTarget.lat], zoom: targetZoom });
    } else {
      map.jumpTo({ center: [centerTarget.lon, centerTarget.lat], zoom: targetZoom });
    }
    const b = map.getBounds();
    const clamped = clampBboxToMaxSpan(b.getWest(), b.getSouth(), b.getEast(), b.getNorth());
    onViewportRef.current(clamped.bbox, clamped.isZoomedOut);
  }, [centerTarget, mapReady]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !maplibreRef.current) return;
    if (!fitAllRequestId || fitAllRequestId === lastFitAllIdRef.current) return;

    const bounds = new maplibreRef.current.LngLatBounds();
    let added = false;
    if (layerMode === 'incidents') {
      if (incidents.length === 0) return;
      for (const inc of incidents) {
        if (inc.geometry.type === 'Point') {
          bounds.extend([inc.geometry.coordinates[0], inc.geometry.coordinates[1]]);
          added = true;
        } else if (inc.geometry.type === 'LineString') {
          for (const pos of inc.geometry.coordinates) {
            bounds.extend([pos[0], pos[1]]);
            added = true;
          }
        } else {
          for (const pos of inc.geometry.coordinates[0] ?? []) {
            bounds.extend([pos[0], pos[1]]);
            added = true;
          }
        }
      }
    } else {
      if (buildings.length === 0) return;
      for (const item of buildings) {
        if (item.geometry.type === 'Point') {
          bounds.extend([item.geometry.coordinates[0], item.geometry.coordinates[1]]);
          added = true;
        } else {
          const center = getPolygonCenter(item.geometry);
          if (center) {
            bounds.extend(center);
            added = true;
          }
        }
      }
    }
    if (added && !bounds.isEmpty()) {
      lastFitAllIdRef.current = fitAllRequestId;
      userInteractedRef.current = true;
      mapRef.current.fitBounds(bounds, { padding: 56, maxZoom: 18, duration: 500 });
    }
  }, [buildings, fitAllRequestId, incidents, layerMode, mapReady]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !maplibreRef.current) return;
    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const wrapper = document.createElement('div');
      wrapper.className = 'relative flex h-6 w-6 items-center justify-center';
      wrapper.setAttribute('role', 'img');
      wrapper.setAttribute(
        'aria-label',
        isEn ? 'Your current device location' : 'Lokasi perangkat Anda saat ini',
      );
      const halo = document.createElement('span');
      halo.className = 'h-6 w-6 rounded-full bg-blue-500/20';
      const dot = document.createElement('span');
      dot.className = 'absolute h-3.5 w-3.5 rounded-full border-2 border-white bg-blue-600 shadow-md';
      wrapper.append(halo, dot);
      userMarkerRef.current = new maplibreRef.current.Marker({ element: wrapper })
        .setLngLat([userLocation.lon, userLocation.lat])
        .addTo(mapRef.current);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lon, userLocation.lat]);
    }

    const label = isEn ? 'Your current location' : 'Lokasi Anda saat ini';
    const title =
      userLocation.accuracyMeters !== null
        ? `${label} (±${userLocation.accuracyMeters} m)`
        : label;
    userMarkerRef.current.getElement().setAttribute('aria-label', label);
    userMarkerRef.current.getElement().setAttribute('title', title);
  }, [isEn, mapReady, userLocation]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const map = mapRef.current;
    let cancelled = false;
    const visibleBuildings = layerMode === 'buildings' ? buildings : [];
    void ensureMarkerSpritesForBuildings(map, visibleBuildings, selectedBuildingId).then(() => {
      if (cancelled || mapRef.current !== map) return;
      const source = map.getSource(BUILDINGS_SOURCE_ID) as GeoJSONSource | undefined;
      source?.setData(toFeatureCollection(visibleBuildings, selectedBuildingId));
      const badgeSource = map.getSource(POLYGON_BADGES_SOURCE_ID) as GeoJSONSource | undefined;
      badgeSource?.setData(toPolygonBadgeCollection(visibleBuildings, selectedBuildingId));
    });
    return () => {
      cancelled = true;
    };
  }, [buildings, layerMode, mapReady, selectedBuildingId]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const source = mapRef.current.getSource(INCIDENTS_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(
      toIncidentFeatureCollection(layerMode === 'incidents' ? incidents : [], selectedIncidentId),
    );
  }, [incidents, layerMode, mapReady, selectedIncidentId]);

  useEffect(() => {
    if (!mapReady || !drawRef.current) return;
    try {
      drawRef.current.setMode(drawMode);
    } catch {
      // Ignore if Terra Draw is transitioning states.
    }
  }, [drawMode, mapReady]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !containerRef.current) return;
    const map = mapRef.current;
    map.resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      map.resize();
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [fullscreen, mapReady]);

  return (
    <div
      className={
        fullscreen
          ? 'relative h-full w-full overflow-hidden bg-background'
          : 'relative h-[66dvh] min-h-[420px] w-full overflow-hidden rounded-[10px] border border-border bg-background min-[791px]:h-[calc(100vh-205px)]'
      }
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={isEn ? 'Interactive neighborhood map' : 'Peta interaktif lingkungan'}
      />
      <div className="pointer-events-none absolute right-2 bottom-2 max-w-[90%] rounded-[6px] bg-surface/90 px-2 py-1 text-[11px] text-muted-foreground shadow-sm">
        {basemap.attribution}
      </div>
    </div>
  );
}
