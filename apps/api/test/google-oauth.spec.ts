import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  generateOAuthState,
  generatePkcePair,
  GOOGLE_OAUTH_COOKIE_TTL_MS,
  matchesOAuthState,
  openOAuthStateCookie,
  sanitizeNextRedirectPath,
  sealOAuthStateCookie,
} from '../src/modules/auth/google-oauth.provider';

describe('Google OAuth PKCE & state helpers', () => {
  const secret = 'synthetic_google_oauth_signing_secret_for_tests';

  it('generates RFC 7636 S256 PKCE verifier/challenge pairs', () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    expect(codeVerifier.length).toBeGreaterThanOrEqual(43);
    const expected = createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
    expect(codeChallenge).toBe(expected);
  });

  it('seals and opens OAuth state cookies and rejects tampered or expired values', () => {
    const now = 1_800_000_000_000;
    const state = generateOAuthState();
    const cookie = sealOAuthStateCookie(
      {
        state,
        codeVerifier: 'verifier_value_1234567890',
        nextPath: '/workspaces',
        iat: now,
      },
      secret,
    );

    const opened = openOAuthStateCookie(cookie, secret, now + 5_000);
    expect(opened).toEqual({
      state,
      codeVerifier: 'verifier_value_1234567890',
      nextPath: '/workspaces',
      iat: now,
    });

    // Tampered payload or signature must fail
    const [payload, sig] = cookie.split('.');
    expect(openOAuthStateCookie(`${payload}.tampered_${sig}`, secret, now + 1000)).toBeNull();
    expect(openOAuthStateCookie(cookie, 'wrong_secret', now + 1000)).toBeNull();

    // Expired cookie must fail
    expect(
      openOAuthStateCookie(cookie, secret, now + GOOGLE_OAUTH_COOKIE_TTL_MS + 1),
    ).toBeNull();
  });

  it('matches OAuth state strictly in constant time', () => {
    expect(matchesOAuthState('abc123', 'abc123')).toBe(true);
    expect(matchesOAuthState('abc123', 'abc124')).toBe(false);
    expect(matchesOAuthState('abc123', undefined)).toBe(false);
  });

  it('blocks open redirects in nextPath while allowing safe relative app routes', () => {
    expect(sanitizeNextRedirectPath('/workspaces')).toBe('/workspaces');
    expect(sanitizeNextRedirectPath('/invitations/accept?token=abc')).toBe(
      '/invitations/accept?token=abc',
    );
    expect(sanitizeNextRedirectPath(undefined)).toBe('/workspaces');
    expect(sanitizeNextRedirectPath('https://evil.example/phish')).toBe('/workspaces');
    expect(sanitizeNextRedirectPath('//evil.example/phish')).toBe('/workspaces');
    expect(sanitizeNextRedirectPath('/\\evil.example')).toBe('/workspaces');
    expect(sanitizeNextRedirectPath('/workspaces\r\nSet-Cookie: evil=1')).toBe('/workspaces');
  });
});
