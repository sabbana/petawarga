import { describe, expect, it } from 'vitest';
import { validateAreaBoundaryGeoJson } from '../src/common/validation/geojson';

describe('validateAreaBoundaryGeoJson', () => {
  it('accepts valid WGS84 Polygon and MultiPolygon', () => {
    const polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.002, -7.0],
          [110.002, -7.002],
          [110.0, -7.002],
          [110.0, -7.0],
        ],
      ],
    };
    expect(validateAreaBoundaryGeoJson(polygon).valid).toBe(true);

    const multi = {
      type: 'MultiPolygon',
      coordinates: [polygon.coordinates],
    };
    expect(validateAreaBoundaryGeoJson(multi).valid).toBe(true);
  });

  it('rejects Point, unclosed ring, swapped/out-of-range coords, and non-finite numbers', () => {
    expect(
      validateAreaBoundaryGeoJson({ type: 'Point', coordinates: [110.0, -7.0] }).valid,
    ).toBe(false);

    // Unclosed ring
    expect(
      validateAreaBoundaryGeoJson({
        type: 'Polygon',
        coordinates: [
          [
            [110.0, -7.0],
            [110.002, -7.0],
            [110.002, -7.002],
            [110.0, -7.002],
          ],
        ],
      }).valid,
    ).toBe(false);

    // Swapped lat/lon (110 is outside [-90, 90])
    expect(
      validateAreaBoundaryGeoJson({
        type: 'Polygon',
        coordinates: [
          [
            [-7.0, 110.0],
            [-7.0, 110.002],
            [-7.002, 110.002],
            [-7.0, 110.0],
          ],
        ],
      }).valid,
    ).toBe(false);

    // Non-finite
    expect(
      validateAreaBoundaryGeoJson({
        type: 'Polygon',
        coordinates: [
          [
            [110.0, Number.NaN],
            [110.002, -7.0],
            [110.002, -7.002],
            [110.0, Number.NaN],
          ],
        ],
      }).valid,
    ).toBe(false);
  });

  it('rejects boundary exceeding 500 vertices', () => {
    const ring: Array<[number, number]> = [];
    for (let i = 0; i <= 501; i++) {
      const angle = (i / 501) * Math.PI * 2;
      ring.push([110.0 + Math.cos(angle) * 0.001, -7.0 + Math.sin(angle) * 0.001]);
    }
    ring[ring.length - 1] = [ring[0]![0], ring[0]![1]];

    const result = validateAreaBoundaryGeoJson({ type: 'Polygon', coordinates: [ring] });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('500');
  });
});
