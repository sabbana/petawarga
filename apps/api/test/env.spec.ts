import { describe, expect, it } from 'vitest';
import { validateEnv } from '../src/common/config/env';

describe('validateEnv', () => {
  it('env_missing_database_url_rejected without echoing supplied secrets', () => {
    const fakeSecret = 'super_secret_token_should_never_echo';
    expect(() =>
      validateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: undefined,
        API_PORT: '3001',
        SOME_SECRET: fakeSecret,
      }),
    ).toThrow(/DATABASE_URL/);

    try {
      validateEnv({ DATABASE_URL: `http://user:${fakeSecret}@invalid` });
      expect.fail('Expected validateEnv to throw');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain(fakeSecret);
      expect(message).not.toContain('user:');
    }
  });

  it('rejects invalid NODE_ENV and invalid API_PORT', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'staging-unknown',
        DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/db',
      }),
    ).toThrow(/NODE_ENV/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        API_PORT: '99999',
        DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/db',
      }),
    ).toThrow(/API_PORT/);
  });

  it('returns parsed config for valid input', () => {
    const cfg = validateEnv({
      NODE_ENV: 'development',
      API_PORT: '3005',
      DATABASE_URL: 'postgresql://petawarga:local@127.0.0.1:5432/petawarga_dev',
      DB_CONNECT_TIMEOUT_MS: '4000',
      DB_STATEMENT_TIMEOUT_MS: '3000',
    });

    expect(cfg.nodeEnv).toBe('development');
    expect(cfg.apiPort).toBe(3005);
    expect(cfg.dbConnectTimeoutMs).toBe(4000);
    expect(cfg.dbStatementTimeoutMs).toBe(3000);
    expect(cfg.googleClientId).toBeUndefined();
    expect(cfg.googleRedirectUri).toBe('http://localhost:4000/api/v1/auth/google/callback');
  });

  it('requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to be configured as a pair', () => {
    const fakeSecret = 'google_secret_never_echo_value';
    expect(() =>
      validateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://petawarga:local@127.0.0.1:5432/petawarga_dev',
        GOOGLE_CLIENT_ID: 'synthetic-client-id.apps.googleusercontent.com',
      }),
    ).toThrow(/GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/);

    try {
      validateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://petawarga:local@127.0.0.1:5432/petawarga_dev',
        GOOGLE_CLIENT_SECRET: fakeSecret,
      });
      expect.fail('Expected validateEnv to throw');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/);
      expect(message).not.toContain(fakeSecret);
    }

    const cfg = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://petawarga:local@127.0.0.1:5432/petawarga_dev',
      CORS_ORIGIN: 'https://petawarga-web.vercel.app',
      GOOGLE_CLIENT_ID: 'synthetic-client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: fakeSecret,
    });
    expect(cfg.googleClientId).toBe('synthetic-client-id.apps.googleusercontent.com');
    expect(cfg.googleRedirectUri).toBe(
      'https://petawarga-web.vercel.app/api/v1/auth/google/callback',
    );
  });
});
