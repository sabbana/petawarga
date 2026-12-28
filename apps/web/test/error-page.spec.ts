import { describe, expect, it } from 'vitest';
import { ERROR_SPECS, type HttpErrorCode } from '../src/components/error-page-view';

describe('ErrorPageView specs', () => {
  it('defines bilingual ID/EN copy and icon tone for all 7 HTTP error states', () => {
    const codes: HttpErrorCode[] = [400, 401, 403, 404, 429, 500, 503];
    for (const code of codes) {
      const spec = ERROR_SPECS[code];
      expect(spec.subtitleId.length).toBeGreaterThan(0);
      expect(spec.subtitleEn.length).toBeGreaterThan(0);
      expect(spec.titleId.length).toBeGreaterThan(0);
      expect(spec.titleEn.length).toBeGreaterThan(0);
      expect(spec.bodyId.length).toBeGreaterThan(0);
      expect(spec.bodyEn.length).toBeGreaterThan(0);
    }
    expect(ERROR_SPECS[404].titleId).toBe('Sepertinya kita tersesat.');
    expect(ERROR_SPECS[404].tone).toBe('primary');
    expect(ERROR_SPECS[400].tone).toBe('warning');
    expect(ERROR_SPECS[401].tone).toBe('warning');
    expect(ERROR_SPECS[403].tone).toBe('warning');
    expect(ERROR_SPECS[429].tone).toBe('warning');
    expect(ERROR_SPECS[500].tone).toBe('primary');
    expect(ERROR_SPECS[503].tone).toBe('warning');
  });
});
