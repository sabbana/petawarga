export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  apiPort: number;
  databaseUrl: string;
  databaseDirectUrl: string;
  dbConnectTimeoutMs: number;
  dbStatementTimeoutMs: number;
  corsOrigin: string;
  appPublicUrl: string;
  logLevel: string;
  photoStorageBackend: 'local' | 's3';
  photoStorageDir: string | undefined;
  mailProvider: 'noop' | 'resend' | 'smtp';
  resendApiKey: string | undefined;
  smtpHost: string | undefined;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string | undefined;
  smtpPass: string | undefined;
  mailFrom: string;
  telegramBotToken: string | undefined;
  googleClientId: string | undefined;
  googleClientSecret: string | undefined;
  googleRedirectUri: string;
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

  const databaseDirectUrl = input.DATABASE_DIRECT_URL?.trim() || databaseUrl;
  let parsedDirectUrl: URL;
  try {
    parsedDirectUrl = new URL(databaseDirectUrl);
  } catch {
    throw new Error('Invalid URL format for DATABASE_DIRECT_URL');
  }
  if (parsedDirectUrl.protocol !== 'postgres:' && parsedDirectUrl.protocol !== 'postgresql:') {
    throw new Error('DATABASE_DIRECT_URL must use postgres:// or postgresql:// scheme');
  }

  const mailProviderRaw = (input.MAIL_PROVIDER ?? 'noop').trim().toLowerCase();
  if (
    mailProviderRaw !== 'noop' &&
    mailProviderRaw !== 'resend' &&
    mailProviderRaw !== 'smtp' &&
    mailProviderRaw !== 'brevo'
  ) {
    throw new Error(
      'Invalid MAIL_PROVIDER configuration (expected noop, resend, smtp, or brevo)',
    );
  }
  const mailProvider: 'noop' | 'resend' | 'smtp' =
    mailProviderRaw === 'brevo' ? 'smtp' : mailProviderRaw;
  const resendApiKey = input.RESEND_API_KEY?.trim() || undefined;
  if (mailProvider === 'resend' && !resendApiKey) {
    throw new Error('MAIL_PROVIDER=resend requires RESEND_API_KEY');
  }
  const smtpHost =
    input.SMTP_HOST?.trim() || (mailProviderRaw === 'brevo' ? 'smtp-relay.brevo.com' : undefined);
  const smtpPort = parsePositiveInt(input.SMTP_PORT, 587, 'SMTP_PORT', 1, 65535);
  const smtpSecure =
    input.SMTP_SECURE !== undefined && input.SMTP_SECURE.trim() !== ''
      ? input.SMTP_SECURE.trim().toLowerCase() === 'true'
      : smtpPort === 465;
  const smtpUser = input.SMTP_USER?.trim() || input.BREVO_SMTP_USER?.trim() || undefined;
  const smtpPass = input.SMTP_PASS?.trim() || input.BREVO_SMTP_KEY?.trim() || undefined;
  if (mailProvider === 'smtp') {
    if (!smtpHost) {
      throw new Error('MAIL_PROVIDER=smtp requires SMTP_HOST');
    }
    if (!smtpUser || !smtpPass) {
      throw new Error('MAIL_PROVIDER=smtp/brevo requires SMTP_USER and SMTP_PASS (or BREVO_SMTP_KEY)');
    }
  }
  const mailFrom = input.MAIL_FROM?.trim() || 'PetaWarga <no-reply@example.test>';
  const corsOrigin = input.CORS_ORIGIN?.trim() || 'http://localhost:4000';
  const appPublicUrl = (input.APP_PUBLIC_URL?.trim() || corsOrigin).replace(/\/+$/, '');

  const googleClientId = input.GOOGLE_CLIENT_ID?.trim() || undefined;
  const googleClientSecret = input.GOOGLE_CLIENT_SECRET?.trim() || undefined;
  if ((googleClientId && !googleClientSecret) || (!googleClientId && googleClientSecret)) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be set together');
  }
  const googleRedirectUri =
    input.GOOGLE_REDIRECT_URI?.trim() || `${appPublicUrl}/api/v1/auth/google/callback`;
  let parsedGoogleRedirectUrl: URL;
  try {
    parsedGoogleRedirectUrl = new URL(googleRedirectUri);
  } catch {
    throw new Error('Invalid URL format for GOOGLE_REDIRECT_URI');
  }
  if (
    parsedGoogleRedirectUrl.protocol !== 'https:' &&
    parsedGoogleRedirectUrl.protocol !== 'http:'
  ) {
    throw new Error('GOOGLE_REDIRECT_URI must use https:// or http:// scheme');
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
    databaseDirectUrl,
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
    corsOrigin,
    appPublicUrl,
    logLevel: input.LOG_LEVEL?.trim() || 'info',
    photoStorageBackend:
      (input.PHOTO_STORAGE_BACKEND ?? 'local').trim().toLowerCase() === 's3' ? 's3' : 'local',
    photoStorageDir: input.PHOTO_STORAGE_DIR?.trim() || undefined,
    mailProvider,
    resendApiKey,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    mailFrom,
    telegramBotToken: input.TELEGRAM_BOT_TOKEN?.trim() || undefined,
    googleClientId,
    googleClientSecret,
    googleRedirectUri,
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
