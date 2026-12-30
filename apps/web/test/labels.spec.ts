import { describe, expect, it } from 'vitest';
import {
  formatAreaKind,
  formatBuildingState,
  formatClassification,
  formatHoldingRelation,
  formatMappingMethod,
  formatOperationalStatus,
  formatRecognition,
  formatRole,
  formatSearchKind,
  formatWorkspaceVisibility,
  getBuildingLabelPlaceholder,
  getBuildingProfileMeta,
  getOperationalStatusOptions,
  recognitionBadgeClass,
  stateBadgeClass,
} from '../src/lib/labels';

describe('UI label formatters (ID / EN)', () => {
  it('maps internal enums to plain Indonesian labels by default', () => {
    expect(formatBuildingState('CANDIDATE')).toBe('Kandidat Otomatis');
    expect(formatBuildingState('REGISTERED')).toBe('Terdaftar');
    expect(formatClassification('RESIDENTIAL')).toBe('Rumah Tinggal');
    expect(formatMappingMethod('MANUAL_MARKER')).toBe('Penanda Manual');
    expect(formatHoldingRelation('TENANT')).toBe('Penyewa');
    expect(formatAreaKind('HAMLET')).toBe('Dusun / Lingkungan');
    expect(formatWorkspaceVisibility('PRIVATE')).toBe('Pribadi');
    expect(formatRole('OWNER')).toBe('Pemilik');
    expect(formatRecognition('KNOWN')).toBe('Sudah Kenal');
    expect(formatSearchKind('NOTE')).toBe('Catatan Anda');
    expect(formatOperationalStatus('UNDER_RENOVATION')).toBe('Renovasi');
  });

  it('maps enums, operational statuses, placeholders, and profile metadata to English when locale=en', () => {
    expect(formatOperationalStatus('ACTIVE', 'en')).toBe('Active / Open');
    expect(getOperationalStatusOptions('en').map((o) => o.label)).toContain('Temporarily closed');
    expect(getBuildingLabelPlaceholder('RELIGIOUS', 'en')).toContain('Mosque');
    expect(getBuildingLabelPlaceholder('COMMERCIAL', 'en')).toContain('Shop');
    expect(getBuildingProfileMeta('COMMERCIAL', 'en').heading).toBe('Shop / Business Profile');
    expect(getBuildingProfileMeta('RELIGIOUS', 'en').subtypeOptions).toContain('Mosque');
    expect(getBuildingProfileMeta('PUBLIC_FACILITY', 'en').subtypeOptions).toContain('Guard post');
    expect(getBuildingProfileMeta('EDUCATION', 'en').heading).toBe('School / Education Profile');
    expect(getBuildingProfileMeta('STORAGE', 'en').heading).toBe('Storage Profile');
  });

  it('provides contextual placeholders and metadata for each non-residential type', () => {
    expect(getBuildingLabelPlaceholder('RELIGIOUS')).toContain('Masjid');
    expect(getBuildingLabelPlaceholder('COMMERCIAL')).toContain('Warung');
    expect(getBuildingProfileMeta('RELIGIOUS').subtypeOptions).toContain('Masjid');
    expect(getBuildingProfileMeta('COMMERCIAL').subtypeOptions).toContain('Warung');
    expect(getBuildingProfileMeta('PUBLIC_FACILITY').subtypeOptions).toContain('Pos kamling');
    expect(getBuildingProfileMeta('EDUCATION').subtypeOptions).toContain('SD / MI');
    expect(getBuildingProfileMeta('STORAGE').heading).toContain('Gudang');
  });

  it('uses semantic design tokens for state and recognition badge classes', () => {
    const rawPalettePattern = /(bg|text|border)-(red|green|emerald|amber|blue|slate|gray|zinc)-[0-9]/;
    for (const state of ['REGISTERED', 'CANDIDATE', 'IGNORED'] as const) {
      expect(stateBadgeClass(state)).not.toMatch(rawPalettePattern);
    }
    for (const status of ['KNOWN', 'PARTIAL', 'UNKNOWN'] as const) {
      expect(recognitionBadgeClass(status)).not.toMatch(rawPalettePattern);
    }
  });
});
