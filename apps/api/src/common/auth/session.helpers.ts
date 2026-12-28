import { createHmac } from 'node:crypto';
import type { AppConfig } from '../config/env';
import {
  PRE_AUTH_CSRF_COOKIE_NAME,
  PROD_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from '@petawarga/contracts';

export const SESSION_SLIDING_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days (D23)
export const SESSION_ABSOLUTE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (D23)
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000; // refresh expires_at at most hourly

export function getSessionCookieName(config: AppConfig): string {
  return config.nodeEnv === 'production' ? PROD_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME;
}

export function getPreAuthCsrfCookieName(): string {
  return PRE_AUTH_CSRF_COOKIE_NAME;
}

export function deriveSessionCsrfToken(rawSessionToken: string): string {
  return createHmac('sha256', rawSessionToken).update('petawarga-csrf-v1', 'utf8').digest('base64url');
}

export interface AuthActor {
  userId: string;
  email: string;
  displayName: string;
  emailVerifiedAt?: string | null;
  sessionId: string;
  csrfTokenHash: string;
  rawSessionToken: string;
}

export function isSameOriginAllowed(
  originHeader: string | undefined,
  secFetchSiteHeader: string | undefined,
  allowedOrigin: string,
): boolean {
  if (secFetchSiteHeader && secFetchSiteHeader.toLowerCase() === 'cross-site') {
    return false;
  }
  if (!originHeader) {
    return true;
  }
  try {
    const reqOrigin = new URL(originHeader).origin;
    const expectedOrigin = new URL(allowedOrigin).origin;
    return reqOrigin === expectedOrigin;
  } catch {
    return false;
  }
}
