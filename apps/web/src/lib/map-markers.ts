import type {
  BuildingClassification,
  BuildingGeometry,
  BuildingState,
  RecognitionStatus,
} from '@petawarga/contracts';
import { MAP_STATUS_COLORS } from './design-tokens';

export type MarkerIconKey =
  | 'home'
  | 'store'
  | 'religious'
  | 'civic'
  | 'education'
  | 'storage'
  | 'other'
  | 'unknown';

export const DEFAULT_MAP_ZOOM = 16;
export const BUILDING_FOCUS_ZOOM = 19;

/**
 * Harmonious, color-blind-considerate hues for non-residential building classifications.
 * Residential buildings strictly use MAP_STATUS_COLORS recognition colors (BR-10).
 */
export const BUILDING_TYPE_COLORS: Record<Exclude<BuildingClassification, 'RESIDENTIAL'>, string> = {
  COMMERCIAL: '#C25E2A', // warm terracotta / rust
  RELIGIOUS: '#0F766E', // deep teal
  PUBLIC_FACILITY: '#6D5CAE', // muted indigo-violet
  EDUCATION: '#A16207', // warm ochre
  STORAGE: '#5B6B73', // cool slate-steel
  OTHER: '#64748B', // neutral slate
  UNKNOWN: MAP_STATUS_COLORS.unknown,
};

export interface MarkerStyleSpec {
  spriteKey: string;
  color: string;
  iconKey: MarkerIconKey;
}

export interface MarkerSpriteDefinition {
  id: string;
  svg: string;
  width: number;
  height: number;
}

const CLASSIFICATION_ICON_MAP: Record<BuildingClassification, MarkerIconKey> = {
  RESIDENTIAL: 'home',
  COMMERCIAL: 'store',
  RELIGIOUS: 'religious',
  PUBLIC_FACILITY: 'civic',
  EDUCATION: 'education',
  STORAGE: 'storage',
  OTHER: 'other',
  UNKNOWN: 'unknown',
};

// Minimalist Lucide-inspired 24x24 white stroke glyphs embedded cleanly inside map sprites.
const ICON_INNER_PATHS: Record<MarkerIconKey, string> = {
  home:
    '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6.5 10.5V19a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-8.5"/><path d="M10 20v-5h4v5"/>',
  store:
    '<path d="M4 9.5 5.6 5h12.8L20 9.5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0A2.67 2.67 0 0 0 20 9.5"/><path d="M5.5 12.2V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6.8"/><path d="M10 20v-4.5h4V20"/>',
  religious:
    '<path d="M12 3.5v2.2"/><path d="M7 11.5c0-2.9 2.3-5.2 5-5.8 2.7.6 5 2.9 5 5.8"/><path d="M5 12h14v7.5H5z"/><path d="M10 19.5V15a2 2 0 0 1 4 0v4.5"/>',
  civic:
    '<path d="M3.5 9.5 12 4l8.5 5.5z"/><path d="M6 10v7.5M10 10v7.5M14 10v7.5M18 10v7.5"/><path d="M3.5 19.5h17"/>',
  education:
    '<path d="m2.5 9.5 9.5-4.5 9.5 4.5L12 14z"/><path d="M6 11.2V16c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.8"/><path d="M21 9.5v5"/>',
  storage:
    '<path d="M3.5 9.8 12 4.5l8.5 5.3V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path d="M8 14h8M8 17h8M8 14v6M16 14v6"/>',
  other:
    '<path d="M12 4.5 19 8.5v7l-7 4-7-4v-7z"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  unknown:
    '<path d="M9.5 9.2a2.6 2.6 0 1 1 4.2 2c-.9.7-1.7 1.3-1.7 2.8"/><circle cx="12" cy="17.8" r="1.1" fill="currentColor" stroke="none"/>',
};

export function resolveMarkerStyle(input: {
  classification: BuildingClassification;
  state: BuildingState;
  recognition?: RecognitionStatus | null;
  isHome?: boolean;
}): MarkerStyleSpec {
  if (input.state === 'CANDIDATE') {
    return {
      spriteKey: 'candidate',
      color: MAP_STATUS_COLORS.candidate,
      iconKey: 'unknown',
    };
  }

  if (input.isHome) {
    return {
      spriteKey: 'own-home',
      color: MAP_STATUS_COLORS.ownHomeOverlay,
      iconKey: 'home',
    };
  }

  if (input.classification === 'RESIDENTIAL') {
    const rec = input.recognition ?? 'UNKNOWN';
    if (rec === 'KNOWN') {
      return { spriteKey: 'res-known', color: MAP_STATUS_COLORS.known, iconKey: 'home' };
    }
    if (rec === 'PARTIAL') {
      return { spriteKey: 'res-partial', color: MAP_STATUS_COLORS.partial, iconKey: 'home' };
    }
    return { spriteKey: 'res-unknown', color: MAP_STATUS_COLORS.unknown, iconKey: 'home' };
  }

  const key = input.classification.toLowerCase().replaceAll('_', '-');
  return {
    spriteKey: key,
    color: BUILDING_TYPE_COLORS[input.classification],
    iconKey: CLASSIFICATION_ICON_MAP[input.classification],
  };
}

/**
 * Generates a crisp teardrop map pin SVG (`viewBox 0 0 36 44`).
 * Render at 2x dimensions into MapLibre with `pixelRatio: 2`.
 */
export function buildPinSvg(
  color: string,
  iconKey: MarkerIconKey,
  options?: { selected?: boolean },
): string {
  const selected = Boolean(options?.selected);
  const strokeColor = selected ? MAP_STATUS_COLORS.selectedStroke : '#FFFFFF';
  const strokeWidth = selected ? '2.8' : '2.2';
  const teardropPath =
    'M18 3.2c-7.7 0-13.8 6-13.8 13.7 0 9.6 11.4 20.6 13.1 22.2a1.1 1.1 0 0 0 1.4 0c1.7-1.6 13.1-12.6 13.1-22.2C31.8 9.2 25.7 3.2 18 3.2Z';
  const ring = selected
    ? `<path d="${teardropPath}" fill="none" stroke="${MAP_STATUS_COLORS.selected}" stroke-width="5.6" stroke-linejoin="round" opacity="0.28"/>`
    : '';
  const iconMarkup = ICON_INNER_PATHS[iconKey];

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="88" viewBox="0 0 36 44">',
    '<ellipse cx="18" cy="41.2" rx="6.2" ry="1.8" fill="#172E26" opacity="0.22"/>',
    ring,
    `<path d="${teardropPath}" fill="${color}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>`,
    `<g transform="translate(9.6, 8.3) scale(0.7)" fill="none" stroke="#FFFFFF" color="#FFFFFF" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">${iconMarkup}</g>`,
    '</svg>',
  ].join('');
}

/**
 * Generates a crisp circular micro-badge SVG (`viewBox 0 0 28 28`) for polygon centroids.
 */
export function buildBadgeSvg(
  color: string,
  iconKey: MarkerIconKey,
  options?: { selected?: boolean },
): string {
  const selected = Boolean(options?.selected);
  const strokeColor = selected ? MAP_STATUS_COLORS.selectedStroke : '#FFFFFF';
  const strokeWidth = selected ? '2.8' : '2';
  const iconMarkup = ICON_INNER_PATHS[iconKey];

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 28 28">',
    '<circle cx="14" cy="14.9" r="11.2" fill="#172E26" opacity="0.18"/>',
    `<circle cx="14" cy="14" r="11.2" fill="${color}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>`,
    `<g transform="translate(6.8, 6.8) scale(0.6)" fill="none" stroke="#FFFFFF" color="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconMarkup}</g>`,
    '</svg>',
  ].join('');
}

export function getAllMarkerSpriteDefinitions(): MarkerSpriteDefinition[] {
  const specs: MarkerStyleSpec[] = [
    resolveMarkerStyle({ classification: 'UNKNOWN', state: 'CANDIDATE' }),
    resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', isHome: true }),
    resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'KNOWN' }),
    resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'PARTIAL' }),
    resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'UNKNOWN' }),
    resolveMarkerStyle({ classification: 'COMMERCIAL', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'RELIGIOUS', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'PUBLIC_FACILITY', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'EDUCATION', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'STORAGE', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'OTHER', state: 'REGISTERED' }),
    resolveMarkerStyle({ classification: 'UNKNOWN', state: 'REGISTERED' }),
  ];

  const seen = new Set<string>();
  const defs: MarkerSpriteDefinition[] = [];

  for (const spec of specs) {
    if (seen.has(spec.spriteKey)) continue;
    seen.add(spec.spriteKey);

    defs.push(
      {
        id: `pw-pin-${spec.spriteKey}`,
        svg: buildPinSvg(spec.color, spec.iconKey, { selected: false }),
        width: 72,
        height: 88,
      },
      {
        id: `pw-pin-${spec.spriteKey}-selected`,
        svg: buildPinSvg(spec.color, spec.iconKey, { selected: true }),
        width: 72,
        height: 88,
      },
      {
        id: `pw-badge-${spec.spriteKey}`,
        svg: buildBadgeSvg(spec.color, spec.iconKey, { selected: false }),
        width: 56,
        height: 56,
      },
      {
        id: `pw-badge-${spec.spriteKey}-selected`,
        svg: buildBadgeSvg(spec.color, spec.iconKey, { selected: true }),
        width: 56,
        height: 56,
      },
    );
  }

  return defs;
}

/**
 * Computes a fast bounding-box center point for Polygon or MultiPolygon geometries.
 */
export function getPolygonCenter(geometry: BuildingGeometry): [number, number] | null {
  if (geometry.type === 'Point') {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: number[][]): void => {
    for (const pos of ring) {
      const lon = pos[0];
      const lat = pos[1];
      if (typeof lon !== 'number' || typeof lat !== 'number') continue;
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  };

  if (geometry.type === 'Polygon') {
    const outer = geometry.coordinates[0];
    if (outer) visitRing(outer);
  } else {
    for (const poly of geometry.coordinates) {
      const outer = poly[0];
      if (outer) visitRing(outer);
    }
  }

  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null;
  return [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
}
