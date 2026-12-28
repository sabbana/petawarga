import { describe, expect, it } from 'vitest';
import { sanitizeProposalPatch } from '../src/modules/contributions/contributions.service';

describe('sanitizeProposalPatch (BR-15)', () => {
  it('accepts valid allowlisted fields and strips contactLabel from profile', () => {
    const res = sanitizeProposalPatch({
      label: '  Masjid Sintetis  ',
      classification: 'RELIGIOUS',
      geometry: { type: 'Point', coordinates: [110.1, -7.1, 12] },
      profile: {
        categorySubtype: 'Masjid',
        operationalStatus: 'ACTIVE',
        operatingHours: '04:00-21:00',
        contactLabel: '0800-SHOULD-STRIP',
        shortDescription: 'Tempat ibadah contoh',
      },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.patch.label).toBe('Masjid Sintetis');
    expect(res.patch.geometry).toEqual({ type: 'Point', coordinates: [110.1, -7.1] });
    expect(res.patch.profile).toEqual({
      categorySubtype: 'Masjid',
      operationalStatus: 'ACTIVE',
      operatingHours: '04:00-21:00',
      shortDescription: 'Tempat ibadah contoh',
    });
    expect('contactLabel' in (res.patch.profile ?? {})).toBe(false);
  });

  it('rejects disallowed personal/private fields and empty patches', () => {
    expect(sanitizeProposalPatch({}).ok).toBe(false);
    expect(sanitizeProposalPatch({ notes: 'private note' }).ok).toBe(false);
    expect(sanitizeProposalPatch({ isHome: true }).ok).toBe(false);
    expect(sanitizeProposalPatch({ recognition: 'KNOWN' }).ok).toBe(false);
    expect(sanitizeProposalPatch({ contactLabel: '0800-PII' }).ok).toBe(false);
  });
});
