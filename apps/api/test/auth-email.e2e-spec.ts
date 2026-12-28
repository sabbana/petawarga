import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, CSRF_HEADER_NAME } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';
import { MAIL_PROVIDER, type MailProvider, type SendMailInput } from '../src/modules/mail/mail.port';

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

function extractToken(text: string): string {
  const match = text.match(/token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) {
    throw new Error(`Token not found in email text: ${text}`);
  }
  return match[1];
}

describe('Resend mail flows: verify email, password reset, workspace invite (D35 E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const sentEmails: SendMailInput[] = [];
  const createdUserIds: string[] = [];

  const fakeMailProvider: MailProvider = {
    async send(input) {
      sentEmails.push(input);
      return { sent: true, providerMessageId: `fake-${sentEmails.length}` };
    },
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DISCOVERY_PROVIDER = 'fake';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MAIL_PROVIDER)
      .useValue(fakeMailProvider)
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

  it('verifies email once, resets password & revokes old sessions, prevents enumeration, and sends invite email', async () => {
    const email = `mail-e2e-${randomUUID().slice(0, 8)}@example.test`;
    const initialPassword = `InitialPass!${randomUUID().slice(0, 8)}`;
    const nextPassword = `UpdatedPass!${randomUUID().slice(0, 8)}`;

    // 1. Register sends verification email with single-use token.
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: initialPassword, displayName: 'Mail QA User' })
      .expect(201);
    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const oldSessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);

    // Wait briefly for fire-and-forget registration email call.
    await new Promise((r) => setTimeout(r, 50));
    const verifyMail = sentEmails.find((m) => m.to === email && m.text.includes('verify-email'));
    expect(verifyMail).toBeDefined();
    const verifyToken = extractToken(verifyMail!.text);

    // Verify succeeds once and sets emailVerifiedAt.
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken })
      .expect(200);

    const meVerified = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${oldSessionCookie}`)
      .expect(200);
    expect(meVerified.body.response_output.detail.emailVerifiedAt).toBeTruthy();

    // Replay rejected.
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken })
      .expect(400);

    // 2. Forgot password is anti-enumeration (same 200 for unknown email).
    const unknownForgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'does-not-exist@example.test' })
      .expect(200);
    const knownForgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(200);
    expect(unknownForgot.body.response_output.detail).toEqual(
      knownForgot.body.response_output.detail,
    );

    const resetMail = sentEmails.find((m) => m.to === email && m.text.includes('reset-password'));
    expect(resetMail).toBeDefined();
    const resetToken = extractToken(resetMail!.text);

    // 3. Reset password updates hash, revokes ALL previous sessions, and rejects replay.
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: nextPassword })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${oldSessionCookie}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: nextPassword })
      .expect(400);

    // Sign in with new password succeeds.
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: nextPassword })
      .expect(200);
    const newSessionCookie = extractCookieValue(loginRes.headers['set-cookie'], 'pw_session');
    const newCsrf = loginRes.body.response_output.detail.csrfToken as string;
    expect(newSessionCookie).toBeTruthy();

    // 4. SHARED workspace invitation with inviteeEmail sends invite email.
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${newSessionCookie}`)
      .set(CSRF_HEADER_NAME, newCsrf)
      .send({ name: 'Synth Mail WS' })
      .expect(201);
    const ws = wsRes.body.response_output.detail;

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}`)
      .set('Cookie', `pw_session=${newSessionCookie}`)
      .set(CSRF_HEADER_NAME, newCsrf)
      .set('If-Match', `"${ws.version}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);

    const inviteeEmail = `invitee-${randomUUID().slice(0, 8)}@example.test`;
    const invRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/invitations`)
      .set('Cookie', `pw_session=${newSessionCookie}`)
      .set(CSRF_HEADER_NAME, newCsrf)
      .send({ role: 'VIEWER', inviteeEmail, expiresInHours: 48 })
      .expect(201);
    expect(invRes.body.response_output.detail.emailSent).toBe(true);
    expect(
      sentEmails.some((m) => m.to === inviteeEmail && m.text.includes('/invitations/accept?token=')),
    ).toBe(true);

    // Silence unused var lint.
    expect(csrfToken).toBeTruthy();
  });
});
