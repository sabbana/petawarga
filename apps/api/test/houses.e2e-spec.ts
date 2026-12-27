import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, type AreaBoundary, CSRF_HEADER_NAME } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';
import { DiscoveryService } from '../src/modules/discovery/discovery.service';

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

const SYNTHETIC_BOUNDARY: AreaBoundary = {
  type: 'Polygon',
  coordinates: [
    [
      [110.0, -7.004],
      [110.004, -7.004],
      [110.004, -7.0],
      [110.0, -7.0],
      [110.0, -7.004],
    ],
  ],
};

const SAMPLE_POLYGON = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [110.001, -7.001],
      [110.0015, -7.001],
      [110.0015, -7.0015],
      [110.001, -7.0015],
      [110.001, -7.001],
    ],
  ],
};

describe('Building classification & registered house lifecycle (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let discoveryService: DiscoveryService;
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
    discoveryService = app.get(DiscoveryService);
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

  async function createTenant(label: string) {
    const email = `house-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label}` })
      .expect(201);

    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);

    const ws = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${sessionCookie}`)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({ name: `Synthetic WS ${label}` })
      .expect(201);

    return {
      userId,
      csrfToken,
      sessionCookie,
      workspaceId: ws.body.response_output.detail.id as string,
    };
  }

  async function discoverCandidates(t: Awaited<ReturnType<typeof createTenant>>) {
    const areaRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ kind: 'RT', name: 'RT Synth', boundary: SYNTHETIC_BOUNDARY })
      .expect(201);
    const areaId = areaRes.body.response_output.detail.id as string;

    const jobRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(202);
    await discoveryService.processJob(jobRes.body.response_output.detail.jobId);

    const viewRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${t.workspaceId}/buildings?bbox=109.998,-7.006,110.006,-6.998`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .expect(200);
    return {
      areaId,
      items: viewRes.body.response_output.detail.items as Array<{
        buildingId: string;
        state: string;
        version: number;
      }>,
    };
  }

  it('classify_unknown_and_nonresidential_no_house_residential_creates_one_and_blocks_reclassify', async () => {
    const t = await createTenant('classify');
    const { items } = await discoverCandidates(t);
    expect(items.length).toBeGreaterThanOrEqual(3);

    const cand1 = items[0]!;
    const cand2 = items[1]!;
    const cand3 = items[2]!;

    // Classify candidate 1 as UNKNOWN -> REGISTERED, NO house
    const unkRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand1.buildingId}/classify`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${cand1.version}"`)
      .send({ classification: 'UNKNOWN', label: 'Bangunan Belum Jelas' })
      .expect(200);
    expect(unkRes.body.response_output.detail.state).toBe('REGISTERED');
    expect(unkRes.body.response_output.detail.houseId).toBeNull();

    // Classify candidate 2 as COMMERCIAL -> REGISTERED, NO house
    const comRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand2.buildingId}/classify`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${cand2.version}"`)
      .send({ classification: 'COMMERCIAL', label: 'Warung Sintetis' })
      .expect(200);
    expect(comRes.body.response_output.detail.houseId).toBeNull();

    // Classify candidate 3 as RESIDENTIAL -> REGISTERED + atomically creates 1 house
    const resRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand3.buildingId}/classify`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${cand3.version}"`)
      .send({ classification: 'RESIDENTIAL', label: 'Rumah Sintetis A' })
      .expect(200);
    const houseId = resRes.body.response_output.detail.houseId as string;
    expect(houseId).toBeTruthy();

    // Re-classifying RESIDENTIAL is idempotent (same houseId, count stays 1)
    const idemRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand3.buildingId}/classify`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${resRes.body.response_output.detail.version}"`)
      .send({ classification: 'RESIDENTIAL', label: 'Rumah Sintetis A+' })
      .expect(200);
    expect(idemRes.body.response_output.detail.houseId).toBe(houseId);

    // Reclassifying away from RESIDENTIAL while house exists -> 409 PW-RECLASSIFY-BLOCKED
    const blockRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand3.buildingId}/classify`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${idemRes.body.response_output.detail.version}"`)
      .send({ classification: 'COMMERCIAL' })
      .expect(409);
    expect(blockRes.body.response_output.detail.error_code).toBe(
      'PW-RECLASSIFY-CONFIRM-REQUIRED',
    );

    // Ignoring REGISTERED residential building -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings/${cand3.buildingId}/ignore`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', `"${idemRes.body.response_output.detail.version}"`)
      .expect(409);
  });

  it('ignore_restore_and_archive_lifecycle_plus_upgrade_preserves_houseId_and_tenant_isolation', async () => {
    const tA = await createTenant('life-a');
    const tB = await createTenant('life-b');
    const { areaId, items } = await discoverCandidates(tA);
    const cand = items[0]!;

    // Ignore CANDIDATE -> IGNORED
    const ignRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings/${cand.buildingId}/ignore`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', `"${cand.version}"`)
      .expect(200);
    expect(ignRes.body.response_output.detail.state).toBe('IGNORED');

    // Rediscovery preserves IGNORED state
    const job2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/areas/${areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(202);
    await discoveryService.processJob(job2.body.response_output.detail.jobId);

    const afterRediscover = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tA.workspaceId}/buildings/${cand.buildingId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(200);
    expect(afterRediscover.body.response_output.detail.state).toBe('IGNORED');

    // Restore IGNORED -> CANDIDATE
    const restRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings/${cand.buildingId}/restore`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', `"${afterRediscover.body.response_output.detail.version}"`)
      .expect(200);
    expect(restRes.body.response_output.detail.state).toBe('CANDIDATE');

    // Manual RESIDENTIAL marker -> house created; upgrade marker -> polygon preserves buildingId & houseId
    const mRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({
        areaId,
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.0012, -7.0012] },
        label: 'Upgrade House',
      })
      .expect(201);
    const bldId = mRes.body.response_output.detail.id as string;
    const houseId = mRes.body.response_output.detail.houseId as string;
    expect(houseId).toBeTruthy();

    const upgRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/buildings/${bldId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ mappingMethod: 'MANUAL_POLYGON', geometry: SAMPLE_POLYGON })
      .expect(200);
    expect(upgRes.body.response_output.detail.id).toBe(bldId);
    expect(upgRes.body.response_output.detail.houseId).toBe(houseId);

    // House PATCH & If-Match 409 & tenant isolation 404
    const patchH = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/houses/${houseId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ houseNumber: '12A', occupancyStatus: 'OCCUPIED' })
      .expect(200);
    expect(patchH.body.response_output.detail.occupancyStatus).toBe('OCCUPIED');
    expect(patchH.headers.etag).toBe('"2"');

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/houses/${houseId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ houseNumber: 'stale' })
      .expect(409);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tB.workspaceId}/houses/${houseId}`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .expect(404);

    // Archive excludes building & house without hard delete
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings/${bldId}/archive`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', `"${upgRes.body.response_output.detail.version}"`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tA.workspaceId}/houses/${houseId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(404);

    const dbRows = await dataSource.query<Array<{ archived_at: Date | null }>>(
      `SELECT archived_at FROM houses WHERE id = $1`,
      [houseId],
    );
    expect(dbRows[0]?.archived_at).not.toBeNull();
  });
});
