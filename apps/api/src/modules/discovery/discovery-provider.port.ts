import type { AreaBoundary } from '@petawarga/contracts';

export interface DiscoveredFootprint {
  provider: string;
  externalId: string;
  geometry: AreaBoundary;
  sourceRevision?: string;
}

export interface DiscoveryPage {
  items: DiscoveredFootprint[];
  nextCursor?: string;
}

export interface BuildingDiscoveryProvider {
  readonly providerName: string;
  readonly attribution: string;
  discover(boundary: AreaBoundary, cursor?: string): Promise<DiscoveryPage>;
}

export const DISCOVERY_PROVIDER = Symbol('DISCOVERY_PROVIDER');
