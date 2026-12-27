import type { AreaBoundary, GeoJsonPosition } from '@petawarga/contracts';
import type { DiscoveredFootprint } from './discovery-provider.port';

export const OVERTURE_PROVIDER_NAME = 'overture-maps';
export const OVERTURE_ATTRIBUTION = 'Overture Maps Foundation (ODbL 1.0) — buildings';

/** `[minLon, minLat, maxLon, maxLat]` WGS84 bounding box. */
export type Bbox4 = [number, number, number, number];

export interface StacCollectionLink {
  rel?: string;
  href?: string;
  type?: string;
}

export interface StacBuildingCollection {
  license?: string;
  extent?: {
    spatial?: {
      bbox?: number[][];
    };
  };
  links?: StacCollectionLink[];
}

export interface ParquetColumnStats {
  min?: unknown;
  max?: unknown;
  min_value?: unknown;
  max_value?: unknown;
}

export interface ParquetColumnChunk {
  meta_data?: {
    path_in_schema?: string[];
    statistics?: ParquetColumnStats;
  };
}

export interface ParquetRowGroupLike {
  num_rows: number | bigint;
  columns: ParquetColumnChunk[];
}

export interface ParquetMetadataLike {
  row_groups: ParquetRowGroupLike[];
}

export interface OvertureRowLike {
  id?: unknown;
  version?: unknown;
  bbox?: {
    xmin?: unknown;
    ymin?: unknown;
    xmax?: unknown;
    ymax?: unknown;
  } | null;
  geometry?: unknown;
}

export interface OvertureCursorState {
  /** Next index inside the filtered candidate array returned for this boundary. */
  offset: number;
}

export function bboxIntersects(a: Bbox4, b: Bbox4): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

export function isValidBbox4(raw: unknown): raw is Bbox4 {
  if (!Array.isArray(raw) || raw.length < 4) return false;
  const [minX, minY, maxX, maxY] = raw;
  return (
    typeof minX === 'number' &&
    typeof minY === 'number' &&
    typeof maxX === 'number' &&
    typeof maxY === 'number' &&
    Number.isFinite(minX) &&
    Number.isFinite(minY) &&
    Number.isFinite(maxX) &&
    Number.isFinite(maxY) &&
    minX <= maxX &&
    minY <= maxY
  );
}

export function getBoundaryBbox(boundary: AreaBoundary): Bbox4 {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: GeoJsonPosition[]): void => {
    for (const pos of ring) {
      const lon = pos[0];
      const lat = pos[1];
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  };

  if (boundary.type === 'Polygon') {
    for (const ring of boundary.coordinates) visitRing(ring);
  } else {
    for (const poly of boundary.coordinates) {
      for (const ring of poly) visitRing(ring);
    }
  }

  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) {
    throw new Error('Boundary contains no finite WGS84 coordinates');
  }
  return [minLon, minLat, maxLon, maxLat];
}

export function assertHttpsUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Overture asset URL must use https://');
  }
  return parsed.toString();
}

/**
 * Resolves STAC building shard item links intersecting targetBbox.
 * Per Overture STAC v1.1 collections, extent.spatial.bbox[0] is global
 * and extent.spatial.bbox[i+1] aligns 1:1 with links.filter(rel === 'item')[i].
 */
export function findMatchingShardLinks(
  collection: StacBuildingCollection,
  targetBbox: Bbox4,
  maxShards: number,
): string[] {
  const bboxes = collection.extent?.spatial?.bbox ?? [];
  const itemLinks = (collection.links ?? []).filter(
    (link): link is { rel: string; href: string } =>
      link.rel === 'item' && typeof link.href === 'string' && link.href.length > 0,
  );

  // If bbox array aligns with (global + items), prune precisely.
  if (bboxes.length === itemLinks.length + 1) {
    const matched: string[] = [];
    for (let i = 0; i < itemLinks.length; i += 1) {
      const shardBbox = bboxes[i + 1];
      if (!isValidBbox4(shardBbox)) continue;
      if (bboxIntersects(shardBbox, targetBbox)) {
        if (matched.length >= maxShards) {
          throw new Error('Boundary spans too many Overture building shards');
        }
        matched.push(assertHttpsUrl(itemLinks[i]!.href));
      }
    }
    return matched;
  }

  // Fallback when STAC spatial extents do not match item link count.
  if (itemLinks.length > maxShards) {
    throw new Error('Cannot prune Overture STAC shards safely without aligned spatial extents');
  }
  return itemLinks.map((link) => assertHttpsUrl(link.href));
}

function readNumericStat(
  stats: ParquetColumnStats | undefined,
  bound: 'min' | 'max',
): number | null {
  if (!stats) return null;
  const preferred = bound === 'min' ? stats.min_value : stats.max_value;
  const fallback = bound === 'min' ? stats.min : stats.max;
  const raw = preferred ?? fallback;
  const value = typeof raw === 'number' ? raw : typeof raw === 'bigint' ? Number(raw) : NaN;
  return Number.isFinite(value) ? value : null;
}

export interface SelectedRowGroup {
  index: number;
  rowStart: number;
  rowEnd: number;
}

/**
 * Selects only Parquet row groups whose bbox column statistics intersect targetBbox.
 * Falls back to including a row group if any bbox statistic is missing.
 */
export function selectIntersectingRowGroups(
  metadata: ParquetMetadataLike,
  targetBbox: Bbox4,
): SelectedRowGroup[] {
  const selected: SelectedRowGroup[] = [];
  let rowStart = 0;

  for (let i = 0; i < metadata.row_groups.length; i += 1) {
    const rg = metadata.row_groups[i]!;
    const rowCount = Number(rg.num_rows);
    const rowEnd = rowStart + rowCount;

    const findStats = (path: string): ParquetColumnStats | undefined =>
      rg.columns.find((col) => col.meta_data?.path_in_schema?.join('.') === path)?.meta_data
        ?.statistics;

    const minX = readNumericStat(findStats('bbox.xmin'), 'min');
    const maxX = readNumericStat(findStats('bbox.xmax'), 'max');
    const minY = readNumericStat(findStats('bbox.ymin'), 'min');
    const maxY = readNumericStat(findStats('bbox.ymax'), 'max');

    const hasAllStats = minX !== null && maxX !== null && minY !== null && maxY !== null;
    if (!hasAllStats || bboxIntersects([minX, minY, maxX, maxY], targetBbox)) {
      selected.push({ index: i, rowStart, rowEnd });
    }

    rowStart = rowEnd;
  }

  return selected;
}

function normalizeRing(raw: unknown): GeoJsonPosition[] | null {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const ring: GeoJsonPosition[] = [];
  for (const pos of raw) {
    if (!Array.isArray(pos) || pos.length < 2) return null;
    const lon = pos[0];
    const lat = pos[1];
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      return null;
    }
    ring.push([lon, lat]);
  }
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  return ring;
}

export function normalizeOvertureGeometry(raw: unknown): AreaBoundary | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { type?: unknown; coordinates?: unknown };

  if (candidate.type === 'Polygon' && Array.isArray(candidate.coordinates)) {
    const rings: GeoJsonPosition[][] = [];
    for (const r of candidate.coordinates) {
      const normalized = normalizeRing(r);
      if (!normalized) return null;
      rings.push(normalized);
    }
    return rings.length > 0 ? { type: 'Polygon', coordinates: rings } : null;
  }

  if (candidate.type === 'MultiPolygon' && Array.isArray(candidate.coordinates)) {
    const polys: GeoJsonPosition[][][] = [];
    for (const poly of candidate.coordinates) {
      if (!Array.isArray(poly)) return null;
      const rings: GeoJsonPosition[][] = [];
      for (const r of poly) {
        const normalized = normalizeRing(r);
        if (!normalized) return null;
        rings.push(normalized);
      }
      if (rings.length === 0) return null;
      polys.push(rings);
    }
    return polys.length > 0 ? { type: 'MultiPolygon', coordinates: polys } : null;
  }

  return null;
}

export function parseOvertureRowToFootprint(
  row: OvertureRowLike,
  targetBbox: Bbox4,
  release: string,
): DiscoveredFootprint | null {
  if (typeof row.id !== 'string' || row.id.trim().length === 0) return null;

  const b = row.bbox;
  if (
    !b ||
    typeof b.xmin !== 'number' ||
    typeof b.ymin !== 'number' ||
    typeof b.xmax !== 'number' ||
    typeof b.ymax !== 'number' ||
    !Number.isFinite(b.xmin) ||
    !Number.isFinite(b.ymin) ||
    !Number.isFinite(b.xmax) ||
    !Number.isFinite(b.ymax)
  ) {
    return null;
  }
  if (!bboxIntersects([b.xmin, b.ymin, b.xmax, b.ymax], targetBbox)) {
    return null;
  }

  const geometry = normalizeOvertureGeometry(row.geometry);
  if (!geometry) return null;

  const rowVersion =
    typeof row.version === 'number' && Number.isFinite(row.version)
      ? `v${row.version}`
      : typeof row.version === 'bigint'
        ? `v${row.version.toString()}`
        : undefined;

  return {
    provider: OVERTURE_PROVIDER_NAME,
    externalId: row.id.trim(),
    geometry,
    sourceRevision: rowVersion ? `${release}:${rowVersion}` : release,
  };
}

export function encodeOvertureCursor(state: OvertureCursorState): string {
  return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
}

export function decodeOvertureCursor(cursor?: string): OvertureCursorState {
  if (!cursor) return { offset: 0 };
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      offset?: unknown;
    };
    if (
      typeof parsed.offset === 'number' &&
      Number.isInteger(parsed.offset) &&
      parsed.offset >= 0 &&
      parsed.offset <= 100_000
    ) {
      return { offset: parsed.offset };
    }
  } catch {
    // Fall through to safe rejection.
  }
  throw new Error('Invalid Overture discovery cursor');
}
