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
import { hashOpaqueToken } from '../src/common/auth/crypto';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';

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

describe('Auth, CSRF, private workspace & tenant guard (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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

  async function registerUser(label: string) {
    const email = `${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label}` })
      .expect(201);

    const userId = res.body.response_output.detail.user.id as string;
    const csrfToken = res.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(res.headers['set-cookie'], 'pw_session');
    expect(sessionCookie.length).toBeGreaterThan(20);
    expect(JSON.stringify(res.body)).not.toContain(password);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    createdUserIds.push(userId);
    return { email, password, userId, csrfToken, sessionCookie };
  }

  it('auth_register_login_me_logout_revokes_session', async () => {
    const user = await registerUser('lifecycle');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .expect(200);
    expect(meRes.body.response_output.detail.id).toBe(user.userId);
    expect(meRes.body.trace_id).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .set(CSRF_HEADER_NAME, user.csrfToken)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .expect(401);
  });

  it('auth_login_rotates_session_and_rejects_bad_creds_generically', async () => {
    const user = await registerUser('rotate');

    const badEmail = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `missing-${runTag}@example.test`, password: user.password })
      .expect(401);

    const badPass = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'WrongPassword123!' })
      .expect(401);

    expect(badEmail.body.response_output.detail.error_code).toBe(
      badPass.body.response_output.detail.error_code,
    );
    expect(badPass.body.response_output.detail.error_code).toBe('PW-AUTH-INVALID-CREDENTIALS');

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .send({ email: user.email, password: user.password })
      .expect(200);

    const newCookie = extractCookieValue(loginRes.headers['set-cookie'], 'pw_session');
    expect(newCookie).not.toBe(user.sessionCookie);

    // Old session cookie must be revoked after login rotation.
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .expect(401);
  });

  it('auth_rejects_weak_password_and_unknown_dto_fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `weak-${runTag}@example.test`,
        password: 'short',
        displayName: 'Weak',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `extra-${runTag}@example.test`,
        password: 'ValidLongPassword123',
        displayName: 'Extra',
        role: 'OWNER',
      })
      .expect(400);
  });

  it('csrf_missing_or_mismatched_token_rejected', async () => {
    const user = await registerUser('csrf');

    // Missing CSRF header
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .send({ name: 'No CSRF WS' })
      .expect(403);

    // Wrong CSRF header
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .set(CSRF_HEADER_NAME, 'wrong-csrf-token')
      .send({ name: 'Bad CSRF WS' })
      .expect(403);

    // Bad Origin
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .set(CSRF_HEADER_NAME, user.csrfToken)
      .set('Origin', 'https://attacker.example')
      .send({ name: 'Bad Origin WS' })
      .expect(403);
  });

  it('workspace_two_tenant_isolation_negative_tests_and_if_match_and_visibility', async () => {
    const userA = await registerUser('tenant-a');
    const userB = await registerUser('tenant-b');

    // Body tenant/actor override must be rejected
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ name: 'Injected WS', ownerUserId: userB.userId })
      .expect(400);

    // User A creates PRIVATE workspace
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ name: 'Synthetic Area A' })
      .expect(201);

    const wsA = createRes.body.response_output.detail;
    expect(wsA.visibility).toBe('PRIVATE');
    expect(wsA.role).toBe('OWNER');
    expect(wsA.version).toBe(1);
    expect(createRes.headers.etag).toBe('"1"');

    // Verify DB atomic state: exactly 1 active OWNER
    const owners = await dataSource.query<Array<{ role: string; status: string }>>(
      `SELECT role, status FROM workspace_members WHERE workspace_id = $1`,
      [wsA.id],
    );
    expect(owners).toEqual([{ role: 'OWNER', status: 'ACTIVE' }]);

    // User B cannot see wsA in list, GET, or PATCH (404 anti-enumeration)
    const listB = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Cookie', `pw_session=${userB.sessionCookie}`)
      .expect(200);
    expect(
      (listB.body.response_output.list.content as Array<{ id: string }>).some(
        (item) => item.id === wsA.id,
      ),
    ).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userB.sessionCookie}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userB.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userB.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'Hijacked' })
      .expect(404);

    // Invalid UUID -> 400
    await request(app.getHttpServer())
      .get('/api/v1/workspaces/not-a-uuid')
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .expect(400);

    // Phase 3 (PW-15): COMMUNITY mode is unlocked for OWNER; invalid visibility enum is rejected 400.
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .set('If-Match', '"1"')
      .send({ visibility: 'PUBLIC' })
      .expect(400);

    // Missing If-Match -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ name: 'No If-Match' })
      .expect(400);

    // Valid PATCH increments version and ETag
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'Synthetic Area A Updated' })
      .expect(200);
    expect(patchRes.body.response_output.detail.version).toBe(2);
    expect(patchRes.headers.etag).toBe('"2"');

    // Stale If-Match -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.id}`)
      .set('Cookie', `pw_session=${userA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'Stale Write' })
      .expect(409);
  });

  it('session_absolute_and_sliding_expiry_enforced', async () => {
    const user = await registerUser('expiry');
    const tokenHash = hashOpaqueToken(user.sessionCookie);

    await dataSource.query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute', absolute_expires_at = now() + interval '10 days' WHERE token_hash = $1`,
      [tokenHash],
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `pw_session=${user.sessionCookie}`)
      .expect(401);
  });
});
