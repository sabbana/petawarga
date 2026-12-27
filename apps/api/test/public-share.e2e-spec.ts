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

describe('Public share links for non-residential points (D34 E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DISCOVERY_PROVIDER = 'fake';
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

  async function register(label: string) {
    const email = `ps-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label}` })
      .expect(201);

    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);
    return { userId, email, csrfToken, sessionCookie };
  }

  it('allows OWNER to share non-residential points anonymously with zero PII, blocks residential/unknown/non-owner/cross-tenant, and invalidates immediately on revoke, expiry, or archive', async () => {
    const owner = await register('owner');
    const otherOwner = await register('other');
    const admin = await register('admin');

    // Create SHARED workspace so we can verify non-owner ADMIN cannot create/list/revoke public links.
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'Synth Public Share WS' })
      .expect(201);
    const ws = wsRes.body.response_output.detail;

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${ws.version}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);

    const invRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'ADMIN', expiresInHours: 24 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .send({ token: invRes.body.response_output.detail.inviteToken })
      .expect(200);

    // Create COMMERCIAL, RESIDENTIAL, and UNKNOWN buildings.
    const shopRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'COMMERCIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Synthetic Corner Stall',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
      })
      .expect(201);
    const shopId = shopRes.body.response_output.detail.id as string;
    const shopVersion = shopRes.body.response_output.detail.version as number;

    // Add building profile INCLUDING contactLabel (must NEVER appear in public response!)
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/profile`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        categorySubtype: 'Grocery store',
        operationalStatus: 'ACTIVE',
        operatingHours: '07:00-21:00',
        contactLabel: 'SECRET MANAGER NAME',
        shortDescription: 'Public neighborhood stall',
      })
      .expect(200);

    // Add private author note (must NEVER appear in public response!)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'SECRET PRIVATE NOTE' })
      .expect(201);

    const houseRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Private House',
        geometry: { type: 'Point', coordinates: [110.002, -7.002] },
      })
      .expect(201);
    const houseBuildingId = houseRes.body.response_output.detail.id as string;

    const unknownRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'UNKNOWN',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Unknown Spot',
        geometry: { type: 'Point', coordinates: [110.003, -7.003] },
      })
      .expect(201);
    const unknownId = unknownRes.body.response_output.detail.id as string;

    // 1. RESIDENTIAL and UNKNOWN are strictly rejected (422).
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${houseBuildingId}/public-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlDays: 7 })
      .expect(422);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${unknownId}/public-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlDays: 7 })
      .expect(422);

    // 2. Non-OWNER ADMIN is forbidden (403).
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .send({ ttlDays: 7 })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .expect(403);

    // 3. Cross-tenant user gets 404.
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${otherOwner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, otherOwner.csrfToken)
      .send({ ttlDays: 7 })
      .expect(404);

    // 4. OWNER creates 7-day public link for COMMERCIAL building.
    const created = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlDays: 7 })
      .expect(201);
    const shareId = created.body.response_output.detail.share.id as string;
    const shareToken = created.body.response_output.detail.shareToken as string;
    expect(shareToken).toMatch(/^[A-Za-z0-9_-]{32,128}$/);

    // Plaintext token must NOT exist in DB.
    const dbRows = await dataSource.query<Array<{ token_hash: string }>>(
      'SELECT token_hash FROM public_share_links WHERE id = $1',
      [shareId],
    );
    expect(dbRows[0]?.token_hash).not.toBe(shareToken);
    expect(dbRows[0]?.token_hash).toHaveLength(64);

    // 5. Anonymous GET returns strictly non-PII allowlisted fields + security headers.
    const pub = await request(app.getHttpServer())
      .get(`/api/v1/public/shares/${shareToken}`)
      .expect(200);
    expect(pub.headers['cache-control']).toBe('no-store');
    expect(pub.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(pub.headers['x-content-type-options']).toBe('nosniff');
    expect(pub.headers['referrer-policy']).toBe('no-referrer');

    const detail = pub.body.response_output.detail as Record<string, unknown>;
    expect(detail.classification).toBe('COMMERCIAL');
    expect(detail.label).toBe('Synthetic Corner Stall');
    expect(detail.categorySubtype).toBe('Grocery store');
    expect(detail.operationalStatus).toBe('ACTIVE');
    expect(detail.operatingHours).toBe('07:00-21:00');
    expect(detail.shortDescription).toBe('Public neighborhood stall');
    expect(detail.center).toEqual([110.001, -7.001]);

    // Explicitly assert ZERO PII / internal IDs leaked.
    const rawJson = JSON.stringify(detail);
    expect(rawJson).not.toContain('SECRET MANAGER NAME');
    expect(rawJson).not.toContain('SECRET PRIVATE NOTE');
    expect(rawJson).not.toContain(ws.id);
    expect(rawJson).not.toContain(shopId);
    expect(detail).not.toHaveProperty('id');
    expect(detail).not.toHaveProperty('buildingId');
    expect(detail).not.toHaveProperty('workspaceId');
    expect(detail).not.toHaveProperty('contactLabel');
    expect(detail).not.toHaveProperty('notes');
    expect(detail).not.toHaveProperty('photos');
    expect(detail).not.toHaveProperty('households');
    expect(detail).not.toHaveProperty('recognition');
    expect(detail).not.toHaveProperty('isHome');

    // Invalid token format returns generic 404.
    await request(app.getHttpServer()).get('/api/v1/public/shares/not-a-valid-token').expect(404);

    // 6. Revoke makes public GET immediately return 404.
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws.id}/public-shares/${shareId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);

    await request(app.getHttpServer()).get(`/api/v1/public/shares/${shareToken}`).expect(404);

    // 7. Create a second share, verify archiving the building invalidates it immediately.
    const created2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlDays: 30 })
      .expect(201);
    const shareToken2 = created2.body.response_output.detail.shareToken as string;
    const shareId2 = created2.body.response_output.detail.share.id as string;

    await request(app.getHttpServer()).get(`/api/v1/public/shares/${shareToken2}`).expect(200);

    // Simulate expiry via DB update -> immediately 404.
    await dataSource.query(
      `UPDATE public_share_links SET created_at = now() - interval '31 days', expires_at = now() - interval '1 hour' WHERE id = $1`,
      [shareId2],
    );
    await request(app.getHttpServer()).get(`/api/v1/public/shares/${shareToken2}`).expect(404);

    // Create a third share and archive building -> immediately 404.
    const created3 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/public-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlDays: 7 })
      .expect(201);
    const shareToken3 = created3.body.response_output.detail.shareToken as string;

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings/${shopId}/archive`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${shopVersion}"`)
      .expect(200);

    await request(app.getHttpServer()).get(`/api/v1/public/shares/${shareToken3}`).expect(404);

    // 8. Audit events recorded without plaintext tokens.
    const auditRows = await dataSource.query<Array<{ action: string }>>(
      `SELECT action FROM audit_events WHERE workspace_id = $1 AND action LIKE 'public_share.%' ORDER BY created_at`,
      [ws.id],
    );
    expect(auditRows.map((r) => r.action)).toContain('public_share.created');
    expect(auditRows.map((r) => r.action)).toContain('public_share.revoked');
  });
});
