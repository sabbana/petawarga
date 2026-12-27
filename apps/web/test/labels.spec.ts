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
} from '../src/lib/labels';

describe('Indonesian UI label formatters', () => {
  it('maps internal enums to plain Indonesian labels', () => {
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

  it('provides contextual placeholders and metadata for each non-residential type', () => {
    expect(getBuildingLabelPlaceholder('RELIGIOUS')).toContain('Masjid');
    expect(getBuildingLabelPlaceholder('COMMERCIAL')).toContain('Warung');
    expect(getBuildingProfileMeta('RELIGIOUS').subtypeOptions).toContain('Masjid');
    expect(getBuildingProfileMeta('COMMERCIAL').subtypeOptions).toContain('Warung');
    expect(getBuildingProfileMeta('PUBLIC_FACILITY').subtypeOptions).toContain('Pos kamling');
    expect(getBuildingProfileMeta('EDUCATION').subtypeOptions).toContain('SD / MI');
    expect(getBuildingProfileMeta('STORAGE').heading).toContain('Gudang');
  });
});
