import type { AreaBoundary, GeoJsonPosition } from '@petawarga/contracts';
import { Injectable } from '@nestjs/common';
import type { BuildingDiscoveryProvider, DiscoveryPage } from './discovery-provider.port';

function getBbox(boundary: AreaBoundary): {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
} {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: GeoJsonPosition[]): void => {
    for (const [lon, lat] of ring) {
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

  return { minLon, minLat, maxLon, maxLat };
}

function square(minLon: number, minLat: number, size: number): AreaBoundary {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [minLon, minLat],
        [minLon + size, minLat],
        [minLon + size, minLat + size],
        [minLon, minLat + size],
        [minLon, minLat],
      ],
    ],
  };
}

/**
 * Deterministic synthetic footprint provider for development and CI tests (D20).
 * Never returns real resident building data.
 */
@Injectable()
export class FakeDiscoveryProvider implements BuildingDiscoveryProvider {
  readonly providerName = 'fake-synthetic';
  readonly attribution = 'Synthetic test footprints (non-production)';

  async discover(boundary: AreaBoundary, cursor?: string): Promise<DiscoveryPage> {
    const b = getBbox(boundary);
    const midLon = (b.minLon + b.maxLon) / 2;
    const midLat = (b.minLat + b.maxLat) / 2;
    const span = Math.min(b.maxLon - b.minLon, b.maxLat - b.minLat);
    const size = Math.max(span * 0.12, 0.0001);

    if (!cursor) {
      return {
        items: [
          {
            provider: this.providerName,
            externalId: 'fake-bld-001',
            geometry: square(midLon - size * 1.2, midLat - size * 0.5, size),
            sourceRevision: 'rev-1',
          },
          {
            provider: this.providerName,
            externalId: 'fake-bld-002',
            // Straddles the eastern edge of the boundary to exercise PARTIAL overlap detection.
            geometry: square(b.maxLon - size * 0.4, midLat - size * 0.5, size),
            sourceRevision: 'rev-1',
          },
        ],
        nextCursor: 'page-2',
      };
    }

    if (cursor === 'page-2') {
      return {
        items: [
          {
            provider: this.providerName,
            externalId: 'fake-bld-003',
            geometry: square(midLon + size * 0.3, midLat - size * 0.5, size),
            sourceRevision: 'rev-1',
          },
        ],
      };
    }

    return { items: [] };
  }
}
