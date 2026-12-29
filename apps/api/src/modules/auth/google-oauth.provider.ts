import { Injectable } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const GOOGLE_OAUTH_CLIENT = Symbol('GOOGLE_OAUTH_CLIENT');
export const GOOGLE_OAUTH_COOKIE_NAME = 'pw_google_oauth';
export const GOOGLE_OAUTH_COOKIE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_HTTP_TIMEOUT_MS = 10_000;

export interface GoogleVerifiedProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export interface GoogleOAuthClient {
  buildAuthorizationUrl(params: {
    clientId: string;
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string;
  exchangeCodeForProfile(params: {
    code: string;
    codeVerifier: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<GoogleVerifiedProfile>;
}

export interface OAuthStateCookiePayload {
  state: string;
  codeVerifier: string;
  nextPath: string;
  iat: number;
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function generateOAuthState(): string {
  return randomBytes(24).toString('base64url');
}

/**
 * Prevents open redirects by allowing only safe relative app paths (never protocol-relative //).
 */
export function sanitizeNextRedirectPath(raw: string | undefined): string {
  if (!raw) return '/workspaces';
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 200 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return '/workspaces';
  }
  return trimmed;
}

function signStatePayload(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`petawarga-google-oauth-v1:${encodedPayload}`, 'utf8')
    .digest('base64url');
}

export function sealOAuthStateCookie(payload: OAuthStateCookiePayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signStatePayload(encoded, secret);
  return `${encoded}.${sig}`;
}

export function openOAuthStateCookie(
  rawCookie: string | undefined,
  secret: string,
  nowMs = Date.now(),
): OAuthStateCookiePayload | null {
  if (!rawCookie || typeof rawCookie !== 'string') return null;
  const parts = rawCookie.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = signStatePayload(encoded, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.state !== 'string' ||
    typeof candidate.codeVerifier !== 'string' ||
    typeof candidate.nextPath !== 'string' ||
    typeof candidate.iat !== 'number'
  ) {
    return null;
  }
  if (nowMs - candidate.iat > GOOGLE_OAUTH_COOKIE_TTL_MS || candidate.iat > nowMs + 60_000) {
    return null;
  }
  return {
    state: candidate.state,
    codeVerifier: candidate.codeVerifier,
    nextPath: sanitizeNextRedirectPath(candidate.nextPath),
    iat: candidate.iat,
  };
}

export function matchesOAuthState(expected: string, actual: string | undefined): boolean {
  if (!actual || typeof actual !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class HttpGoogleOAuthClient implements GoogleOAuthClient {
  buildAuthorizationUrl(params: {
    clientId: string;
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string {
    const url = new URL(GOOGLE_AUTH_ENDPOINT);
    url.searchParams.set('client_id', params.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  async exchangeCodeForProfile(params: {
    code: string;
    codeVerifier: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<GoogleVerifiedProfile> {
    const body = new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: params.codeVerifier,
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(GOOGLE_HTTP_TIMEOUT_MS),
    });
    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed (${tokenRes.status})`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: unknown };
    if (typeof tokenJson.access_token !== 'string' || tokenJson.access_token.length === 0) {
      throw new Error('Google token response missing access_token');
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: { authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(GOOGLE_HTTP_TIMEOUT_MS),
    });
    if (!userInfoRes.ok) {
      throw new Error(`Google userinfo fetch failed (${userInfoRes.status})`);
    }
    const profileJson = (await userInfoRes.json()) as {
      sub?: unknown;
      email?: unknown;
      email_verified?: unknown;
      name?: unknown;
    };
    if (
      typeof profileJson.sub !== 'string' ||
      profileJson.sub.trim().length === 0 ||
      typeof profileJson.email !== 'string' ||
      profileJson.email.trim().length === 0
    ) {
      throw new Error('Google userinfo response missing sub or email');
    }

    return {
      sub: profileJson.sub.trim(),
      email: profileJson.email.trim(),
      emailVerified: profileJson.email_verified === true,
      displayName: typeof profileJson.name === 'string' ? profileJson.name.trim() : '',
    };
  }
}
