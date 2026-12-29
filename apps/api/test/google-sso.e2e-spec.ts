import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG } from '../src/common/config/config.module';
import { validateEnv } from '../src/common/config/env';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';
import {
  GOOGLE_OAUTH_CLIENT,
  GOOGLE_OAUTH_COOKIE_NAME,
  type GoogleOAuthClient,
  type GoogleVerifiedProfile,
  HttpGoogleOAuthClient,
} from '../src/modules/auth/google-oauth.provider';

function extractCookieValue(setCookie: string[] | string | undefined, name: string): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const header of list) {
    const first = header.split(';')[0] ?? '';
    const eq = first.indexOf('=');
    if (eq > 0 && first.slice(0, eq).trim() === name) {
      return first.slice(eq + 1);
    }
  }
  return '';
}

class FakeGoogleOAuthClient extends HttpGoogleOAuthClient implements GoogleOAuthClient {
  nextProfile: GoogleVerifiedProfile = {
    sub: 'google-sub-default',
    email: 'default@example.test',
    emailVerified: true,
    displayName: 'Default Synthetic',
  };
  lastCodeVerifier: string | null = null;

  override async exchangeCodeForProfile(params: {
    code: string;
    codeVerifier: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<GoogleVerifiedProfile> {
    this.lastCodeVerifier = params.codeVerifier;
    if (params.code === 'boom') {
      throw new Error('Synthetic provider failure');
    }
    return this.nextProfile;
  }
}

describe('Google SSO OAuth2 + PKCE flow (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const fakeGoogle = new FakeGoogleOAuthClient();
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const testConfig = validateEnv({
      ...process.env,
      NODE_ENV: 'test',
      APP_PUBLIC_URL: 'http://localhost:4000',
      CORS_ORIGIN: 'http://localhost:4000',
      GOOGLE_CLIENT_ID: 'synthetic-client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'synthetic_google_secret_e2e_only',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(APP_CONFIG)
      .useValue(testConfig)
      .overrideProvider(GOOGLE_OAUTH_CLIENT)
      .useValue(fakeGoogle)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
    app.use(cookieParser());
    app.useGlobalFilters(new ApiExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized && createdUserIds.length > 0) {
      await dataSource.query('DELETE FROM workspaces WHERE owner_user_id = ANY($1::uuid[])', [
        createdUserIds,
      ]);
      await dataSource.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    if (app) {
      await app.close();
    }
  });

  it('exposes googleEnabled=true via GET /auth/providers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/providers').expect(200);
    expect(res.body.response_output.detail).toEqual({ googleEnabled: true });
  });

  it('starts PKCE OAuth flow, registers new Google user, and issues working session cookie', async () => {
    const startRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google/start?next=%2Fworkspaces')
      .expect(302);

    const location = startRes.headers.location as string;
    const authUrl = new URL(location);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'http://localhost:4000/api/v1/auth/google/callback',
    );
    const state = authUrl.searchParams.get('state')!;
    expect(state.length).toBeGreaterThan(20);

    const oauthCookie = extractCookieValue(startRes.headers['set-cookie'], GOOGLE_OAUTH_COOKIE_NAME);
    expect(oauthCookie.length).toBeGreaterThan(20);

    const email = `google-new-${runTag}@example.test`;
    fakeGoogle.nextProfile = {
      sub: `sub-new-${runTag}`,
      email,
      emailVerified: true,
      displayName: 'Warga Google Baru',
    };

    const callbackRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=synthetic_code&state=${encodeURIComponent(state)}`)
      .set('Cookie', [`${GOOGLE_OAUTH_COOKIE_NAME}=${oauthCookie}`])
      .expect(302);

    expect(callbackRes.headers.location).toBe('http://localhost:4000/workspaces');
    expect(fakeGoogle.lastCodeVerifier).toBeTruthy();

    const sessionCookie = extractCookieValue(callbackRes.headers['set-cookie'], 'pw_session');
    expect(sessionCookie.length).toBeGreaterThan(20);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [`pw_session=${sessionCookie}`])
      .expect(200);

    const user = meRes.body.response_output.detail;
    createdUserIds.push(user.id);
    expect(user.email).toBe(email);
    expect(user.displayName).toBe('Warga Google Baru');
    expect(user.emailVerifiedAt).toBeTruthy();

    // SSO-only account (password_hash = NULL) must fail password login with generic 401.
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'AnyPassword1234!' })
      .expect(401);
  });

  it('links existing email/password account idempotently when Google email is verified', async () => {
    const email = `google-link-${runTag}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: 'Warga Password Dulu' })
      .expect(201);
    const existingUserId = reg.body.response_output.detail.user.id as string;
    createdUserIds.push(existingUserId);

    const startRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google/start')
      .expect(302);
    const state = new URL(startRes.headers.location as string).searchParams.get('state')!;
    const oauthCookie = extractCookieValue(startRes.headers['set-cookie'], GOOGLE_OAUTH_COOKIE_NAME);

    fakeGoogle.nextProfile = {
      sub: `sub-link-${runTag}`,
      email: email.toUpperCase(),
      emailVerified: true,
      displayName: 'Google Alias',
    };

    const cbRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=code_link&state=${encodeURIComponent(state)}`)
      .set('Cookie', [`${GOOGLE_OAUTH_COOKIE_NAME}=${oauthCookie}`])
      .expect(302);
    const sessionCookie = extractCookieValue(cbRes.headers['set-cookie'], 'pw_session');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [`pw_session=${sessionCookie}`])
      .expect(200);
    expect(meRes.body.response_output.detail.id).toBe(existingUserId);
    expect(meRes.body.response_output.detail.emailVerifiedAt).toBeTruthy();
  });

  it('rejects mismatched state, cancelled consent, and unverified Google email safely', async () => {
    const startRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google/start')
      .expect(302);
    const state = new URL(startRes.headers.location as string).searchParams.get('state')!;
    const oauthCookie = extractCookieValue(startRes.headers['set-cookie'], GOOGLE_OAUTH_COOKIE_NAME);

    // 1. Mismatched state -> google_state_invalid
    const badState = await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?code=abc&state=tampered_state')
      .set('Cookie', [`${GOOGLE_OAUTH_COOKIE_NAME}=${oauthCookie}`])
      .expect(302);
    expect(badState.headers.location).toBe('http://localhost:4000/login?error=google_state_invalid');

    // 2. Cancelled by user -> google_cancelled
    const cancelled = await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?error=access_denied')
      .expect(302);
    expect(cancelled.headers.location).toBe('http://localhost:4000/login?error=google_cancelled');

    // 3. Unverified Google email -> google_email_unverified
    fakeGoogle.nextProfile = {
      sub: `sub-unverified-${runTag}`,
      email: `unverified-${runTag}@example.test`,
      emailVerified: false,
      displayName: 'Unverified User',
    };
    const unverified = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=unv&state=${encodeURIComponent(state)}`)
      .set('Cookie', [`${GOOGLE_OAUTH_COOKIE_NAME}=${oauthCookie}`])
      .expect(302);
    expect(unverified.headers.location).toBe(
      'http://localhost:4000/login?error=google_email_unverified',
    );
  });
});
