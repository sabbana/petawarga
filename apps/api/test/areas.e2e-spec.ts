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

function makeSquarePolygon(minLon: number, minLat: number, delta: number) {
  return {
    type: 'Polygon' as const,
    coordinates: [
      [
        [minLon, minLat],
        [minLon + delta, minLat],
        [minLon + delta, minLat + delta],
        [minLon, minLat + delta],
        [minLon, minLat],
      ],
    ],
  };
}

describe('Areas hierarchy & boundary validation (E2E)', () => {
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

  async function createTenant(label: string) {
    const email = `areas-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

    const workspaceId = ws.body.response_output.detail.id as string;
    return { userId, csrfToken, sessionCookie, workspaceId };
  }

  it('area_create_label_only_and_valid_polygon_normalized_to_multipolygon', async () => {
    const t = await createTenant('create');

    const labelRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ kind: 'RW', name: 'RW 01 Sintetis' })
      .expect(201);

    const rw = labelRes.body.response_output.detail;
    expect(rw.boundary).toBeNull();
    expect(rw.areaSqm).toBeNull();
    expect(labelRes.headers.etag).toBe('"1"');

    // ~220m x 220m synthetic polygon (well under 1 km²)
    const polyRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        parentId: rw.id,
        kind: 'RT',
        name: 'RT 01 Sintetis',
        boundary: makeSquarePolygon(110.0, -7.0, 0.002),
      })
      .expect(201);

    const rt = polyRes.body.response_output.detail;
    expect(rt.boundary.type).toBe('MultiPolygon');
    expect(rt.areaSqm).toBeGreaterThan(40_000);
    expect(rt.areaWarning).toBe(false);

    // ~1.5 km x 1.5 km (~2.25 km²) triggers soft warning (>1 km² <=4 km²)
    const warnRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        kind: 'VILLAGE',
        name: 'Desa Besar Sintetis',
        boundary: makeSquarePolygon(110.0, -7.0, 0.015),
      })
      .expect(201);
    expect(warnRes.body.response_output.detail.areaWarning).toBe(true);
  });

  it('area_rejects_invalid_geometry_swapped_coords_and_caps', async () => {
    const t = await createTenant('invalid');

    // Swapped lat/lon
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        kind: 'RT',
        name: 'Swapped',
        boundary: makeSquarePolygon(-7.0, 110.0, 0.002),
      })
      .expect(422);

    // Self-intersecting bowtie (rejected by PostGIS ST_IsValid)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        kind: 'RT',
        name: 'Bowtie',
        boundary: {
          type: 'Polygon',
          coordinates: [
            [
              [110.0, -7.0],
              [110.002, -7.002],
              [110.002, -7.0],
              [110.0, -7.002],
              [110.0, -7.0],
            ],
          ],
        },
      })
      .expect(422);

    // >4 km² (~0.03° x 0.03° ≈ 11 km²)
    const capRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        kind: 'VILLAGE',
        name: 'Too Large',
        boundary: makeSquarePolygon(110.0, -7.0, 0.03),
      })
      .expect(422);
    expect(capRes.body.response_output.detail.error_code).toBe('PW-AREA-CAP-EXCEEDED');
  });

  it('area_prevents_self_and_descendant_cycles_and_enforces_if_match_409', async () => {
    const t = await createTenant('cycle');

    const aRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ kind: 'VILLAGE', name: 'A' })
      .expect(201);
    const areaA = aRes.body.response_output.detail.id as string;

    const bRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ parentId: areaA, kind: 'RW', name: 'B' })
      .expect(201);
    const areaB = bRes.body.response_output.detail.id as string;

    const cRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ parentId: areaB, kind: 'RT', name: 'C' })
      .expect(201);
    const areaC = cRes.body.response_output.detail.id as string;

    // Self parent -> 422 PW-AREA-CYCLE
    const selfRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/areas/${areaA}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({ parentId: areaA })
      .expect(422);
    expect(selfRes.body.response_output.detail.error_code).toBe('PW-AREA-CYCLE');

    // Reparent A under descendant C -> 422 PW-AREA-CYCLE
    const cycleRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/areas/${areaA}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({ parentId: areaC })
      .expect(422);
    expect(cycleRes.body.response_output.detail.error_code).toBe('PW-AREA-CYCLE');

    // Valid rename increments version
    const okRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/areas/${areaA}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'A Updated' })
      .expect(200);
    expect(okRes.body.response_output.detail.version).toBe(2);
    expect(okRes.headers.etag).toBe('"2"');

    // Stale If-Match -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/areas/${areaA}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'Stale' })
      .expect(409);
  });

  it('area_rejects_cross_workspace_parent_404_and_isolates_tenants', async () => {
    const tA = await createTenant('iso-a');
    const tB = await createTenant('iso-b');

    const bAreaRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tB.workspaceId}/areas`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tB.csrfToken)
      .send({ kind: 'RW', name: 'Secret RW B' })
      .expect(201);
    const bAreaId = bAreaRes.body.response_output.detail.id as string;

    // User A passing User B's areaId as parentId -> 404 anti-enumeration
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/areas`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ parentId: bAreaId, kind: 'RT', name: 'Cross Tenant Child' })
      .expect(404);

    // User A listing own areas sees nothing from B
    const listA = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tA.workspaceId}/areas`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(200);
    expect(listA.body.response_output.list.content).toHaveLength(0);

    // User A patching User B's area inside A's workspace route -> 404
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/areas/${bAreaId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ name: 'Hijack' })
      .expect(404);
  });
});
