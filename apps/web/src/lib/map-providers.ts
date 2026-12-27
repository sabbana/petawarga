export type BasemapKind = 'street' | 'satellite';

export interface BasemapProviderConfig {
  kind: BasemapKind;
  label: string;
  attribution: string;
  enabled: boolean;
  styleUrl: string;
}

export interface BasemapProviderOptions {
  streetStyleUrl?: string;
  streetAttribution?: string;
}

const OPENFREEMAP_LIBERTY_URL = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_STREET_ATTRIBUTION =
  'OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors';

function sanitizeStyleUrl(candidate: string | undefined, fallback: string): string {
  const trimmed = candidate?.trim() ?? '';
  if (!trimmed) return fallback;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return fallback;
}

export function getBasemapProviders(
  esriApiKey?: string,
  options?: BasemapProviderOptions,
): BasemapProviderConfig[] {
  const trimmedKey = esriApiKey?.trim() ?? '';
  const satelliteEnabled = trimmedKey.length > 0;
  const streetStyleUrl = sanitizeStyleUrl(options?.streetStyleUrl, OPENFREEMAP_LIBERTY_URL);
  const usingCustomStreet = streetStyleUrl !== OPENFREEMAP_LIBERTY_URL;
  const customAttribution = options?.streetAttribution?.trim() ?? '';
  const streetAttribution =
    customAttribution.length > 0
      ? customAttribution
      : usingCustomStreet
        ? '© OpenStreetMap contributors'
        : DEFAULT_STREET_ATTRIBUTION;

  return [
    {
      kind: 'street',
      label: 'Peta Jalan',
      attribution: streetAttribution,
      enabled: true,
      styleUrl: streetStyleUrl,
    },
    {
      kind: 'satellite',
      label: 'Satelit',
      attribution: 'Powered by Esri · Esri, Maxar, Earthstar Geographics',
      enabled: satelliteEnabled,
      styleUrl: satelliteEnabled
        ? `https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?token=${encodeURIComponent(trimmedKey)}`
        : '',
    },
  ];
}
