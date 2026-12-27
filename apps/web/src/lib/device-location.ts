export interface DeviceLocation {
  lat: number;
  lon: number;
  accuracyMeters: number | null;
}

export type DeviceLocationFailureReason = 'unsupported' | 'denied' | 'timeout' | 'unavailable';

export type DeviceLocationResult =
  | { ok: true; location: DeviceLocation }
  | { ok: false; reason: DeviceLocationFailureReason; message: string };

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_AGE_MS = 60_000;
const BBOX_HALF_SPAN_DEG = 0.008;

export function isValidCoordinate(lon: number, lat: number): boolean {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -180 &&
    lon <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

export function computeBboxAround(lon: number, lat: number, halfSpan = BBOX_HALF_SPAN_DEG): string {
  const west = Math.max(-180, lon - halfSpan);
  const east = Math.min(180, lon + halfSpan);
  const south = Math.max(-90, lat - halfSpan);
  const north = Math.min(90, lat + halfSpan);
  return `${west.toFixed(6)},${south.toFixed(6)},${east.toFixed(6)},${north.toFixed(6)}`;
}

function mapGeolocationError(error: { code?: number }): DeviceLocationResult {
  if (error.code === 1) {
    return {
      ok: false,
      reason: 'denied',
      message: 'Izin lokasi ditolak. Peta menggunakan lokasi default sementara.',
    };
  }
  if (error.code === 3) {
    return {
      ok: false,
      reason: 'timeout',
      message: 'Permintaan lokasi perangkat habis waktu. Peta menggunakan lokasi default sementara.',
    };
  }
  return {
    ok: false,
    reason: 'unavailable',
    message: 'Lokasi perangkat tidak tersedia. Peta menggunakan lokasi default sementara.',
  };
}

export function requestDeviceLocation(options?: {
  geolocation?: Geolocation | null;
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}): Promise<DeviceLocationResult> {
  const geolocation =
    options?.geolocation !== undefined
      ? options.geolocation
      : typeof navigator !== 'undefined'
        ? navigator.geolocation
        : null;

  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    return Promise.resolve({
      ok: false,
      reason: 'unsupported',
      message: 'Browser tidak mendukung lokasi perangkat. Peta menggunakan lokasi default sementara.',
    });
  }

  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        if (!isValidCoordinate(lon, lat)) {
          resolve({
            ok: false,
            reason: 'unavailable',
            message: 'Koordinat lokasi perangkat tidak valid. Peta menggunakan lokasi default sementara.',
          });
          return;
        }
        const accuracyMeters = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null;
        resolve({
          ok: true,
          location: { lat, lon, accuracyMeters },
        });
      },
      (error) => {
        resolve(mapGeolocationError(error));
      },
      {
        enableHighAccuracy: options?.enableHighAccuracy ?? true,
        timeout: options?.timeout ?? DEFAULT_TIMEOUT_MS,
        maximumAge: options?.maximumAge ?? DEFAULT_MAX_AGE_MS,
      },
    );
  });
}
