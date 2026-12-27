import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, CSRF_HEADER_NAME, VIEWPORT_MAX_BUILDINGS } from '@petawarga/contracts';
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

describe('Buildings viewport & manual geometry (E2E)', () => {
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
    const email = `bld-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  it('validates_geometry_type_and_upgrades_marker_to_polygon_preserving_identity', async () => {
    const t = await createTenant('upgrade');

    // Marker rejecting Polygon -> 422
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: SAMPLE_POLYGON,
      })
      .expect(422);

    // Valid MANUAL_MARKER -> REGISTERED
    const markerRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.0012, -7.0012] },
        label: 'Synthetic House 1',
      })
      .expect(201);

    const building = markerRes.body.response_output.detail;
    expect(building.state).toBe('REGISTERED');
    expect(building.mappingMethod).toBe('MANUAL_MARKER');
    expect(markerRes.headers.etag).toBe('"1"');

    // Upgrade marker -> polygon under EXACT SAME building ID
    const upgradeRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/buildings/${building.id}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({
        mappingMethod: 'MANUAL_POLYGON',
        geometry: SAMPLE_POLYGON,
      })
      .expect(200);

    const upgraded = upgradeRes.body.response_output.detail;
    expect(upgraded.id).toBe(building.id);
    expect(upgraded.mappingMethod).toBe('MANUAL_POLYGON');
    expect(upgraded.geometry.type).toBe('Polygon');
    expect(upgraded.version).toBe(2);
    expect(upgradeRes.headers.etag).toBe('"2"');

    // Stale If-Match -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${t.workspaceId}/buildings/${building.id}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .send({ label: 'Stale' })
      .expect(409);
  });

  it('viewport_enforces_bbox_cap_422_and_sets_truncated_over_500', async () => {
    const t = await createTenant('cap');

    // Oversized bbox (>0.02° span) -> 422
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${t.workspaceId}/buildings?bbox=109.98,-7.02,110.02,-6.98`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .expect(422);

    // Seed 501 synthetic marker buildings directly in DB inside bbox
    await dataSource.query(
      `
        INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
        SELECT
          gen_random_uuid(),
          $1::uuid,
          'REGISTERED',
          'RESIDENTIAL',
          'MANUAL_MARKER',
          ST_SetSRID(ST_MakePoint(110.000 + (g * 0.00001), -7.000 - (g * 0.00001)), 4326)
        FROM generate_series(1, 501) AS g
      `,
      [t.workspaceId],
    );

    const viewRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${t.workspaceId}/buildings?bbox=109.995,-7.01,110.01,-6.995`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .expect(200);

    const payload = viewRes.body.response_output.detail;
    expect(payload.truncated).toBe(true);
    expect(payload.items).toHaveLength(VIEWPORT_MAX_BUILDINGS);
  });

  it('rejects_foreign_areaId_and_foreign_buildingId_with_404', async () => {
    const tA = await createTenant('iso-a');
    const tB = await createTenant('iso-b');

    const areaBRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tB.workspaceId}/areas`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tB.csrfToken)
      .send({ kind: 'RT', name: 'Area B Secret' })
      .expect(201);
    const areaBId = areaBRes.body.response_output.detail.id as string;

    const bldBRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tB.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tB.csrfToken)
      .send({
        areaId: areaBId,
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
      })
      .expect(201);
    const bldBId = bldBRes.body.response_output.detail.id as string;

    // User A passing B's areaId -> 404
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({
        areaId: areaBId,
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
      })
      .expect(404);

    // User A querying viewport with B's areaId -> 404
    await request(app.getHttpServer())
      .get(
        `/api/v1/workspaces/${tA.workspaceId}/buildings?bbox=109.995,-7.01,110.01,-6.995&areaId=${areaBId}`,
      )
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(404);

    // User A fetching B's buildingId -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tA.workspaceId}/buildings/${bldBId}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(404);
  });
});
