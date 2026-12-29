import type {
  ApiEnvelope,
  GeoJsonPosition,
  PublicIncidentItemDto,
  PublicIncidentMapDto,
} from '@petawarga/contracts';
import {
  formatIncidentCategory,
  formatIncidentSeverity,
  INCIDENT_SEVERITY_COLORS,
} from './incident-labels';

const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

// 600x315 (1.905:1) hits Meta/WhatsApp's large-card threshold while keeping PNG size compact (<300-400 KB).
export const OG_IMAGE_WIDTH = 600;
export const OG_IMAGE_HEIGHT = 315;
// Keep map focal point slightly above center so the bottom incident card never overlaps markers.
const OG_MAP_CENTER_Y = 116;
const TILE_PX = 256; // Esri World Street Map tiles are 256x256 px natively

export interface IncidentOgCopy {
  title: string;
  description: string;
  headline: string;
  badgeText: string;
  badgeColor: string;
  subline: string;
  locationLabel: string;
  countLabel: string;
}

export interface ProjectedPoint {
  x: number;
  y: number;
}

export interface ProjectedIncidentOverlay {
  kind: 'Point' | 'Polygon' | 'LineString';
  color: string;
  points: ProjectedPoint[];
  center: ProjectedPoint;
}

export interface TileSpec {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
  url: string;
}

export interface IncidentOgMapLayout {
  zoom: number;
  centerLon: number;
  centerLat: number;
  tiles: TileSpec[];
  overlays: ProjectedIncidentOverlay[];
}

function getServerApiBaseUrl(): string {
  return (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4001').replace(/\/+$/, '');
}

/**
 * Server-side anonymous fetch for /incidents/[token] dynamic OpenGraph metadata & thumbnail (D37).
 * Returns null on invalid, expired, revoked, or unreachable tokens so callers fall back safely.
 */
export async function fetchPublicIncidentMapServer(
  token: string,
): Promise<PublicIncidentMapDto | null> {
  if (!OPAQUE_TOKEN_PATTERN.test(token)) {
    return null;
  }
  try {
    const url = `${getServerApiBaseUrl()}/api/v1/public/incidents/${encodeURIComponent(token)}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiEnvelope<PublicIncidentMapDto>;
    return json?.response_output?.detail ?? null;
  } catch {
    return null;
  }
}

export function buildIncidentOgCopy(data: PublicIncidentMapDto | null): IncidentOgCopy {
  if (!data) {
    return {
      title: 'PetaWarga — Peta Kejadian & Kondisi Lingkungan',
      description: 'Informasi kejadian dan kondisi darurat terverifikasi dari warga setempat.',
      headline: 'Peta Kejadian & Kondisi Lingkungan',
      badgeText: 'PETAWARGA',
      badgeColor: '#176448',
      subline: 'Buka tautan untuk melihat kondisi terkini yang dibagikan.',
      locationLabel: 'PetaWarga',
      countLabel: '',
    };
  }

  const locationLabel = data.areaName
    ? `${data.areaName} · ${data.workspaceName}`
    : data.workspaceName;

  if (data.items.length === 0) {
    return {
      title: `Peta Kejadian — ${locationLabel} | PetaWarga`,
      description: `Belum ada laporan kejadian aktif terverifikasi di ${locationLabel}.`,
      headline: `Tidak ada kejadian aktif saat ini`,
      badgeText: 'KONDISI AMAN',
      badgeColor: '#176448',
      subline: `Peta kejadian terverifikasi untuk ${locationLabel}.`,
      locationLabel,
      countLabel: '0 kejadian aktif',
    };
  }

  const primary = data.items[0]!;
  const catLabel = formatIncidentCategory(primary.category, 'id');
  const sevLabel = formatIncidentSeverity(primary.severity, 'id');
  const depthSuffix = primary.waterDepthCm ? ` (±${primary.waterDepthCm} cm)` : '';
  const badgeColor = INCIDENT_SEVERITY_COLORS[primary.severity];

  if (data.items.length === 1) {
    const headline = `${primary.title}${depthSuffix}`;
    const title = `⚠️ ${catLabel}: ${headline} — ${locationLabel}`;
    const descParts = [
      `Tingkat ${sevLabel.toLowerCase()}`,
      primary.description?.trim(),
      `Terverifikasi di ${locationLabel}`,
    ].filter(Boolean);

    return {
      title,
      description: descParts.join(' · ').slice(0, 200),
      headline,
      badgeText: `${sevLabel.toUpperCase()} · ${catLabel.toUpperCase()}`,
      badgeColor,
      subline: primary.description?.trim() || `Kejadian terverifikasi di ${locationLabel}.`,
      locationLabel,
      countLabel: '1 kejadian aktif',
    };
  }

  const extraCount = data.items.length - 1;
  const headline = `${primary.title}${depthSuffix}`;
  const title = `⚠️ ${data.items.length} Kejadian Aktif: ${headline} (+${extraCount} lainnya) — ${locationLabel}`;
  const categorySummary = [...new Set(data.items.map((i) => formatIncidentCategory(i.category, 'id')))]
    .slice(0, 3)
    .join(', ');

  return {
    title,
    description: `${data.items.length} kejadian terverifikasi (${categorySummary}) di ${locationLabel}. Buka peta interaktif untuk lokasi & rute alternatif.`,
    headline: `${headline} (+${extraCount} lainnya)`,
    badgeText: `${data.items.length} KEJADIAN AKTIF · ${sevLabel.toUpperCase()}`,
    badgeColor,
    subline: `${categorySummary} · Terverifikasi di ${locationLabel}`,
    locationLabel,
    countLabel: `${data.items.length} kejadian aktif`,
  };
}

export function lonLatToWorldPx(lon: number, lat: number, zoom: number): ProjectedPoint {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const worldSize = TILE_PX * Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * worldSize;
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

function collectPositions(items: PublicIncidentItemDto[]): GeoJsonPosition[] {
  const out: GeoJsonPosition[] = [];
  for (const item of items) {
    if (item.geometry.type === 'Point') {
      out.push(item.geometry.coordinates);
    } else if (item.geometry.type === 'LineString') {
      out.push(...item.geometry.coordinates);
    } else {
      out.push(...(item.geometry.coordinates[0] ?? []));
    }
  }
  return out;
}

export function computeIncidentOgMapLayout(items: PublicIncidentItemDto[]): IncidentOgMapLayout {
  const positions = collectPositions(items);
  if (positions.length === 0) {
    return {
      zoom: 14,
      centerLon: 110.0,
      centerLat: -7.0,
      tiles: [],
      overlays: [],
    };
  }

  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of positions) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const centerLon = (minLon + maxLon) / 2;
  const centerLat = (minLat + maxLat) / 2;

  // Pick the sharpest zoom (12..16 at 256px tiles) where all incidents fit nicely above the bottom card.
  let zoom = 16;
  if (minLon !== maxLon || minLat !== maxLat) {
    for (let z = 16; z >= 12; z -= 1) {
      const nw = lonLatToWorldPx(minLon, maxLat, z);
      const se = lonLatToWorldPx(maxLon, minLat, z);
      const spanX = Math.abs(se.x - nw.x);
      const spanY = Math.abs(se.y - nw.y);
      if (spanX <= 460 && spanY <= 150) {
        zoom = z;
        break;
      }
      zoom = z;
    }
  }

  const centerWorld = lonLatToWorldPx(centerLon, centerLat, zoom);
  const originX = centerWorld.x - OG_IMAGE_WIDTH / 2;
  const originY = centerWorld.y - OG_MAP_CENTER_Y;

  const maxTileIdx = Math.pow(2, zoom) - 1;
  const txMin = Math.floor(originX / TILE_PX);
  const txMax = Math.floor((originX + OG_IMAGE_WIDTH) / TILE_PX);
  const tyMin = Math.max(0, Math.floor(originY / TILE_PX));
  const tyMax = Math.min(maxTileIdx, Math.floor((originY + OG_IMAGE_HEIGHT) / TILE_PX));

  const tiles: TileSpec[] = [];
  const totalTilesPerAxis = Math.pow(2, zoom);
  for (let ty = tyMin; ty <= tyMax; ty += 1) {
    for (let tx = txMin; tx <= txMax; tx += 1) {
      const wrappedX = ((tx % totalTilesPerAxis) + totalTilesPerAxis) % totalTilesPerAxis;
      tiles.push({
        z: zoom,
        x: wrappedX,
        y: ty,
        left: Math.round(tx * TILE_PX - originX),
        top: Math.round(ty * TILE_PX - originY),
        // ArcGIS REST MapServer tile path order is /{z}/{y}/{x}.
        url: `https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
      });
    }
  }

  const project = (pos: GeoJsonPosition): ProjectedPoint => {
    const w = lonLatToWorldPx(pos[0], pos[1], zoom);
    return {
      x: Math.round((w.x - originX) * 10) / 10,
      y: Math.round((w.y - originY) * 10) / 10,
    };
  };

  const overlays: ProjectedIncidentOverlay[] = items.map((item) => {
    const color = INCIDENT_SEVERITY_COLORS[item.severity];
    const center = project(item.center);
    if (item.geometry.type === 'Point') {
      return { kind: 'Point', color, points: [project(item.geometry.coordinates)], center };
    }
    if (item.geometry.type === 'LineString') {
      return {
        kind: 'LineString',
        color,
        points: item.geometry.coordinates.map(project),
        center,
      };
    }
    return {
      kind: 'Polygon',
      color,
      points: (item.geometry.coordinates[0] ?? []).map(project),
      center,
    };
  });

  return { zoom, centerLon, centerLat, tiles, overlays };
}

export async function fetchTileImages(
  tiles: TileSpec[],
): Promise<Array<{ left: number; top: number; dataUri: string }>> {
  if (tiles.length === 0 || tiles.length > 30) return [];

  const settled = await Promise.allSettled(
    tiles.map(async (tile) => {
      const res = await fetch(tile.url, {
        headers: {
          'User-Agent': 'PetaWarga-OG-Preview/1.0',
          Accept: 'image/jpeg,image/png,*/*',
        },
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) return null;
      const rawMime = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
      const mime = rawMime.startsWith('image/') ? rawMime : 'image/jpeg';
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) return null;
      return {
        left: tile.left,
        top: tile.top,
        dataUri: `data:${mime};base64,${buf.toString('base64')}`,
      };
    }),
  );

  const loaded: Array<{ left: number; top: number; dataUri: string }> = [];
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value) {
      loaded.push(item.value);
    }
  }
  return loaded;
}
