import type { IncidentCategory, IncidentSeverity, IncidentStatus } from '@petawarga/contracts';

type Locale = 'id' | 'en';

export const INCIDENT_SEVERITY_COLORS: Record<IncidentSeverity, string> = {
  LOW: '#0EA5E9',
  MEDIUM: '#D97706',
  HIGH: '#EA580C',
  CRITICAL: '#DC2626',
};

export function formatIncidentCategory(category: IncidentCategory, locale: Locale): string {
  const isEn = locale === 'en';
  switch (category) {
    case 'FLOOD':
      return isEn ? 'Flood' : 'Banjir';
    case 'BRIDGE_COLLAPSE':
      return isEn ? 'Bridge collapse' : 'Jembatan ambruk';
    case 'LANDSLIDE':
      return isEn ? 'Landslide' : 'Tanah longsor';
    case 'FALLEN_TREE':
      return isEn ? 'Fallen tree' : 'Pohon tumbang';
    case 'FIRE':
      return isEn ? 'Fire' : 'Kebakaran';
    case 'ROAD_BLOCKED':
      return isEn ? 'Road blocked' : 'Akses terputus';
    case 'OTHER':
      return isEn ? 'Other hazard' : 'Kejadian lainnya';
  }
}

export function formatIncidentSeverity(severity: IncidentSeverity, locale: Locale): string {
  const isEn = locale === 'en';
  switch (severity) {
    case 'LOW':
      return isEn ? 'Low' : 'Rendah';
    case 'MEDIUM':
      return isEn ? 'Moderate' : 'Sedang';
    case 'HIGH':
      return isEn ? 'High' : 'Tinggi';
    case 'CRITICAL':
      return isEn ? 'Critical' : 'Darurat';
  }
}

export function formatIncidentStatus(status: IncidentStatus, locale: Locale): string {
  const isEn = locale === 'en';
  switch (status) {
    case 'REPORTED':
      return isEn ? 'Pending review' : 'Menunggu verifikasi';
    case 'VERIFIED':
      return isEn ? 'Verified (Public)' : 'Terverifikasi (Publik)';
    case 'IN_PROGRESS':
      return isEn ? 'In progress' : 'Sedang ditangani';
    case 'RESOLVED':
      return isEn ? 'Resolved' : 'Selesai';
    case 'REJECTED':
      return isEn ? 'Rejected' : 'Ditolak';
  }
}

export function formatIncidentGeometryKind(
  type: 'Point' | 'Polygon' | 'LineString',
  locale: Locale,
): string {
  const isEn = locale === 'en';
  if (type === 'Polygon') return isEn ? 'Affected area' : 'Area terdampak';
  if (type === 'LineString') return isEn ? 'Road / path segment' : 'Ruas jalan / jalur';
  return isEn ? 'Point marker' : 'Titik lokasi';
}

export function formatIncidentTtlRemaining(expiresAtIso: string, locale: Locale): string {
  const isEn = locale === 'en';
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (diffMs <= 0) {
    return isEn ? 'Expired' : 'Kedaluwarsa';
  }
  const hours = Math.ceil(diffMs / 3_600_000);
  if (hours < 24) {
    return isEn ? `${hours}h left` : `${hours} jam lagi`;
  }
  const days = Math.ceil(hours / 24);
  return isEn ? `${days}d left` : `${days} hari lagi`;
}

export function buildPublicIncidentSharePath(token: string): string {
  return `/incidents/${encodeURIComponent(token)}`;
}
