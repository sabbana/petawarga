import { describe, expect, it } from 'vitest';
import {
  generatePublicShareToken,
  hashPublicShareToken,
  isEligiblePublicShareClassification,
} from '../src/modules/public-share/public-share.service';

describe('PublicShareService helpers (D34)', () => {
  it('generates opaque base64url tokens and deterministic SHA-256 hashes without storing plaintext', () => {
    const tokenA = generatePublicShareToken();
    const tokenB = generatePublicShareToken();
    expect(tokenA).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(tokenA).not.toBe(tokenB);

    const hashA = hashPublicShareToken(tokenA);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).not.toContain(tokenA);
    expect(hashPublicShareToken(tokenA)).toBe(hashA);
    expect(hashPublicShareToken(tokenB)).not.toBe(hashA);
  });

  it('strictly allows only non-residential classifications', () => {
    expect(isEligiblePublicShareClassification('COMMERCIAL')).toBe(true);
    expect(isEligiblePublicShareClassification('RELIGIOUS')).toBe(true);
    expect(isEligiblePublicShareClassification('PUBLIC_FACILITY')).toBe(true);
    expect(isEligiblePublicShareClassification('EDUCATION')).toBe(true);
    expect(isEligiblePublicShareClassification('STORAGE')).toBe(true);
    expect(isEligiblePublicShareClassification('OTHER')).toBe(true);

    expect(isEligiblePublicShareClassification('RESIDENTIAL')).toBe(false);
    expect(isEligiblePublicShareClassification('UNKNOWN')).toBe(false);
    expect(isEligiblePublicShareClassification('ANYTHING_ELSE')).toBe(false);
  });
});
