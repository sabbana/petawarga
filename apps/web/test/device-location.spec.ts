import { describe, expect, it, vi } from 'vitest';
import { computeBboxAround, requestDeviceLocation } from '../src/lib/device-location';

describe('device-location helper', () => {
  it('returns unsupported when geolocation is unavailable', async () => {
    const result = await requestDeviceLocation({ geolocation: null });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('unsupported');
    }
  });

  it('returns rounded accuracy for valid coordinates', async () => {
    const mockGeo = {
      getCurrentPosition: vi.fn((success: PositionCallback) => {
        success({
          coords: {
            latitude: -6.9,
            longitude: 107.6,
            accuracy: 18.7,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            toJSON: () => ({}),
          },
          timestamp: Date.now(),
          toJSON: () => ({}),
        });
      }),
    } as unknown as Geolocation;

    const result = await requestDeviceLocation({ geolocation: mockGeo });
    expect(result).toEqual({
      ok: true,
      location: { lat: -6.9, lon: 107.6, accuracyMeters: 19 },
    });
  });

  it('maps permission denied and timeout cleanly', async () => {
    const deniedGeo = {
      getCurrentPosition: vi.fn((_ok: PositionCallback, err: PositionErrorCallback) => {
        err({
          code: 1,
          message: 'denied',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
      }),
    } as unknown as Geolocation;

    const denied = await requestDeviceLocation({ geolocation: deniedGeo });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.reason).toBe('denied');

    const timeoutGeo = {
      getCurrentPosition: vi.fn((_ok: PositionCallback, err: PositionErrorCallback) => {
        err({
          code: 3,
          message: 'timeout',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
      }),
    } as unknown as Geolocation;

    const timeout = await requestDeviceLocation({ geolocation: timeoutGeo });
    expect(timeout.ok).toBe(false);
    if (!timeout.ok) expect(timeout.reason).toBe('timeout');
  });

  it('rejects out-of-range coordinates', async () => {
    const invalidGeo = {
      getCurrentPosition: vi.fn((success: PositionCallback) => {
        success({
          coords: {
            latitude: 120,
            longitude: 107.6,
            accuracy: 10,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            toJSON: () => ({}),
          },
          timestamp: Date.now(),
          toJSON: () => ({}),
        });
      }),
    } as unknown as Geolocation;

    const result = await requestDeviceLocation({ geolocation: invalidGeo });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('unavailable');
  });

  it('computes a clamped viewport bbox around a point', () => {
    expect(computeBboxAround(107.6, -6.9, 0.008)).toBe('107.592000,-6.908000,107.608000,-6.892000');
  });
});
