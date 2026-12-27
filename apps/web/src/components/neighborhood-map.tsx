'use client';

import type { BuildingGeometry, BuildingViewportItemDto } from '@petawarga/contracts';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { TerraDraw, TerraDrawPointMode, TerraDrawPolygonMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { BasemapProviderConfig } from '@/lib/map-providers';

export type DrawToolMode = 'select' | 'polygon' | 'point';

interface NeighborhoodMapProps {
  basemap: BasemapProviderConfig;
  buildings: BuildingViewportItemDto[];
  drawMode: DrawToolMode;
  selectedBuildingId: string | null;
  onViewportChange: (bbox: string) => void;
  onSelectBuilding: (buildingId: string) => void;
  onGeometryCreated: (geometry: BuildingGeometry, method: 'MANUAL_POLYGON' | 'MANUAL_MARKER') => void;
  onWebGlUnavailable: () => void;
}

const BUILDINGS_SOURCE_ID = 'pw-buildings-source';
// Neutral synthetic default center (non-residential public/synthetic reference point).
const DEFAULT_CENTER: [number, number] = [110.0, -7.0];
const DEFAULT_ZOOM = 16;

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
    features: buildings.map((item) => ({
      type: 'Feature',
      id: item.buildingId,
      properties: {
        buildingId: item.buildingId,
        state: item.state,
        classification: item.classification,
        selected: item.buildingId === selectedId,
      },
      geometry: item.geometry as unknown as GeoJSON.Geometry,
    })),
  };
}

function clampBboxToMaxSpan(west: number, south: number, east: number, north: number): string {
  const maxSpan = 0.019;
  const centerLon = (west + east) / 2;
  const centerLat = (south + north) / 2;
  const spanLon = Math.min(east - west, maxSpan);
  const spanLat = Math.min(north - south, maxSpan);
  const w = Math.max(-180, centerLon - spanLon / 2);
  const e = Math.min(180, centerLon + spanLon / 2);
  const s = Math.max(-90, centerLat - spanLat / 2);
  const n = Math.min(90, centerLat + spanLat / 2);
  return `${w.toFixed(6)},${s.toFixed(6)},${e.toFixed(6)},${n.toFixed(6)}`;
}

export default function NeighborhoodMap({
  basemap,
  buildings,
  drawMode,
  selectedBuildingId,
  onViewportChange,
  onSelectBuilding,
  onGeometryCreated,
  onWebGlUnavailable,
}: NeighborhoodMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const onViewportRef = useRef(onViewportChange);
  const onSelectRef = useRef(onSelectBuilding);
  const onCreatedRef = useRef(onGeometryCreated);
  const onWebGlUnavailableRef = useRef(onWebGlUnavailable);
  onViewportRef.current = onViewportChange;
  onSelectRef.current = onSelectBuilding;
  onCreatedRef.current = onGeometryCreated;
  onWebGlUnavailableRef.current = onWebGlUnavailable;

  const buildingsRef = useRef(buildings);
  const selectedIdRef = useRef(selectedBuildingId);
  buildingsRef.current = buildings;
  selectedIdRef.current = selectedBuildingId;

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

      // MapLibre GL v6 loads maplibre-gl-worker.mjs via import.meta.url, which breaks under Turbopack.
      maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');

      const map = new maplibre.Map({
        container: containerRef.current,
        style: basemap.styleUrl,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        attributionControl: false,
      });
      mapRef.current = map;

      const emitBounds = (): void => {
        const b = map.getBounds();
        onViewportRef.current(
          clampBboxToMaxSpan(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()),
        );
      };

      const syncLayers = (): void => {
        if (!map.getSource(BUILDINGS_SOURCE_ID)) {
          map.addSource(BUILDINGS_SOURCE_ID, {
            type: 'geojson',
            data: toFeatureCollection(buildingsRef.current, selectedIdRef.current),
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
                '#15803d',
                ['==', ['get', 'state'], 'CANDIDATE'],
                '#94a3b8',
                '#64748b',
              ],
              'fill-opacity': [
                'case',
                ['get', 'selected'],
                0.35,
                ['==', ['get', 'state'], 'CANDIDATE'],
                0.08,
                0.22,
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
                '#14532d',
                ['==', ['get', 'state'], 'CANDIDATE'],
                '#475569',
                '#334155',
              ],
              'line-width': ['case', ['get', 'selected'], 3, 1.5],
              'line-dasharray': [2, 1],
            },
          });
        }
        if (!map.getLayer('pw-buildings-point')) {
          map.addLayer({
            id: 'pw-buildings-point',
            type: 'circle',
            source: BUILDINGS_SOURCE_ID,
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-radius': ['case', ['get', 'selected'], 9, 6],
              'circle-color': ['case', ['get', 'selected'], '#15803d', '#475569'],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
            },
          });
        }
      };

      map.on('load', () => {
        if (cancelled) return;
        syncLayers();

        const draw = new TerraDraw({
          adapter: new TerraDrawMapLibreGLAdapter({ map }),
          modes: [
            new TerraDrawSelectMode({ flags: {} }),
            new TerraDrawPolygonMode(),
            new TerraDrawPointMode(),
          ],
        });
        draw.start();
        draw.on('finish', (id) => {
          const snapshot = draw.getSnapshot();
          const feature = snapshot.find((item) => item.id === id);
          if (!feature) return;
          if (feature.geometry.type === 'Polygon') {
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

      map.on('moveend', () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(emitBounds, 300);
      });

      for (const layerId of ['pw-buildings-fill', 'pw-buildings-point']) {
        map.on('click', layerId, (e) => {
          const feat = e.features?.[0];
          const bid = feat?.properties?.buildingId;
          if (typeof bid === 'string') {
            onSelectRef.current(bid);
          }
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
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [basemap.styleUrl]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const source = mapRef.current.getSource(BUILDINGS_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(toFeatureCollection(buildings, selectedBuildingId));
  }, [buildings, mapReady, selectedBuildingId]);

  useEffect(() => {
    if (!mapReady || !drawRef.current) return;
    try {
      drawRef.current.setMode(drawMode);
    } catch {
      // Ignore if Terra Draw is transitioning states.
    }
  }, [drawMode, mapReady]);

  return (
    <div className="relative h-[60vh] min-h-[360px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-full w-full" aria-label="Peta interaktif lingkungan" />
      <div className="pointer-events-none absolute right-2 bottom-2 max-w-[90%] rounded bg-white/90 px-2 py-1 text-[11px] text-slate-700 shadow-sm">
        {basemap.attribution}
      </div>
    </div>
  );
}
