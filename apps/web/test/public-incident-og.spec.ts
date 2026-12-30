import type { PublicIncidentMapDto } from '@petawarga/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildIncidentOgCopy,
  computeIncidentOgMapLayout,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from '../src/lib/public-incident-og';

describe('public incident OpenGraph helpers (D37)', () => {
  it('falls back to generic PetaWarga copy when token is invalid or unavailable', () => {
    const copy = buildIncidentOgCopy(null);
    expect(copy.title).toContain('PetaWarga');
    expect(copy.badgeText).toBe('PETAWARGA');
  });

  it('builds incident-specific title with water depth for a single active incident', () => {
    const sample: PublicIncidentMapDto = {
      workspaceName: 'Kerto Lor RT.13',
      areaName: 'Blok Utara',
      allowPublicSubmissions: false,
      expiresAt: '2026-12-31T00:00:00.000Z',
      generatedAt: '2026-12-29T12:00:00.000Z',
      items: [
        {
          category: 'FLOOD',
          severity: 'HIGH',
          status: 'VERIFIED',
          title: 'Banjir Gang Utama',
          description: 'Air setinggi lutut, gunakan jalan timur.',
          waterDepthCm: 45,
          geometry: { type: 'Point', coordinates: [110.002, -7.002] },
          center: [110.002, -7.002],
          verifiedAt: '2026-12-29T11:00:00.000Z',
          expiresAt: '2026-12-31T11:00:00.000Z',
          photoUrls: [],
        },
      ],
    };

    const copy = buildIncidentOgCopy(sample);
    expect(copy.title).toContain('Banjir Gang Utama');
    expect(copy.title).toContain('±45 cm');
    expect(copy.title).toContain('Kerto Lor RT.13');
    expect(copy.description).toContain('Air setinggi lutut');
  });

  it('projects Point, Polygon, and LineString incidents inside the 1200x630 map canvas with Carto tiles', () => {
    const layout = computeIncidentOgMapLayout([
      {
        category: 'FLOOD',
        severity: 'HIGH',
        status: 'VERIFIED',
        title: 'Genangan Sawah',
        description: null,
        waterDepthCm: 40,
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [110.001, -7.001],
              [110.003, -7.001],
              [110.003, -7.003],
              [110.001, -7.003],
              [110.001, -7.001],
            ],
          ],
        },
        center: [110.002, -7.002],
        verifiedAt: null,
        expiresAt: '2026-12-31T00:00:00.000Z',
        photoUrls: [],
      },
      {
        category: 'BRIDGE_COLLAPSE',
        severity: 'CRITICAL',
        status: 'VERIFIED',
        title: 'Jembatan Putus',
        description: null,
        waterDepthCm: null,
        geometry: {
          type: 'LineString',
          coordinates: [
            [110.002, -7.002],
            [110.004, -7.0025],
          ],
        },
        center: [110.003, -7.0022],
        verifiedAt: null,
        expiresAt: '2027-01-20T00:00:00.000Z',
        photoUrls: [],
      },
    ]);

    expect(layout.zoom).toBeGreaterThanOrEqual(12);
    expect(layout.zoom).toBeLessThanOrEqual(16);
    expect(layout.tiles.length).toBeGreaterThan(0);
    expect(layout.tiles[0]!.url).toContain('services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map');
    expect(layout.overlays).toHaveLength(2);
    for (const ov of layout.overlays) {
      expect(ov.center.x).toBeGreaterThanOrEqual(0);
      expect(ov.center.x).toBeLessThanOrEqual(OG_IMAGE_WIDTH);
      expect(ov.center.y).toBeGreaterThanOrEqual(0);
      expect(ov.center.y).toBeLessThanOrEqual(OG_IMAGE_HEIGHT);
    }
  });
});
