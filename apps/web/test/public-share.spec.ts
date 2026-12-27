import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsUrl,
  buildPublicSharePath,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  isBuildingEligibleForPublicShare,
} from '../src/lib/public-share';

describe('public share helpers (D34)', () => {
  it('permits only registered non-residential buildings without an active house', () => {
    expect(
      isBuildingEligibleForPublicShare({ state: 'REGISTERED', classification: 'COMMERCIAL', houseId: null }),
    ).toBe(true);
    expect(
      isBuildingEligibleForPublicShare({ state: 'REGISTERED', classification: 'RELIGIOUS' }),
    ).toBe(true);
    expect(
      isBuildingEligibleForPublicShare({ state: 'REGISTERED', classification: 'RESIDENTIAL', houseId: null }),
    ).toBe(false);
    expect(
      isBuildingEligibleForPublicShare({ state: 'REGISTERED', classification: 'COMMERCIAL', houseId: 'h-1' }),
    ).toBe(false);
    expect(
      isBuildingEligibleForPublicShare({ state: 'REGISTERED', classification: 'UNKNOWN' }),
    ).toBe(false);
    expect(
      isBuildingEligibleForPublicShare({ state: 'CANDIDATE', classification: 'COMMERCIAL' }),
    ).toBe(false);
    expect(
      isBuildingEligibleForPublicShare({ state: 'IGNORED', classification: 'COMMERCIAL' }),
    ).toBe(false);
  });

  it('builds safe encoded URLs for PetaWarga, Google Maps, WhatsApp, Telegram, and X', () => {
    expect(buildPublicSharePath('abc_123')).toBe('/share/abc_123');
    expect(buildGoogleMapsUrl([110.123, -7.456])).toContain('-7.456%2C110.123');
    expect(buildWhatsAppShareUrl('Masjid', 'https://example.test/share/abc')).toContain('wa.me/?text=');
    expect(buildTelegramShareUrl('Masjid', 'https://example.test/share/abc')).toContain('t.me/share/url');
    expect(buildXShareUrl('Masjid', 'https://example.test/share/abc')).toContain('twitter.com/intent/tweet');
  });
});
