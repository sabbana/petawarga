import {
  PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS,
  type BuildingClassification,
  type BuildingState,
  type GeoJsonPosition,
} from '@petawarga/contracts';

export function isBuildingEligibleForPublicShare(input: {
  state: BuildingState;
  classification: BuildingClassification;
  houseId?: string | null;
}): boolean {
  return (
    input.state === 'REGISTERED' &&
    !input.houseId &&
    (PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS as readonly string[]).includes(input.classification)
  );
}

export function buildPublicSharePath(token: string): string {
  return `/share/${encodeURIComponent(token)}`;
}

export function buildGoogleMapsUrl(center: GeoJsonPosition): string {
  const [lon, lat] = center;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`;
}

export function buildWhatsAppShareUrl(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

export function buildTelegramShareUrl(text: string, url: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export function buildXShareUrl(text: string, url: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}
