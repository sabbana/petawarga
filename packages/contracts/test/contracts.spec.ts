import { describe, expect, it } from 'vitest';
import { API_PREFIX, type ApiEnvelope, type HealthResponse } from '../src';

describe('contracts smoke', () => {
  it('exports API_PREFIX and ApiEnvelope matching API_CONTRACT', () => {
    const sample: ApiEnvelope<{ id: string; version: number }> = {
      trace_id: '00000000-0000-4000-8000-000000000001',
      response_schema: {
        response_code: 'PW-HOUSE-200',
        response_message: { id: 'Berhasil', en: 'Success' },
      },
      response_output: {
        detail: { id: '00000000-0000-4000-8000-000000000002', version: 1 },
      },
    };
    const health: HealthResponse = { status: 'ok' };

    expect(API_PREFIX).toBe('/api/v1');
    expect(sample.response_output.detail.version).toBe(1);
    expect(health.status).toBe('ok');
  });
});
