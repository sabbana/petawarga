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

describe('Insights summary (E2E)', () => {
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
    const email = `ins-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  it('returns 0% on empty workspace, excludes candidates/ignored/archived, counts active households, and enforces 404 isolation', async () => {
    const a = await createTenant('a');
    const b = await createTenant('b');

    // Empty workspace -> 0%
    const empty = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/insights/summary`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(empty.body.response_output.detail).toMatchObject({
      registeredHouses: 0,
      candidateCount: 0,
      occupiedHouses: 0,
      vacantHouses: 0,
      unknownOccupancyHouses: 0,
      totalActiveHouseholds: 0,
      knownCount: 0,
      partialCount: 0,
      unknownRecognitionCount: 0,
      knownPercent: 0,
    });

    // Two registered residential houses (one OCCUPIED+KNOWN with 1 active household, one VACANT+UNKNOWN)
    const b1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.01, -7.01] },
        label: 'H1',
      })
      .expect(201);
    const h1Id = b1.body.response_output.detail.houseId as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/houses/${h1Id}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ occupancyStatus: 'OCCUPIED' })
      .expect(200);
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${a.workspaceId}/houses/${h1Id}/my-recognition`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ status: 'KNOWN' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${h1Id}/households`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ label: 'Active Family', relation: 'OWNER', startOn: '2026-01-01' })
      .expect(201);

    const b2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.02, -7.02] },
        label: 'H2',
      })
      .expect(201);
    const h2Id = b2.body.response_output.detail.houseId as string;
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${a.workspaceId}/houses/${h2Id}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ occupancyStatus: 'VACANT' })
      .expect(200);

    // One archived house (excluded)
    const b3 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.03, -7.03] },
        label: 'Archived',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings/${b3.body.response_output.detail.id}/archive`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set('If-Match', '"1"')
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .expect(200);

    // One CANDIDATE and one IGNORED building directly
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
       VALUES
         ($1, $3, 'CANDIDATE', 'UNKNOWN', 'PROVIDER', ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[110.04,-7.04],[110.041,-7.04],[110.041,-7.041],[110.04,-7.041],[110.04,-7.04]]]}'), 4326)),
         ($2, $3, 'IGNORED', 'UNKNOWN', 'PROVIDER', ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[110.05,-7.05],[110.051,-7.05],[110.051,-7.051],[110.05,-7.051],[110.05,-7.05]]]}'), 4326))`,
      [randomUUID(), randomUUID(), a.workspaceId],
    );

    const summary = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/insights/summary`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(summary.body.response_output.detail).toMatchObject({
      registeredHouses: 2,
      candidateCount: 1,
      occupiedHouses: 1,
      vacantHouses: 1,
      unknownOccupancyHouses: 0,
      totalActiveHouseholds: 1,
      knownCount: 1,
      partialCount: 0,
      unknownRecognitionCount: 1,
      knownPercent: 50,
    });

    // Cross-tenant 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/insights/summary`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .expect(404);
  });
});
