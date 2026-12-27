import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Loads `.env` from cwd (apps/api/.env) if present, and falls back to the monorepo root `.env`.
 * Existing process.env values take precedence (dotenv default).
 */
export function loadWorkspaceEnv(): void {
  const cwdEnv = resolve(process.cwd(), '.env');
  const rootEnv = resolve(process.cwd(), '../../.env');
  if (existsSync(cwdEnv)) {
    loadDotenv({ path: cwdEnv });
  }
  if (existsSync(rootEnv)) {
    loadDotenv({ path: rootEnv });
  }
}
