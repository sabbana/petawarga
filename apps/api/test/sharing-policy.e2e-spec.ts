import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, CSRF_HEADER_NAME } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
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

describe('Field + per-record sharing policy & consent audit (PW-13 E2E)', () => {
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
    const email = `pw13-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  it('enforces default-deny, policy+grant conjunction, immediate revoke, forbidden private categories, If-Match 409, non-owner 403, and zero consent payload in audit', async () => {
    const owner = await register('owner');
    const viewer = await register('viewer');

    // 1. Create SHARED workspace and invite VIEWER
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'Synth Policy WS' })
      .expect(201);
    const wsId = wsRes.body.response_output.detail.id as string;
    const wsVersion = wsRes.body.response_output.detail.version as number;

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);

    const inv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER', inviteeEmail: viewer.email })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .send({ token: inv.body.response_output.detail.inviteToken })
      .expect(200);

    // 2. Owner creates two houses, one household + member, one photo, one private note
    const b1Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'SharedHouseAlpha',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
      })
      .expect(201);
    const b1Id = b1Res.body.response_output.detail.id as string;
    const h1Id = b1Res.body.response_output.detail.houseId as string;

    const b2Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'HiddenHouseBeta',
        geometry: { type: 'Point', coordinates: [110.002, -7.001] },
      })
      .expect(201);
    const b2Id = b2Res.body.response_output.detail.id as string;
    const h2Id = b2Res.body.response_output.detail.houseId as string;

    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/buildings/${b1Id}/profile`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ categorySubtype: 'Rumah Contoh', operationalStatus: 'ACTIVE' })
      .expect(200);

    const hhRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/houses/${h1Id}/households`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ label: 'KK Alpha' })
      .expect(201);
    const hhId = hhRes.body.response_output.detail.id as string;

    const memRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/households/${hhId}/members`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ displayName: 'Warga Alpha', nickname: 'Alpha', isHead: true })
      .expect(201);
    const memId = memRes.body.response_output.detail.id as string;

    const pngBuf = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 23, g: 100, b: 72 } },
    })
      .png()
      .toBuffer();
    const photoRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/houses/${h1Id}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('file', pngBuf, 'alpha.png')
      .expect(201);
    const photoId = photoRes.body.response_output.detail.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/houses/${h1Id}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'PrivateOwnerNoteAlpha' })
      .expect(201);

    const bbox = '109.999,-7.003,110.005,-6.999';

    // 3. DEFAULT DENY: Viewer sees 0 across viewport, detail, profile, houses, households, people, photos, search, insights!
    const vPolicy = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(vPolicy.body.response_output.detail.allowedCategories).toEqual([]);
    expect(vPolicy.body.response_output.detail.version).toBe(0);

    const vp0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings?bbox=${bbox}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(vp0.body.response_output.detail.items).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${b1Id}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${b1Id}/profile`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    const hList0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(hList0.body.response_output.list.content).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses/${h1Id}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses/${h1Id}/households`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    const people0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/people`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(people0.body.response_output.list.content).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    const search0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/search?q=Alpha`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(search0.body.response_output.detail.items).toHaveLength(0);

    const insights0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/insights/summary`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(insights0.body.response_output.detail.registeredHouses).toBe(0);
    expect(insights0.body.response_output.detail.totalActiveHouseholds).toBe(0);
    expect(insights0.body.response_output.detail.buildingTypeCounts).toEqual([]);

    const rec0 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/insights/recognition`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(rec0.body.response_output.detail.totalHouses).toBe(0);

    // 4. Reject forbidden private categories (NOTES, RECOGNITION, IS_HOME) & non-owner mutations
    for (const forbidden of ['NOTES', 'RECOGNITION', 'IS_HOME']) {
      await request(app.getHttpServer())
        .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
        .set('Cookie', `pw_session=${owner.sessionCookie}`)
        .set(CSRF_HEADER_NAME, owner.csrfToken)
        .set('If-Match', '"0"')
        .send({ allowedCategories: [forbidden] })
        .expect(400);
    }

    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .set('If-Match', '"0"')
      .send({ allowedCategories: ['BUILDING_GEOMETRY'] })
      .expect(403);

    const secretBasis = 'SENSITIVE-CONSENT-BASIS-PAYLOAD-XYZ';
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/sharing-grants`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .send({
        recordType: 'BUILDING',
        recordId: b1Id,
        category: 'BUILDING_GEOMETRY',
        authorizationBasis: secretBasis,
      })
      .expect(403);

    // 5. GRANT-ONLY (without policy) -> STILL 0
    const b1Grant = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/sharing-grants`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        recordType: 'BUILDING',
        recordId: b1Id,
        category: 'BUILDING_GEOMETRY',
        authorizationBasis: secretBasis,
      })
      .expect(201);
    const b1GrantId = b1Grant.body.response_output.detail.id as string;

    const vpGrantOnly = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings?bbox=${bbox}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(vpGrantOnly.body.response_output.detail.items).toHaveLength(0);

    // 6. POLICY-ONLY for HOUSE_DETAILS (no house grant yet) -> houses STILL 0, BUILDING_GEOMETRY granted only for b1
    const pol1 = await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"0"')
      .send({ allowedCategories: ['BUILDING_GEOMETRY', 'HOUSE_DETAILS'] })
      .expect(200);
    const polVersion = pol1.body.response_output.detail.version as number;
    expect(polVersion).toBe(1);

    // Stale If-Match rejected 409
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"0"')
      .send({ allowedCategories: ['BUILDING_GEOMETRY'] })
      .expect(409);

    // Viewer sees ONLY b1 (and NO houseId because HOUSE_DETAILS grant missing!), NEVER b2
    const vpB1Only = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings?bbox=${bbox}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(vpB1Only.body.response_output.detail.items).toHaveLength(1);
    expect(vpB1Only.body.response_output.detail.items[0].buildingId).toBe(b1Id);
    expect(vpB1Only.body.response_output.detail.items[0].houseId).toBeNull();

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${b2Id}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${b1Id}/profile`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);

    const hListPolicyOnly = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(hListPolicyOnly.body.response_output.list.content).toHaveLength(0);

    // 7. Enable full categories + grant h1, hh, mem, photo (NEVER h2/b2!)
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${polVersion}"`)
      .send({
        allowedCategories: [
          'BUILDING_GEOMETRY',
          'HOUSE_DETAILS',
          'HOUSEHOLDS',
          'FAMILY_MEMBERS',
          'PHOTOS',
        ],
      })
      .expect(200);

    for (const grant of [
      { recordType: 'HOUSE', recordId: h1Id, category: 'HOUSE_DETAILS' },
      { recordType: 'HOUSEHOLD', recordId: hhId, category: 'HOUSEHOLDS' },
      { recordType: 'FAMILY_MEMBER', recordId: memId, category: 'FAMILY_MEMBERS' },
      { recordType: 'PHOTO', recordId: photoId, category: 'PHOTOS' },
    ]) {
      await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${wsId}/sharing-grants`)
        .set('Cookie', `pw_session=${owner.sessionCookie}`)
        .set(CSRF_HEADER_NAME, owner.csrfToken)
        .send({ ...grant, authorizationBasis: 'Synth grant basis' })
        .expect(201);
    }

    // Viewer sees h1, hh, mem, photo, and insights count = 1 (NEVER h2/b2 or owner note!)
    const hList1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(hList1.body.response_output.list.content).toHaveLength(1);
    expect(hList1.body.response_output.list.content[0].id).toBe(h1Id);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses/${h2Id}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    const hhList = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/houses/${h1Id}/households`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(hhList.body.response_output.list.content).toHaveLength(1);
    expect(hhList.body.response_output.list.content[0].members).toHaveLength(1);

    const people1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/people`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(people1.body.response_output.list.content).toHaveLength(1);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);

    const search1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/search?q=Alpha`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    const searchKinds = (
      search1.body.response_output.detail.items as Array<{ kind: string; title: string }>
    ).map((i) => i.kind);
    expect(searchKinds).toContain('BUILDING');
    expect(searchKinds).toContain('HOUSE');
    expect(searchKinds).toContain('HOUSEHOLD');
    expect(searchKinds).toContain('MEMBER');
    expect(searchKinds).not.toContain('NOTE');
    expect(JSON.stringify(search1.body)).not.toContain('PrivateOwnerNoteAlpha');

    const insights1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/insights/summary`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    expect(insights1.body.response_output.detail.registeredHouses).toBe(1);
    expect(insights1.body.response_output.detail.totalActiveHouseholds).toBe(1);

    // Owner still sees ALL 2 buildings/houses!
    const ownerVp = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings?bbox=${bbox}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(ownerVp.body.response_output.detail.items).toHaveLength(2);

    // 8. Immediate grant revoke -> Viewer immediately gets 404 on b1
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/sharing-grants/${b1GrantId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${b1Id}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    // 9. Audit events recorded with ZERO authorizationBasis / consent payload leak
    const auditRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/audit-events`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const actions = (auditRes.body.response_output.list.content as Array<{ action: string }>).map(
      (a) => a.action,
    );
    expect(actions).toContain('sharing.policy.updated');
    expect(actions).toContain('sharing.grant.created');
    expect(actions).toContain('sharing.grant.revoked');
    expect(JSON.stringify(auditRes.body)).not.toContain(secretBasis);

    // Clean up photo file on disk
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/photos/${photoId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);
  });
});
