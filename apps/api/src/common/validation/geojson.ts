import {
  AREA_MAX_VERTICES,
  type AreaBoundary,
  type GeoJsonMultiPolygon,
  type GeoJsonPolygon,
  type GeoJsonPosition,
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
