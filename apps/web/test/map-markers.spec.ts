import { describe, expect, it } from 'vitest';
import { MAP_STATUS_COLORS } from '../src/lib/design-tokens';
import {
  BUILDING_TYPE_COLORS,
  buildBadgeSvg,
  buildPinSvg,
  getAllMarkerSpriteDefinitions,
  getPolygonCenter,
  resolveMarkerStyle,
} from '../src/lib/map-markers';

describe('map-markers', () => {
  it('preserves BR-10 recognition colors for residential buildings and own-home overlay', () => {
    expect(
      resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'KNOWN' }),
    ).toEqual({ spriteKey: 'res-known', color: MAP_STATUS_COLORS.known, iconKey: 'home' });
    expect(
      resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'PARTIAL' }),
    ).toEqual({ spriteKey: 'res-partial', color: MAP_STATUS_COLORS.partial, iconKey: 'home' });
    expect(
      resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', recognition: 'UNKNOWN' }),
    ).toEqual({ spriteKey: 'res-unknown', color: MAP_STATUS_COLORS.unknown, iconKey: 'home' });
    expect(
      resolveMarkerStyle({ classification: 'RESIDENTIAL', state: 'REGISTERED', isHome: true }),
    ).toEqual({ spriteKey: 'own-home', color: MAP_STATUS_COLORS.ownHomeOverlay, iconKey: 'home' });
  });

  it('distinguishes commercial, religious, public facility, education, storage, and other types', () => {
    expect(resolveMarkerStyle({ classification: 'COMMERCIAL', state: 'REGISTERED' })).toEqual({
      spriteKey: 'commercial',
      color: BUILDING_TYPE_COLORS.COMMERCIAL,
      iconKey: 'store',
    });
    expect(resolveMarkerStyle({ classification: 'RELIGIOUS', state: 'REGISTERED' })).toEqual({
      spriteKey: 'religious',
      color: BUILDING_TYPE_COLORS.RELIGIOUS,
      iconKey: 'religious',
    });
    expect(resolveMarkerStyle({ classification: 'PUBLIC_FACILITY', state: 'REGISTERED' })).toEqual({
      spriteKey: 'public-facility',
      color: BUILDING_TYPE_COLORS.PUBLIC_FACILITY,
      iconKey: 'civic',
    });
    expect(resolveMarkerStyle({ classification: 'EDUCATION', state: 'REGISTERED' })).toEqual({
      spriteKey: 'education',
      color: BUILDING_TYPE_COLORS.EDUCATION,
      iconKey: 'education',
    });
    expect(resolveMarkerStyle({ classification: 'STORAGE', state: 'REGISTERED' })).toEqual({
      spriteKey: 'storage',
      color: BUILDING_TYPE_COLORS.STORAGE,
      iconKey: 'storage',
    });
    expect(resolveMarkerStyle({ classification: 'OTHER', state: 'REGISTERED' })).toEqual({
      spriteKey: 'other',
      color: BUILDING_TYPE_COLORS.OTHER,
      iconKey: 'other',
    });
  });

  it('keeps candidate buildings neutral regardless of classification', () => {
    expect(resolveMarkerStyle({ classification: 'COMMERCIAL', state: 'CANDIDATE' })).toEqual({
      spriteKey: 'candidate',
      color: MAP_STATUS_COLORS.candidate,
      iconKey: 'unknown',
    });
  });

  it('builds valid pin/badge SVGs and unique sprite sets', () => {
    const pin = buildPinSvg('#C25E2A', 'store', { selected: true });
    expect(pin).toContain('<svg');
    expect(pin).toContain('#C25E2A');
    expect(pin).toContain(MAP_STATUS_COLORS.selectedStroke);

    const badge = buildBadgeSvg('#0F766E', 'religious');
    expect(badge).toContain('<circle');
    expect(badge).toContain('#0F766E');

    const sprites = getAllMarkerSpriteDefinitions();
    const ids = new Set(sprites.map((s) => s.id));
    expect(ids.size).toBe(sprites.length);
    expect(ids.has('pw-pin-commercial')).toBe(true);
    expect(ids.has('pw-badge-religious-selected')).toBe(true);
  });

  it('computes polygon center cleanly for Polygon and Point', () => {
    const center = getPolygonCenter({
      type: 'Polygon',
      coordinates: [
        [
          [106.8, -6.2],
          [106.82, -6.2],
          [106.82, -6.18],
          [106.8, -6.18],
          [106.8, -6.2],
        ],
      ],
    });
    expect(center?.[0]).toBeCloseTo(106.81, 6);
    expect(center?.[1]).toBeCloseTo(-6.19, 6);

    expect(getPolygonCenter({ type: 'Point', coordinates: [106.827, -6.175] })).toEqual([
      106.827, -6.175,
    ]);
  });
});
