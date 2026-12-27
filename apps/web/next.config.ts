import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

function readRootEnvVars(keys: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  const rootEnvPath = resolve(process.cwd(), '../../.env');
  if (!existsSync(rootEnvPath)) return result;

  const allowed = new Set(keys);
  const content = readFileSync(rootEnvPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!allowed.has(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const PUBLIC_MAP_KEYS = [
  'NEXT_PUBLIC_ESRI_API_KEY',
  'NEXT_PUBLIC_MAP_STREET_STYLE_URL',
  'NEXT_PUBLIC_MAP_STREET_ATTRIBUTION',
] as const;

const rootEnv = readRootEnvVars(['API_INTERNAL_URL', ...PUBLIC_MAP_KEYS]);
const apiInternalUrl = process.env.API_INTERNAL_URL ?? rootEnv.API_INTERNAL_URL ?? 'http://127.0.0.1:4001';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: { position: 'bottom-left' },
  transpilePackages: ['@petawarga/contracts'],
  env: {
    NEXT_PUBLIC_ESRI_API_KEY:
      process.env.NEXT_PUBLIC_ESRI_API_KEY ?? rootEnv.NEXT_PUBLIC_ESRI_API_KEY ?? '',
    NEXT_PUBLIC_MAP_STREET_STYLE_URL:
      process.env.NEXT_PUBLIC_MAP_STREET_STYLE_URL ??
      rootEnv.NEXT_PUBLIC_MAP_STREET_STYLE_URL ??
      '',
    NEXT_PUBLIC_MAP_STREET_ATTRIBUTION:
      process.env.NEXT_PUBLIC_MAP_STREET_ATTRIBUTION ??
      rootEnv.NEXT_PUBLIC_MAP_STREET_ATTRIBUTION ??
      '',
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiInternalUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
