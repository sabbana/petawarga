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

  it('enables Esri satellite with Powered by Esri attribution when API key is configured', () => {
    const providers = getBasemapProviders('synthetic_esri_key_123');
    const satellite = providers.find((p) => p.kind === 'satellite');

    expect(satellite?.enabled).toBe(true);
    expect(satellite?.attribution).toContain('Powered by Esri');
    expect(satellite?.styleUrl).toContain('token=synthetic_esri_key_123');
  });
});
