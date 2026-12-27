import { describe, expect, it } from 'vitest';
import {
  parseAndValidateBbox,
  validateBuildingGeometryForMethod,
} from '../src/common/validation/geojson';

describe('building geometry & bbox validation', () => {
  it('validates bbox bounds, ordering, and 0.02° span cap', () => {
    expect(parseAndValidateBbox('109.99,-7.01,110.00,-7.00').ok).toBe(true);
    expect(parseAndValidateBbox(undefined).ok).toBe(false);
    expect(parseAndValidateBbox('110.0,-7.0,109.9,-7.1').ok).toBe(false);
    expect(parseAndValidateBbox('110.0,-7.0,110.05,-6.99').ok).toBe(false);
    expect(parseAndValidateBbox('-181,-7.0,110.0,-6.99').ok).toBe(false);
  });

  it('enforces Point for MANUAL_MARKER and Polygon for MANUAL_POLYGON', () => {
    const point = { type: 'Point', coordinates: [110.0, -7.0] };
    const polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.001, -7.0],
          [110.001, -7.001],
          [110.0, -7.001],
          [110.0, -7.0],
        ],
      ],
    };

    expect(validateBuildingGeometryForMethod('MANUAL_MARKER', point).valid).toBe(true);
    expect(validateBuildingGeometryForMethod('MANUAL_MARKER', polygon).valid).toBe(false);
    expect(validateBuildingGeometryForMethod('MANUAL_POLYGON', polygon).valid).toBe(true);
    expect(validateBuildingGeometryForMethod('MANUAL_POLYGON', point).valid).toBe(false);
  });
});
