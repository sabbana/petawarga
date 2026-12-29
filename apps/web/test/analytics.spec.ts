import { describe, expect, it } from 'vitest';
import { isValidGaMeasurementId, sanitizeAnalyticsPath } from '../src/lib/analytics';

describe('Google Analytics helpers (privacy-first)', () => {
  it('validates GA4 G-Measurement IDs strictly', () => {
    expect(isValidGaMeasurementId('G-AB12CD34EF')).toBe(true);
    expect(isValidGaMeasurementId(' g-12345678 ')).toBe(true);
    expect(isValidGaMeasurementId('')).toBe(false);
    expect(isValidGaMeasurementId(undefined)).toBe(false);
    expect(isValidGaMeasurementId('UA-123456-1')).toBe(false);
    expect(isValidGaMeasurementId('G-123"><script>alert(1)</script>')).toBe(false);
  });

  it('redacts sensitive tokens, workspace IDs, and query strings from paths', () => {
    expect(sanitizeAnalyticsPath('/')).toBe('/');
    expect(sanitizeAnalyticsPath('/login?error=google_cancelled&token=secret')).toBe('/login');
    expect(sanitizeAnalyticsPath('/incidents/Bd2a4uxUNBEDWfyick6fMeaWUHGvJXi4T5Jok29OZ_I')).toBe(
      '/incidents/:token',
    );
    expect(sanitizeAnalyticsPath('/share/secret_point_token_123?utm_source=wa')).toBe(
      '/share/:token',
    );
    expect(sanitizeAnalyticsPath('/invitations/secret_invite_token_999')).toBe(
      '/invitations/:token',
    );
    expect(
      sanitizeAnalyticsPath('/workspaces/6d2d5e5f-2e7c-4a41-ad41-bbedde39d97f/map?layer=incidents'),
    ).toBe('/workspaces/:workspaceId/map');
    expect(sanitizeAnalyticsPath('/reset-password?token=raw_reset_token#frag')).toBe(
      '/reset-password',
    );
  });
});
