import { INCIDENT_DEFAULT_TTL_HOURS } from '@petawarga/contracts';
import { describe, expect, it } from 'vitest';
import {
  stripIncidentGeometryTo2D,
  validateIncidentGeometry,
  validateLineStringGeoJson,
} from '../src/common/validation/geojson';
import {
  generateIncidentShareToken,
  hashIncidentShareToken,
} from '../src/modules/incidents/incidents.service';

describe('Phase 4 Incidents geometry, TTL & token helpers (PW-18 / PW-19)', () => {
  it('accepts valid Point, Polygon, and LineString geometries', () => {
    expect(
      validateIncidentGeometry({ type: 'Point', coordinates: [110.001, -7.002] }),
    ).toEqual({ valid: true, vertexCount: 1 });

    expect(
      validateIncidentGeometry({
        type: 'LineString',
        coordinates: [
          [110.001, -7.002],
          [110.002, -7.0025],
          [110.003, -7.003],
        ],
      }),
    ).toEqual({ valid: true, vertexCount: 3 });

    expect(
      validateIncidentGeometry({
        type: 'Polygon',
        coordinates: [
          [
            [110.001, -7.001],
            [110.002, -7.001],
            [110.002, -7.002],
            [110.001, -7.002],
            [110.001, -7.001],
          ],
        ],
      }),
    ).toEqual({ valid: true, vertexCount: 5 });
  });

  it('rejects degenerate LineString, out-of-range coordinates, and unsupported geometry types', () => {
    expect(
      validateLineStringGeoJson({ type: 'LineString', coordinates: [[110.0, -7.0]] }).valid,
    ).toBe(false);
    expect(
      validateLineStringGeoJson({
        type: 'LineString',
        coordinates: [
          [200, -7.0],
          [110.0, -7.0],
        ],
      }).valid,
    ).toBe(false);
    expect(validateIncidentGeometry({ type: 'MultiPoint', coordinates: [[110, -7]] }).valid).toBe(
      false,
    );
  });

  it('strips 3D altitude values to strict 2D coordinates', () => {
    expect(
      stripIncidentGeometryTo2D({
        type: 'LineString',
        coordinates: [
          [110.001, -7.002, 55] as unknown as [number, number],
          [110.002, -7.003, 60] as unknown as [number, number],
        ],
      }),
    ).toEqual({
      type: 'LineString',
      coordinates: [
        [110.001, -7.002],
        [110.002, -7.003],
      ],
    });
  });

  it('matches D36 category default TTL hours', () => {
    expect(INCIDENT_DEFAULT_TTL_HOURS.FIRE).toBe(24);
    expect(INCIDENT_DEFAULT_TTL_HOURS.FLOOD).toBe(48);
    expect(INCIDENT_DEFAULT_TTL_HOURS.FALLEN_TREE).toBe(72);
    expect(INCIDENT_DEFAULT_TTL_HOURS.ROAD_BLOCKED).toBe(72);
    expect(INCIDENT_DEFAULT_TTL_HOURS.LANDSLIDE).toBe(168);
    expect(INCIDENT_DEFAULT_TTL_HOURS.BRIDGE_COLLAPSE).toBe(720);
    expect(INCIDENT_DEFAULT_TTL_HOURS.OTHER).toBe(72);
  });

  it('generates 256-bit opaque share tokens and deterministic SHA-256 hashes', () => {
    const tokenA = generateIncidentShareToken();
    const tokenB = generateIncidentShareToken();
    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(40);
    const hash = hashIncidentShareToken(tokenA);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(tokenA);
  });
});
