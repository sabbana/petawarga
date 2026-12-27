import { describe, expect, it } from 'vitest';
import { getBasemapProviders } from '../src/lib/map-providers';

describe('basemap provider config', () => {
  it('enables OpenFreeMap street with attribution and disables satellite without API key', () => {
    const providers = getBasemapProviders(undefined);
    const street = providers.find((p) => p.kind === 'street');
    const satellite = providers.find((p) => p.kind === 'satellite');

    expect(street?.enabled).toBe(true);
    expect(street?.attribution).toContain('OpenStreetMap');
    expect(satellite?.enabled).toBe(false);
  });

  it('enables Esri satellite on official basemapstyles-api v2 endpoint when API key is configured', () => {
    const providers = getBasemapProviders('synthetic_esri_key_123');
    const satellite = providers.find((p) => p.kind === 'satellite');

    expect(satellite?.enabled).toBe(true);
    expect(satellite?.attribution).toContain('Powered by Esri');
    expect(satellite?.styleUrl).toBe(
      'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?token=synthetic_esri_key_123',
    );
  });

  it('allows overriding street style URL for Protomaps/MapTiler and rejects unsafe schemes', () => {
    const custom = getBasemapProviders(undefined, {
      streetStyleUrl: 'https://tiles.example.test/styles/protomaps-id.json',
      streetAttribution: '© Protomaps © OpenStreetMap contributors',
    });
    const street = custom.find((p) => p.kind === 'street');
    expect(street?.styleUrl).toBe('https://tiles.example.test/styles/protomaps-id.json');
    expect(street?.attribution).toBe('© Protomaps © OpenStreetMap contributors');

    const unsafe = getBasemapProviders(undefined, {
      streetStyleUrl: 'javascript:alert(1)',
    });
    const fallbackStreet = unsafe.find((p) => p.kind === 'street');
    expect(fallbackStreet?.styleUrl).toBe('https://tiles.openfreemap.org/styles/liberty');
  });
});
