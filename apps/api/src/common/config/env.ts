export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  apiPort: number;
  databaseUrl: string;
  dbConnectTimeoutMs: number;
  dbStatementTimeoutMs: number;
  corsOrigin: string;
  logLevel: string;
  photoStorageBackend: 'local' | 's3';
  photoStorageDir: string | undefined;
  discoveryProvider: 'fake' | 'overture';
  overtureStacCatalogUrl: string;
  overtureRelease: string | undefined;
  overtureMaxShards: number;
  overtureFetchTimeoutMs: number;
}

const VALID_NODE_ENVS: ReadonlySet<string> = new Set(['development', 'test', 'production']);

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  key: string,
  min = 1,
  max = 65535,
): number {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Invalid integer configuration for ${key}`);
  }
  return value;
}

/**
 * Validates required environment variables at startup without echoing secret values.
 */
export function validateEnv(input: Record<string, string | undefined>): AppConfig {
  const nodeEnvRaw = (input.NODE_ENV ?? 'development').trim();
  if (!VALID_NODE_ENVS.has(nodeEnvRaw)) {
    throw new Error('Invalid NODE_ENV configuration (expected development, test, or production)');
  }

  const databaseUrl = input.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid URL format for DATABASE_URL');
  }

  if (parsedUrl.protocol !== 'postgres:' && parsedUrl.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use postgres:// or postgresql:// scheme');
  }

  const discoveryProviderRaw = (input.DISCOVERY_PROVIDER ?? 'fake').trim().toLowerCase();
  if (discoveryProviderRaw !== 'fake' && discoveryProviderRaw !== 'overture') {
    throw new Error('Invalid DISCOVERY_PROVIDER configuration (expected fake or overture)');
  }

  const overtureStacCatalogUrl =
    input.OVERTURE_STAC_CATALOG_URL?.trim() || 'https://stac.overturemaps.org/catalog.json';
  let parsedStacUrl: URL;
  try {
    parsedStacUrl = new URL(overtureStacCatalogUrl);
  } catch {
    throw new Error('Invalid URL format for OVERTURE_STAC_CATALOG_URL');
  }
  if (parsedStacUrl.protocol !== 'https:' && parsedStacUrl.protocol !== 'http:') {
    throw new Error('OVERTURE_STAC_CATALOG_URL must use https:// or http:// scheme');
  }

  return {
    nodeEnv: nodeEnvRaw as NodeEnv,
    apiPort: parsePositiveInt(input.API_PORT, 4001, 'API_PORT', 1, 65535),
    databaseUrl,
    dbConnectTimeoutMs: parsePositiveInt(
      input.DB_CONNECT_TIMEOUT_MS,
      5000,
      'DB_CONNECT_TIMEOUT_MS',
      100,
      60000,
    ),
    dbStatementTimeoutMs: parsePositiveInt(
      input.DB_STATEMENT_TIMEOUT_MS,
      5000,
      'DB_STATEMENT_TIMEOUT_MS',
      100,
      60000,
    ),
    corsOrigin: input.CORS_ORIGIN?.trim() || 'http://localhost:4000',
    logLevel: input.LOG_LEVEL?.trim() || 'info',
    photoStorageBackend:
      (input.PHOTO_STORAGE_BACKEND ?? 'local').trim().toLowerCase() === 's3' ? 's3' : 'local',
    photoStorageDir: input.PHOTO_STORAGE_DIR?.trim() || undefined,
    discoveryProvider: discoveryProviderRaw,
    overtureStacCatalogUrl,
    overtureRelease: input.OVERTURE_RELEASE?.trim() || undefined,
    overtureMaxShards: parsePositiveInt(
      input.OVERTURE_MAX_SHARDS_PER_QUERY,
      4,
      'OVERTURE_MAX_SHARDS_PER_QUERY',
      1,
      16,
    ),
    overtureFetchTimeoutMs: parsePositiveInt(
      input.OVERTURE_FETCH_TIMEOUT_MS,
      15000,
      'OVERTURE_FETCH_TIMEOUT_MS',
      500,
      60000,
    ),
  };
}
