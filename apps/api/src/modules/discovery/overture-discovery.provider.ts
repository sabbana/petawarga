import { Inject, Injectable, Optional } from '@nestjs/common';
import { type AreaBoundary, DISCOVERY_MAX_CANDIDATES } from '@petawarga/contracts';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import type {
  BuildingDiscoveryProvider,
  DiscoveredFootprint,
  DiscoveryPage,
} from './discovery-provider.port';
import {
  assertHttpsUrl,
  type Bbox4,
  bboxIntersects,
  decodeOvertureCursor,
  encodeOvertureCursor,
  findMatchingShardLinks,
  getBoundaryBbox,
  isValidBbox4,
  OVERTURE_ATTRIBUTION,
  OVERTURE_PROVIDER_NAME,
  type OvertureRowLike,
  type ParquetMetadataLike,
  parseOvertureRowToFootprint,
  selectIntersectingRowGroups,
  type StacBuildingCollection,
} from './overture-stac';

export const OVERTURE_PAGE_SIZE = 50;
const STAC_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const RESULT_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_METADATA_CACHE = 16;
const MAX_ITEM_URL_CACHE = 64;
const MAX_RESULT_CACHE = 8;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

interface StacCatalogJson {
  latest?: unknown;
}

interface StacItemJson {
  bbox?: unknown;
  assets?: {
    aws?: { href?: unknown };
    azure?: { href?: unknown };
  };
}

export interface OvertureParquetReader {
  readMetadata(url: string, fetchFn: typeof fetch): Promise<ParquetMetadataLike>;
  readRowGroup(
    url: string,
    metadata: ParquetMetadataLike,
    rowStart: number,
    rowEnd: number,
    fetchFn: typeof fetch,
  ): Promise<OvertureRowLike[]>;
}

export interface OvertureProviderOptions {
  fetchFn?: typeof fetch;
  parquetReader?: OvertureParquetReader;
}

interface HyparquetModule {
  asyncBufferFromUrl: (opts: {
    url: string;
    fetch?: typeof fetch;
  }) => Promise<unknown>;
  parquetMetadataAsync: (file: unknown) => Promise<ParquetMetadataLike>;
  parquetReadObjects: (opts: {
    file: unknown;
    metadata: ParquetMetadataLike;
    compressors: Record<string, unknown>;
    columns: string[];
    rowStart: number;
    rowEnd: number;
  }) => Promise<OvertureRowLike[]>;
}

// Keep native dynamic import intact under CommonJS compilation for ESM-only hyparquet.
const nativeImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<unknown>;

class DefaultHyparquetReader implements OvertureParquetReader {
  private depsPromise: Promise<{
    hyparquet: HyparquetModule;
    compressors: Record<string, unknown>;
  }> | null = null;

  private async loadDeps(): Promise<{
    hyparquet: HyparquetModule;
    compressors: Record<string, unknown>;
  }> {
    if (!this.depsPromise) {
      this.depsPromise = Promise.all([
        nativeImport('hyparquet'),
        nativeImport('hyparquet-compressors'),
      ]).then(([hp, hc]) => ({
        hyparquet: hp as HyparquetModule,
        compressors: (hc as { compressors: Record<string, unknown> }).compressors,
      }));
    }
    return this.depsPromise;
  }

  async readMetadata(url: string, fetchFn: typeof fetch): Promise<ParquetMetadataLike> {
    const { hyparquet } = await this.loadDeps();
    const file = await hyparquet.asyncBufferFromUrl({ url, fetch: fetchFn });
    return hyparquet.parquetMetadataAsync(file);
  }

  async readRowGroup(
    url: string,
    metadata: ParquetMetadataLike,
    rowStart: number,
    rowEnd: number,
    fetchFn: typeof fetch,
  ): Promise<OvertureRowLike[]> {
    const { hyparquet, compressors } = await this.loadDeps();
    const file = await hyparquet.asyncBufferFromUrl({ url, fetch: fetchFn });
    return hyparquet.parquetReadObjects({
      file,
      metadata,
      compressors,
      columns: ['id', 'bbox', 'geometry', 'version'],
      rowStart,
      rowEnd,
    });
  }
}

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number, maxSize: number): void {
  if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getFreshCache<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

/**
 * Real Overture Maps building footprint provider (D20, D29).
 * Resolves STAC building collection -> matching GeoParquet shard(s) -> row-group bbox pruning
 * via HTTP Range requests (pure JS via hyparquet, zero native binaries).
 */
@Injectable()
export class OvertureDiscoveryProvider implements BuildingDiscoveryProvider {
  readonly providerName = OVERTURE_PROVIDER_NAME;
  readonly attribution = OVERTURE_ATTRIBUTION;

  private readonly baseFetch: typeof fetch;
  private readonly parquetReader: OvertureParquetReader;

  private releaseCache: CacheEntry<{ release: string; collection: StacBuildingCollection }> | null =
    null;
  private readonly itemUrlCache = new Map<string, CacheEntry<{ url: string; bbox: Bbox4 | null }>>();
  private readonly metadataCache = new Map<string, CacheEntry<ParquetMetadataLike>>();
  private readonly resultCache = new Map<string, CacheEntry<DiscoveredFootprint[]>>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Optional() options?: OvertureProviderOptions,
  ) {
    this.baseFetch = options?.fetchFn ?? globalThis.fetch.bind(globalThis);
    this.parquetReader = options?.parquetReader ?? new DefaultHyparquetReader();
  }

  private readonly timedFetch: typeof fetch = (input, init) => {
    const timeoutSignal = AbortSignal.timeout(this.config.overtureFetchTimeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;
    return this.baseFetch(input, { ...init, signal });
  };

  private async fetchJson<T>(url: string): Promise<T> {
    const safeUrl = assertHttpsUrl(url);
    const res = await this.timedFetch(safeUrl, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Overture STAC request failed with HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  private async getReleaseAndCollection(): Promise<{
    release: string;
    collection: StacBuildingCollection;
  }> {
    if (this.releaseCache && this.releaseCache.expiresAt > Date.now()) {
      return this.releaseCache.value;
    }

    const catalogUrl = new URL(this.config.overtureStacCatalogUrl);
    if (catalogUrl.protocol !== 'https:') {
      throw new Error('OVERTURE_STAC_CATALOG_URL must use https:// for Overture provider');
    }

    let release = this.config.overtureRelease;
    if (!release) {
      const catalog = await this.fetchJson<StacCatalogJson>(catalogUrl.toString());
      if (typeof catalog.latest !== 'string' || catalog.latest.trim().length === 0) {
        throw new Error('Overture STAC catalog missing latest release');
      }
      release = catalog.latest.trim();
    }

    const baseOrigin = catalogUrl.origin;
    const collectionUrl = `${baseOrigin}/${encodeURIComponent(release)}/buildings/building/collection.json`;
    const collection = await this.fetchJson<StacBuildingCollection>(collectionUrl);

    const value = { release, collection };
    this.releaseCache = { value, expiresAt: Date.now() + STAC_CACHE_TTL_MS };
    return value;
  }

  private async resolveShardParquet(
    itemUrl: string,
  ): Promise<{ url: string; bbox: Bbox4 | null }> {
    const cached = getFreshCache(this.itemUrlCache, itemUrl);
    if (cached) return cached;

    const item = await this.fetchJson<StacItemJson>(itemUrl);
    const rawHref = item.assets?.aws?.href ?? item.assets?.azure?.href;
    if (typeof rawHref !== 'string' || rawHref.length === 0) {
      throw new Error('Overture STAC item missing GeoParquet asset href');
    }
    const url = assertHttpsUrl(rawHref);
    const bbox = isValidBbox4(item.bbox) ? item.bbox : null;
    const entry = { url, bbox };
    setBoundedCache(this.itemUrlCache, itemUrl, entry, STAC_CACHE_TTL_MS, MAX_ITEM_URL_CACHE);
    return entry;
  }

  private async getParquetMetadata(parquetUrl: string): Promise<ParquetMetadataLike> {
    const cached = getFreshCache(this.metadataCache, parquetUrl);
    if (cached) return cached;

    const metadata = await this.parquetReader.readMetadata(parquetUrl, this.timedFetch);
    setBoundedCache(this.metadataCache, parquetUrl, metadata, STAC_CACHE_TTL_MS, MAX_METADATA_CACHE);
    return metadata;
  }

  private async collectFootprintsForBbox(
    release: string,
    collection: StacBuildingCollection,
    targetBbox: Bbox4,
  ): Promise<DiscoveredFootprint[]> {
    const cacheKey = `${release}:${targetBbox.map((n) => n.toFixed(6)).join(',')}`;
    const cached = getFreshCache(this.resultCache, cacheKey);
    if (cached) return cached;

    const shardItemLinks = findMatchingShardLinks(
      collection,
      targetBbox,
      this.config.overtureMaxShards,
    );
    const seenIds = new Set<string>();
    const collected: DiscoveredFootprint[] = [];

    for (const itemLink of shardItemLinks) {
      if (collected.length >= DISCOVERY_MAX_CANDIDATES) break;

      const shard = await this.resolveShardParquet(itemLink);
      if (shard.bbox && !bboxIntersects(shard.bbox, targetBbox)) {
        continue;
      }

      const metadata = await this.getParquetMetadata(shard.url);
      const rowGroups = selectIntersectingRowGroups(metadata, targetBbox);

      for (const rg of rowGroups) {
        if (collected.length >= DISCOVERY_MAX_CANDIDATES) break;

        const rows = await this.parquetReader.readRowGroup(
          shard.url,
          metadata,
          rg.rowStart,
          rg.rowEnd,
          this.timedFetch,
        );

        for (const row of rows) {
          const footprint = parseOvertureRowToFootprint(row, targetBbox, release);
          if (!footprint) continue;
          if (seenIds.has(footprint.externalId)) continue;
          seenIds.add(footprint.externalId);
          collected.push(footprint);
          if (collected.length >= DISCOVERY_MAX_CANDIDATES) break;
        }
      }
    }

    setBoundedCache(this.resultCache, cacheKey, collected, RESULT_CACHE_TTL_MS, MAX_RESULT_CACHE);
    return collected;
  }

  async discover(boundary: AreaBoundary, cursor?: string): Promise<DiscoveryPage> {
    const { offset } = decodeOvertureCursor(cursor);
    const targetBbox = getBoundaryBbox(boundary);
    const { release, collection } = await this.getReleaseAndCollection();
    const allMatches = await this.collectFootprintsForBbox(release, collection, targetBbox);

    const slice = allMatches.slice(offset, offset + OVERTURE_PAGE_SIZE);
    const nextOffset = offset + slice.length;
    const nextCursor =
      nextOffset < allMatches.length ? encodeOvertureCursor({ offset: nextOffset }) : undefined;

    return { items: slice, nextCursor };
  }
}
