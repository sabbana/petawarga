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

describe('Private notes & personal recognition (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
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
    const email = `rec-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  it('returns 0% insights on empty workspace, excludes candidates/archived, atomically switches isHome, and hard-deletes notes', async () => {
    const a = await createTenant('a');
    const b = await createTenant('b');

    // Empty denominator returns 0% (never NaN/null)
    const emptyInsights = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/insights/recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(emptyInsights.body.response_output.detail).toMatchObject({
      totalHouses: 0,
      knownCount: 0,
      partialCount: 0,
      unknownCount: 0,
      knownPercent: 0,
    });

    // Create two registered residential houses + one archived house + one CANDIDATE building directly
    const b1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
        label: 'House A',
      })
      .expect(201);
    const bld1Id = b1.body.response_output.detail.id as string;
    const house1Id = b1.body.response_output.detail.houseId as string;

    const b2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.002, -7.002] },
        label: 'House B',
      })
      .expect(201);
    const bld2Id = b2.body.response_output.detail.id as string;
    const house2Id = b2.body.response_output.detail.houseId as string;

    const b3 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.003, -7.003] },
        label: 'To Archive',
      })
      .expect(201);
    const bld3Id = b3.body.response_output.detail.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings/${bld3Id}/archive`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .expect(200);

    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
       VALUES ($1, $2, 'CANDIDATE', 'UNKNOWN', 'PROVIDER',
         ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[110.004,-7.004],[110.0042,-7.004],[110.0042,-7.0042],[110.004,-7.0042],[110.004,-7.004]]]}'), 4326))`,
      [randomUUID(), a.workspaceId],
    );

    // Default recognition is UNKNOWN
    const defaultRec = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}/my-recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(defaultRec.body.response_output.detail).toMatchObject({
      houseId: house1Id,
      status: 'UNKNOWN',
      isHome: false,
    });

    // Set house1 as KNOWN + isHome=true; verify independent from occupancyStatus (can still set house1 VACANT with no active holding)
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}/my-recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ status: 'KNOWN', isHome: true })
      .expect(200);

    const vacantHouse = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ occupancyStatus: 'VACANT' })
      .expect(200);
    expect(vacantHouse.body.response_output.detail.occupancyStatus).toBe('VACANT');

    // Add active household on house2 -> VACANT conflict (409) still enforced, while recognition works independently
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${house2Id}/households`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ label: 'Family Synth', relation: 'OWNER', startOn: '2026-01-01' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/houses/${house2Id}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ occupancyStatus: 'VACANT' })
      .expect(409);

    // Move isHome to house2 atomically clears isHome on house1
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${a.workspaceId}/houses/${house2Id}/my-recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ status: 'PARTIAL', isHome: true })
      .expect(200);

    const h1After = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}/my-recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(h1After.body.response_output.detail).toMatchObject({
      status: 'KNOWN',
      isHome: false,
    });

    // Viewport returns actor-scoped recognition & isHome
    const vp = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/buildings?bbox=110.000,-7.005,110.006,-7.000`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    const items = vp.body.response_output.detail.items as Array<{
      buildingId: string;
      recognition: string | null;
      isHome: boolean;
    }>;
    expect(items.find((i) => i.buildingId === bld1Id)).toMatchObject({
      recognition: 'KNOWN',
      isHome: false,
    });
    expect(items.find((i) => i.buildingId === bld2Id)).toMatchObject({
      recognition: 'PARTIAL',
      isHome: true,
    });

    // Insights exclude candidate and archived house (totalHouses = 2, known = 1 => 50%)
    const insights = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/insights/recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(insights.body.response_output.detail).toMatchObject({
      totalHouses: 2,
      knownCount: 1,
      partialCount: 1,
      unknownCount: 0,
      knownPercent: 50,
    });

    // Private note lifecycle: create, update with If-Match 409, cross-tenant 404, hard delete
    const noteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}/my-notes`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ body: 'Catatan sintetis pertama' })
      .expect(201);
    const noteId = noteRes.body.response_output.detail.id as string;

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/houses/${house1Id}/my-notes`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/my-notes/${noteId}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"9"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ body: 'Stale' })
      .expect(409);

    const updatedNote = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/my-notes/${noteId}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ body: 'Catatan sintetis diperbarui' })
      .expect(200);
    expect(updatedNote.body.response_output.detail.version).toBe(2);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${a.workspaceId}/my-notes/${noteId}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .expect(200);

    const dbRows = await dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM house_notes WHERE id = $1`,
      [noteId],
    );
    expect(dbRows).toHaveLength(0);
  });
});
