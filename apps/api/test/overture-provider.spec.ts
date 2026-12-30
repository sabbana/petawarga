import type { AreaBoundary } from '@petawarga/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../src/common/config/env';
import {
  OVERTURE_PAGE_SIZE,
  OvertureDiscoveryProvider,
  type OvertureParquetReader,
} from '../src/modules/discovery/overture-discovery.provider';
import type { OvertureRowLike } from '../src/modules/discovery/overture-stac';

const BASE_CONFIG: AppConfig = {
  nodeEnv: 'test',
  apiPort: 4001,
  databaseUrl: 'postgresql://petawarga:test@127.0.0.1:5432/test',
  databaseDirectUrl: 'postgresql://petawarga:test@127.0.0.1:5432/test',
  dbConnectTimeoutMs: 5000,
  dbStatementTimeoutMs: 5000,
  corsOrigin: 'http://localhost:4000',
  appPublicUrl: 'http://localhost:4000',
  logLevel: 'silent',
  photoStorageBackend: 'local',
  photoStorageDir: undefined,
  mailProvider: 'noop',
  resendApiKey: undefined,
  smtpHost: undefined,
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: undefined,
  smtpPass: undefined,
  mailFrom: 'PetaWarga <no-reply@example.test>',
  telegramBotToken: undefined,
  googleClientId: undefined,
  googleClientSecret: undefined,
  googleRedirectUri: 'http://localhost:4000/api/v1/auth/google/callback',
  discoveryProvider: 'overture',
  overtureStacCatalogUrl: 'https://stac.overturemaps.org/catalog.json',
  overtureRelease: undefined,
  overtureMaxShards: 4,
  overtureFetchTimeoutMs: 5000,
};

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

function makeRow(index: number): OvertureRowLike {
  const offset = (index % 10) * 0.0001;
  return {
    id: `synth-id-${index}`,
    version: 1,
    bbox: {
      xmin: 106.826 + offset,
      ymin: -6.176,
      xmax: 106.82605 + offset,
      ymax: -6.17595,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [106.826 + offset, -6.176],
          [106.82605 + offset, -6.176],
          [106.82605 + offset, -6.17595],
          [106.826 + offset, -6.17595],
          [106.826 + offset, -6.176],
        ],
      ],
    },
  };
}

describe('OvertureDiscoveryProvider', () => {
  it('resolves STAC release -> shard -> row-group and paginates without re-reading Parquet', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/catalog.json')) {
        return new Response(JSON.stringify({ latest: '2026-12-16.0' }), { status: 200 });
      }
      if (url.endsWith('/buildings/building/collection.json')) {
        return new Response(
          JSON.stringify({
            license: 'ODbL-1.0',
            extent: {
              spatial: {
                bbox: [
                  [-180, -85, 180, 85],
                  [106.1, -6.3, 114.1, -1.0],
                ],
              },
            },
            links: [
              {
                rel: 'item',
                href: 'https://stac.overturemaps.org/2026-12-16.0/buildings/building/00344/00344.json',
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/00344/00344.json')) {
        return new Response(
          JSON.stringify({
            bbox: [106.1, -6.3, 114.1, -1.0],
            assets: {
              aws: {
                href: 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/release/2026-12-16.0/part-00344.zstd.parquet',
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const totalRows = OVERTURE_PAGE_SIZE + 5;
    const readMetadata = vi.fn(async () => ({
      row_groups: [
        {
          num_rows: totalRows,
          columns: [
            { meta_data: { path_in_schema: ['bbox', 'xmin'], statistics: { min_value: 106.8 } } },
            { meta_data: { path_in_schema: ['bbox', 'xmax'], statistics: { max_value: 106.9 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymin'], statistics: { min_value: -6.2 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymax'], statistics: { max_value: -6.1 } } },
          ],
        },
        {
          num_rows: 20,
          columns: [
            { meta_data: { path_in_schema: ['bbox', 'xmin'], statistics: { min_value: 120 } } },
            { meta_data: { path_in_schema: ['bbox', 'xmax'], statistics: { max_value: 121 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymin'], statistics: { min_value: 0 } } },
            { meta_data: { path_in_schema: ['bbox', 'ymax'], statistics: { max_value: 1 } } },
          ],
        },
      ],
    }));

    const readRowGroup = vi.fn(async () =>
      Array.from({ length: totalRows }, (_, i) => makeRow(i)),
    );

    const reader: OvertureParquetReader = { readMetadata, readRowGroup };
    const provider = new OvertureDiscoveryProvider(BASE_CONFIG, {
      fetchFn: fetchMock as unknown as typeof fetch,
      parquetReader: reader,
    });

    expect(provider.providerName).toBe('overture-maps');
    expect(provider.attribution).toMatch(/ODbL 1\.0/i);

    const page1 = await provider.discover(SYNTH_BOUNDARY);
    expect(page1.items).toHaveLength(OVERTURE_PAGE_SIZE);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await provider.discover(SYNTH_BOUNDARY, page1.nextCursor);
    expect(page2.items).toHaveLength(5);
    expect(page2.nextCursor).toBeUndefined();

    // Only intersecting row group #0 read once across both pages.
    expect(readMetadata).toHaveBeenCalledTimes(1);
    expect(readRowGroup).toHaveBeenCalledTimes(1);
    expect(readRowGroup).toHaveBeenCalledWith(
      expect.stringContaining('part-00344.zstd.parquet'),
      expect.anything(),
      0,
      totalRows,
      expect.any(Function),
    );
  });

  it('rejects HTTP STAC catalog URLs cleanly', async () => {
    const provider = new OvertureDiscoveryProvider({
      ...BASE_CONFIG,
      overtureStacCatalogUrl: 'http://insecure.example.test/catalog.json',
    });
    await expect(provider.discover(SYNTH_BOUNDARY)).rejects.toThrow(/https/i);
  });
});
