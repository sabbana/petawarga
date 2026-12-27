import { describe, expect, it } from 'vitest';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  normalizeEmail,
  timingSafeHexEqual,
  verifyPassword,
} from '../src/common/auth/crypto';
import { deriveSessionCsrfToken, isSameOriginAllowed } from '../src/common/auth/session.helpers';
import { isUuid, parseQuotedIfMatch } from '../src/common/validation/uuid';

describe('auth & validation unit helpers', () => {
  it('normalizes email addresses safely', () => {
    expect(normalizeEmail('  UserA@Example.TEST  ')).toBe('usera@example.test');
  });

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('synthetic-pass-1234');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'synthetic-pass-1234')).toBe(true);
    expect(await verifyPassword(hash, 'wrong-pass-1234')).toBe(false);
  });

  it('derives deterministic session-bound CSRF tokens and compares hashes in constant time', () => {
    const token = generateOpaqueToken(32);
    const csrf1 = deriveSessionCsrfToken(token);
    const csrf2 = deriveSessionCsrfToken(token);
    expect(csrf1).toBe(csrf2);
    expect(csrf1).not.toBe(token);

    const h1 = hashOpaqueToken(csrf1);
    const h2 = hashOpaqueToken('different-csrf');
    expect(timingSafeHexEqual(h1, h1)).toBe(true);
    expect(timingSafeHexEqual(h1, h2)).toBe(false);
    expect(timingSafeHexEqual(h1, 'short')).toBe(false);
  });

  it('validates same-origin headers and rejects cross-site requests', () => {
    expect(isSameOriginAllowed('http://localhost:3000', 'same-origin', 'http://localhost:3000')).toBe(
      true,
    );
    expect(isSameOriginAllowed('https://evil.example', 'same-origin', 'http://localhost:3000')).toBe(
      false,
    );
    expect(isSameOriginAllowed(undefined, 'cross-site', 'http://localhost:3000')).toBe(false);
    expect(isSameOriginAllowed(undefined, undefined, 'http://localhost:3000')).toBe(true);
  });

  it('parses quoted integer If-Match headers and UUIDs strictly', () => {
    expect(parseQuotedIfMatch('"1"')).toBe(1);
    expect(parseQuotedIfMatch('"42"')).toBe(42);
    expect(parseQuotedIfMatch('1')).toBeNull();
    expect(parseQuotedIfMatch('"0"')).toBeNull();
    expect(parseQuotedIfMatch('W/"1"')).toBeNull();
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
  });
});
