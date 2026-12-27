export type BasemapKind = 'street' | 'satellite';

export interface BasemapProviderConfig {
  kind: BasemapKind;
  label: string;
  attribution: string;
  enabled: boolean;
  styleUrl: string;
}

const OPENFREEMAP_LIBERTY_URL = 'https://tiles.openfreemap.org/styles/liberty';

export function getBasemapProviders(esriApiKey?: string): BasemapProviderConfig[] {
  const trimmedKey = esriApiKey?.trim() ?? '';
  const satelliteEnabled = trimmedKey.length > 0;

  return [
    {
      kind: 'street',
      label: 'Peta Jalan',
      attribution: 'OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors',
      enabled: true,
      styleUrl: OPENFREEMAP_LIBERTY_URL,
    },
    {
      kind: 'satellite',
      label: 'Satelit',
      attribution: 'Powered by Esri · Esri, Maxar, Earthstar Geographics',
      enabled: satelliteEnabled,
      styleUrl: satelliteEnabled
        ? `https://basemaps-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?token=${encodeURIComponent(trimmedKey)}`
        : '',
    },
  ];
}
