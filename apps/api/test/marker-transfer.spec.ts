import { describe, expect, it } from 'vitest';
import {
  computeGeometryCentroid,
  haversineMeters,
  normalizeImportFeature,
  sanitizeFilenameSlug,
} from '../src/modules/marker-transfer/marker-transfer.service';

describe('marker-transfer helpers', () => {
  it('sanitizes export filename slugs', () => {
    expect(sanitizeFilenameSlug('RT 013 / RW 02!!')).toBe('rt-013-rw-02');
    expect(sanitizeFilenameSlug('   ')).toBe('workspace');
    expect(sanitizeFilenameSlug('a'.repeat(80))).toHaveLength(48);
  });

  it('computes accurate centroids for Point and closed Polygon', () => {
    expect(computeGeometryCentroid({ type: 'Point', coordinates: [110.1, -7.2] })).toEqual([
      110.1, -7.2,
    ]);
    const polyCentroid = computeGeometryCentroid({
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.01, -7.0],
          [110.01, -7.01],
          [110.0, -7.01],
          [110.0, -7.0],
        ],
      ],
    });
    expect(polyCentroid[0]).toBeCloseTo(110.005, 6);
    expect(polyCentroid[1]).toBeCloseTo(-7.005, 6);
  });

  it('computes haversine distance in meters', () => {
    expect(haversineMeters([110.0, -7.0], [110.0, -7.0])).toBeCloseTo(0, 5);
    // ~0.00001° lat ≈ 1.11 m
    expect(haversineMeters([110.0, -7.0], [110.0, -7.00001])).toBeGreaterThan(0.9);
    expect(haversineMeters([110.0, -7.0], [110.0, -7.00001])).toBeLessThan(1.5);
    // ~0.0001° lat ≈ 11.1 m
    expect(haversineMeters([110.0, -7.0], [110.0, -7.0001])).toBeGreaterThan(9);
  });

  it('normalizes valid features and re-anchors PROVIDER polygons to MANUAL_POLYGON', () => {
    const res = normalizeImportFeature({
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [110.0, -7.0],
            [110.0002, -7.0],
            [110.0002, -7.0002],
            [110.0, -7.0002],
            [110.0, -7.0],
          ],
        ],
      },
      properties: {
        classification: 'COMMERCIAL',
        mappingMethod: 'PROVIDER',
        label: '  Warung Sintetis  ',
        notes: 'should-be-ignored',
        profile: {
          categorySubtype: 'Kelontong',
          operationalStatus: 'ACTIVE',
          operatingHours: '08:00-20:00',
          contactLabel: '0800-SECRET-IGNORED',
          shortDescription: 'Toko contoh sintetis',
        },
      },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.candidate.mappingMethod).toBe('MANUAL_POLYGON');
    expect(res.candidate.label).toBe('Warung Sintetis');
    expect(res.candidate.profile).toEqual({
      categorySubtype: 'Kelontong',
      operationalStatus: 'ACTIVE',
      operatingHours: '08:00-20:00',
      shortDescription: 'Toko contoh sintetis',
    });
    expect('contactLabel' in (res.candidate.profile ?? {})).toBe(false);
  });

  it('strips profile from RESIDENTIAL features and rejects invalid inputs', () => {
    const residential = normalizeImportFeature({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [110.0, -7.0] },
      properties: {
        classification: 'RESIDENTIAL',
        profile: { categorySubtype: 'Ignored', operationalStatus: 'ACTIVE' },
      },
    });
    expect(residential.ok).toBe(true);
    if (residential.ok) {
      expect(residential.candidate.mappingMethod).toBe('MANUAL_MARKER');
      expect(residential.candidate.profile).toBeNull();
    }

    expect(
      normalizeImportFeature({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [[110, -7], [110.1, -7.1]] },
      }).ok,
    ).toBe(false);

    expect(
      normalizeImportFeature({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-7.0, 110.0] }, // swapped lat/lon
      }).ok,
    ).toBe(false);

    expect(
      normalizeImportFeature({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [110.0, -7.0] },
        properties: { classification: 'INVALID_TYPE' },
      }).ok,
    ).toBe(false);
  });
});
