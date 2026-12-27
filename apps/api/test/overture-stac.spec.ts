import type { AreaBoundary } from '@petawarga/contracts';
import { describe, expect, it } from 'vitest';
import {
  assertHttpsUrl,
  bboxIntersects,
  decodeOvertureCursor,
  encodeOvertureCursor,
  findMatchingShardLinks,
  getBoundaryBbox,
  normalizeOvertureGeometry,
  OVERTURE_PROVIDER_NAME,
  parseOvertureRowToFootprint,
  selectIntersectingRowGroups,
} from '../src/modules/discovery/overture-stac';

const SYNTH_BOUNDARY: AreaBoundary = {
  type: 'Polygon',
  coordinates: [
    [
      [106.825, -6.178],
      [106.829, -6.178],
      [106.829, -6.172],
      [106.825, -6.172],
      [106.825, -6.178],
    ],
  ],
};

describe('overture-stac helpers', () => {
  it('computes boundary bbox and detects intersections', () => {
    const bbox = getBoundaryBbox(SYNTH_BOUNDARY);
    expect(bbox).toEqual([106.825, -6.178, 106.829, -6.172]);
    expect(bboxIntersects(bbox, [106.826, -6.175, 106.827, -6.174])).toBe(true);
    expect(bboxIntersects(bbox, [107.0, -6.0, 107.1, -5.9])).toBe(false);
  });

  it('prunes STAC building shard links accurately and allows exact maxShards', () => {
    const collection = {
      extent: {
        spatial: {
          bbox: [
            [-180, -85, 180, 85],
            [100, -10, 105, -5],
            [106, -7, 110, -3],
            [106.5, -6.5, 107, -6],
          ],
        },
      },
      links: [
        { rel: 'self', href: 'https://stac.overturemaps.org/self.json' },
        { rel: 'item', href: 'https://stac.overturemaps.org/s0.json' },
        { rel: 'item', href: 'https://stac.overturemaps.org/s1.json' },
        { rel: 'item', href: 'https://stac.overturemaps.org/s2.json' },
      ],
    };

    const hits = findMatchingShardLinks(collection, [106.825, -6.178, 106.829, -6.172], 2);
    expect(hits).toEqual([
      'https://stac.overturemaps.org/s1.json',
      'https://stac.overturemaps.org/s2.json',
    ]);
    expect(() =>
      findMatchingShardLinks(collection, [106.825, -6.178, 106.829, -6.172], 1),
    ).toThrow(/too many/i);
  });

  it('rejects non-HTTPS asset URLs', () => {
    expect(() => assertHttpsUrl('http://insecure.example.test/a.parquet')).toThrow(/https/i);
    expect(assertHttpsUrl('https://overturemaps.example.test/a.parquet')).toBe(
      'https://overturemaps.example.test/a.parquet',
    );
  });

  it('prunes Parquet row groups using bbox column stats with safe fallback when missing', () => {
    const metadata = {
      row_groups: [
        {
          num_rows: 100n,
          columns: [
            { meta_data: { path_in_schema: ['bbox', 'xmin'], statistics: { min_value: 100 } } },
            { meta_data: { path_in_schema: ['bbox', 'xmax'], statistics: { max_value: 101 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymin'], statistics: { min_value: -7 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymax'], statistics: { max_value: -6 } } },
          ],
        },
        {
          num_rows: 50n,
          columns: [
            { meta_data: { path_in_schema: ['bbox', 'xmin'], statistics: { min: 106.8 } } },
            { meta_data: { path_in_schema: ['bbox', 'xmax'], statistics: { max: 106.9 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymin'], statistics: { min: -6.2 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymax'], statistics: { max: -6.1 } } },
          ],
        },
        {
          num_rows: 25n,
          columns: [],
        },
      ],
    };

    expect(selectIntersectingRowGroups(metadata, [106.825, -6.178, 106.829, -6.172])).toEqual([
      { index: 1, rowStart: 100, rowEnd: 150 },
      { index: 2, rowStart: 150, rowEnd: 175 },
    ]);
  });

  it('normalizes 3D Polygon and rejects invalid geometries', () => {
    const poly = normalizeOvertureGeometry({
      type: 'Polygon',
      coordinates: [
        [
          [106.826, -6.175, 12],
          [106.827, -6.175, 12],
          [106.827, -6.174, 12],
          [106.826, -6.174, 12],
        ],
      ],
    });
    expect(poly).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [106.826, -6.175],
          [106.827, -6.175],
          [106.827, -6.174],
          [106.826, -6.174],
          [106.826, -6.175],
        ],
      ],
    });
    expect(normalizeOvertureGeometry({ type: 'Point', coordinates: [106.8, -6.1] })).toBeNull();
    expect(
      normalizeOvertureGeometry({
        type: 'Polygon',
        coordinates: [
          [
            [200, -6.1],
            [201, -6.1],
            [201, -6.2],
            [200, -6.1],
          ],
        ],
      }),
    ).toBeNull();
  });

  it('parses valid Overture rows and skips out-of-bbox rows', () => {
    const target: [number, number, number, number] = [106.825, -6.178, 106.829, -6.172];
    const hit = parseOvertureRowToFootprint(
      {
        id: 'synth-ov-001',
        version: 2,
        bbox: { xmin: 106.826, ymin: -6.176, xmax: 106.827, ymax: -6.175 },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [106.826, -6.176],
              [106.827, -6.176],
              [106.827, -6.175],
              [106.826, -6.175],
              [106.826, -6.176],
            ],
          ],
        },
      },
      target,
      '2026-12-16.0',
    );
    expect(hit?.provider).toBe(OVERTURE_PROVIDER_NAME);
    expect(hit?.externalId).toBe('synth-ov-001');
    expect(hit?.sourceRevision).toBe('2026-12-16.0:v2');

    const miss = parseOvertureRowToFootprint(
      {
        id: 'synth-ov-002',
        bbox: { xmin: 110, ymin: -7, xmax: 110.01, ymax: -6.99 },
        geometry: SYNTH_BOUNDARY,
      },
      target,
      '2026-12-16.0',
    );
    expect(miss).toBeNull();
  });

  it('round-trips pagination cursor and rejects invalid cursors', () => {
    const encoded = encodeOvertureCursor({ offset: 50 });
    expect(decodeOvertureCursor(encoded)).toEqual({ offset: 50 });
    expect(decodeOvertureCursor(undefined)).toEqual({ offset: 0 });
    expect(() => decodeOvertureCursor('not-valid-base64-json')).toThrow(/cursor/i);
  });
});
