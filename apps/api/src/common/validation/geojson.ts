import {
  AREA_MAX_VERTICES,
  BUILDING_MAX_VERTICES,
  type AreaBoundary,
  type BuildingGeometry,
  type GeoJsonLineString,
  type GeoJsonMultiPolygon,
  type GeoJsonPoint,
  type GeoJsonPolygon,
  type GeoJsonPosition,
  type IncidentGeometry,
  type MappingMethod,
  VIEWPORT_MAX_SPAN_DEG,
} from '@petawarga/contracts';

export interface GeometryValidationResult {
  valid: boolean;
  error?: string;
  vertexCount?: number;
}

function isValidPosition(pos: unknown): pos is GeoJsonPosition {
  if (!Array.isArray(pos) || pos.length < 2 || pos.length > 3) {
    return false;
  }
  const lon = pos[0];
  const lat = pos[1];
  if (typeof lon !== 'number' || typeof lat !== 'number') {
    return false;
  }
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return false;
  }
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    return false;
  }
  if (pos.length === 3 && (typeof pos[2] !== 'number' || !Number.isFinite(pos[2]))) {
    return false;
  }
  return true;
}

function validateLinearRing(ring: unknown): GeometryValidationResult {
  if (!Array.isArray(ring) || ring.length < 4) {
    return { valid: false, error: 'Polygon ring must contain at least 4 coordinates' };
  }
  for (const pos of ring) {
    if (!isValidPosition(pos)) {
      return {
        valid: false,
        error: 'Coordinates must be finite WGS84 [longitude, latitude] within [-180..180, -90..90]',
      };
    }
  }
  const first = ring[0] as GeoJsonPosition;
  const last = ring[ring.length - 1] as GeoJsonPosition;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return { valid: false, error: 'Polygon ring must be closed (first and last coordinate match)' };
  }
  return { valid: true, vertexCount: ring.length };
}

function validatePolygonCoordinates(rings: unknown): GeometryValidationResult {
  if (!Array.isArray(rings) || rings.length === 0) {
    return { valid: false, error: 'Polygon must have at least one linear ring' };
  }
  let totalVertices = 0;
  for (const ring of rings) {
    const result = validateLinearRing(ring);
    if (!result.valid) {
      return result;
    }
    totalVertices += result.vertexCount ?? 0;
  }
  return { valid: true, vertexCount: totalVertices };
}

/**
 * Validates GeoJSON Polygon or MultiPolygon for area boundaries (BR-03, BR-07, D23).
 * DB-side PostGIS ST_IsValid and ST_Area(::geography) provide final topological & area checks.
 */
export function validateAreaBoundaryGeoJson(
  input: unknown,
  maxVertices = AREA_MAX_VERTICES,
): GeometryValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { valid: false, error: 'Boundary must be a GeoJSON Polygon or MultiPolygon object' };
  }

  const candidate = input as Partial<GeoJsonPolygon | GeoJsonMultiPolygon>;
  if (candidate.type === 'Polygon') {
    const res = validatePolygonCoordinates(candidate.coordinates);
    if (!res.valid) {
      return res;
    }
    if ((res.vertexCount ?? 0) > maxVertices) {
      return {
        valid: false,
        error: `Boundary exceeds maximum allowed vertex count (${maxVertices})`,
      };
    }
    return res;
  }

  if (candidate.type === 'MultiPolygon') {
    if (!Array.isArray(candidate.coordinates) || candidate.coordinates.length === 0) {
      return { valid: false, error: 'MultiPolygon must contain at least one polygon' };
    }
    let totalVertices = 0;
    for (const poly of candidate.coordinates) {
      const res = validatePolygonCoordinates(poly);
      if (!res.valid) {
        return res;
      }
      totalVertices += res.vertexCount ?? 0;
    }
    if (totalVertices > maxVertices) {
      return {
        valid: false,
        error: `Boundary exceeds maximum allowed vertex count (${maxVertices})`,
      };
    }
    return { valid: true, vertexCount: totalVertices };
  }

  return { valid: false, error: 'Boundary type must be Polygon or MultiPolygon' };
}

export function stripAltitudeTo2D(boundary: AreaBoundary): AreaBoundary {
  const stripPos = (pos: GeoJsonPosition): GeoJsonPosition => [pos[0], pos[1]];
  if (boundary.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: boundary.coordinates.map((ring) => ring.map(stripPos)),
    };
  }
  return {
    type: 'MultiPolygon',
    coordinates: boundary.coordinates.map((poly) => poly.map((ring) => ring.map(stripPos))),
  };
}

export function stripBuildingGeometryTo2D(geometry: BuildingGeometry): BuildingGeometry {
  if (geometry.type === 'Point') {
    return {
      type: 'Point',
      coordinates: [geometry.coordinates[0], geometry.coordinates[1]],
    };
  }
  return stripAltitudeTo2D(geometry);
}

export function validatePointGeoJson(input: unknown): GeometryValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { valid: false, error: 'Geometry must be a GeoJSON Point object' };
  }
  const candidate = input as Partial<GeoJsonPoint>;
  if (candidate.type !== 'Point' || !isValidPosition(candidate.coordinates)) {
    return {
      valid: false,
      error: 'Point geometry must have finite WGS84 [longitude, latitude] coordinates',
    };
  }
  return { valid: true, vertexCount: 1 };
}

export function validateBuildingGeometryForMethod(
  mappingMethod: MappingMethod,
  geometry: unknown,
): GeometryValidationResult {
  if (mappingMethod === 'MANUAL_MARKER') {
    return validatePointGeoJson(geometry);
  }
  return validateAreaBoundaryGeoJson(geometry, BUILDING_MAX_VERTICES);
}

export function validateLineStringGeoJson(
  input: unknown,
  maxVertices = BUILDING_MAX_VERTICES,
): GeometryValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { valid: false, error: 'Geometry must be a GeoJSON LineString object' };
  }
  const candidate = input as Partial<GeoJsonLineString>;
  if (candidate.type !== 'LineString' || !Array.isArray(candidate.coordinates)) {
    return { valid: false, error: 'LineString geometry must include a coordinates array' };
  }
  if (candidate.coordinates.length < 2) {
    return { valid: false, error: 'LineString must contain at least 2 coordinates' };
  }
  if (candidate.coordinates.length > maxVertices) {
    return {
      valid: false,
      error: `LineString exceeds maximum allowed vertex count (${maxVertices})`,
    };
  }
  for (const pos of candidate.coordinates) {
    if (!isValidPosition(pos)) {
      return {
        valid: false,
        error: 'Coordinates must be finite WGS84 [longitude, latitude] within [-180..180, -90..90]',
      };
    }
  }
  return { valid: true, vertexCount: candidate.coordinates.length };
}

/**
 * Validates GeoJSON Point, Polygon, or LineString for Phase 4 incident reports (D36).
 */
export function validateIncidentGeometry(input: unknown): GeometryValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { valid: false, error: 'Geometry must be a GeoJSON Point, Polygon, or LineString' };
  }
  const type = (input as { type?: unknown }).type;
  if (type === 'Point') return validatePointGeoJson(input);
  if (type === 'LineString') return validateLineStringGeoJson(input, BUILDING_MAX_VERTICES);
  if (type === 'Polygon') return validateAreaBoundaryGeoJson(input, BUILDING_MAX_VERTICES);
  return { valid: false, error: 'Incident geometry type must be Point, Polygon, or LineString' };
}

export function stripIncidentGeometryTo2D(geometry: IncidentGeometry): IncidentGeometry {
  if (geometry.type === 'Point') {
    return { type: 'Point', coordinates: [geometry.coordinates[0], geometry.coordinates[1]] };
  }
  if (geometry.type === 'LineString') {
    return {
      type: 'LineString',
      coordinates: geometry.coordinates.map((pos) => [pos[0], pos[1]]),
    };
  }
  return stripAltitudeTo2D(geometry) as GeoJsonPolygon;
}

export interface ParsedBbox {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

export function parseAndValidateBbox(
  raw: string | undefined,
  maxSpanDeg = VIEWPORT_MAX_SPAN_DEG,
): { ok: true; bbox: ParsedBbox } | { ok: false; error: string } {
  if (!raw || raw.trim() === '') {
    return { ok: false, error: 'bbox query parameter is required (minLon,minLat,maxLon,maxLat)' };
  }
  const parts = raw.split(',').map((item) => item.trim());
  if (parts.length !== 4) {
    return { ok: false, error: 'bbox must contain 4 comma-separated numbers' };
  }
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) {
    return { ok: false, error: 'bbox coordinates must be finite numbers' };
  }
  const [minLon, minLat, maxLon, maxLat] = nums as [number, number, number, number];
  if (minLon < -180 || maxLon > 180 || minLat < -90 || maxLat > 90) {
    return { ok: false, error: 'bbox coordinates out of WGS84 bounds' };
  }
  if (minLon >= maxLon || minLat >= maxLat) {
    return { ok: false, error: 'bbox min values must be strictly less than max values' };
  }
  if (maxLon - minLon > maxSpanDeg || maxLat - minLat > maxSpanDeg) {
    return {
      ok: false,
      error: `bbox span exceeds maximum allowed ${maxSpanDeg}° per axis`,
    };
  }
  return { ok: true, bbox: { minLon, minLat, maxLon, maxLat } };
}
