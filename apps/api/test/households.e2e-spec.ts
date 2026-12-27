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

describe('Households, occupancy history & family members (E2E)', () => {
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

  async function createTenantAndTwoHouses(label: string) {
    const email = `hh-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

    const h1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/buildings`)
      .set('Cookie', `pw_session=${sessionCookie}`)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
        label: 'House 1',
      })
      .expect(201);

    const h2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/buildings`)
      .set('Cookie', `pw_session=${sessionCookie}`)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.002, -7.002] },
        label: 'House 2',
      })
      .expect(201);

    return {
      userId,
      csrfToken,
      sessionCookie,
      workspaceId,
      bld1Id: h1.body.response_output.detail.id as string,
      house1Id: h1.body.response_output.detail.houseId as string,
      house2Id: h2.body.response_output.detail.houseId as string,
    };
  }

  it('multiple_households_atomic_move_preserves_history_and_blocks_vacant_and_archive', async () => {
    const tA = await createTenantAndTwoHouses('a');
    const tB = await createTenantAndTwoHouses('b');

    // Add 2 active households on house 1 (BR-08 allows multiple per house)
    const hh1Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/houses/${tA.house1Id}/households`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ label: 'KK Sintetis 1', relation: 'OWNER', startOn: '2026-01-01' })
      .expect(201);
    const hh1Id = hh1Res.body.response_output.detail.id as string;

    const hh2Res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/houses/${tA.house1Id}/households`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ label: 'KK Sintetis 2', relation: 'TENANT', startOn: '2026-02-01' })
      .expect(201);
    const hh2Id = hh2Res.body.response_output.detail.id as string;

    const list1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tA.workspaceId}/houses/${tA.house1Id}/households`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .expect(200);
    expect(list1.body.response_output.list.content).toHaveLength(2);

    // Active occupancy blocks setting house VACANT -> 409
    const vacantBlock = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/houses/${tA.house1Id}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ occupancyStatus: 'VACANT' })
      .expect(409);
    expect(vacantBlock.body.response_output.detail.error_code).toBe('PW-OCCUPANCY-VACANT-CONFLICT');

    // Active occupancy blocks archiving building -> 409
    const archiveBlock = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/buildings/${tA.bld1Id}/archive`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .expect(409);
    expect(archiveBlock.body.response_output.detail.error_code).toBe('PW-ACTIVE-OCCUPANCY-EXISTS');

    // Move hh1 to foreign house2 of tenant B -> 404
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/households/${hh1Id}/move`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ targetHouseId: tB.house1Id, startOn: '2026-06-01', relation: 'TENANT' })
      .expect(404);

    // Atomic move hh1 from house1 -> house2 closes old holding without deleting history
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/households/${hh1Id}/move`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ targetHouseId: tA.house2Id, startOn: '2026-06-01', relation: 'TENANT' })
      .expect(200);

    const historyRows = await dataSource.query<
      Array<{ house_id: string; start_on: string; end_on: string | null }>
    >(
      `SELECT house_id, start_on::text, end_on::text FROM house_holdings WHERE household_id = $1 ORDER BY start_on ASC`,
      [hh1Id],
    );
    expect(historyRows).toHaveLength(2);
    expect(historyRows[0]?.house_id).toBe(tA.house1Id);
    expect(historyRows[0]?.end_on).toBe('2026-06-01');
    expect(historyRows[1]?.house_id).toBe(tA.house2Id);
    expect(historyRows[1]?.end_on).toBeNull();

    // End hh2 occupancy without deleting history -> now house1 can be set VACANT
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/households/${hh2Id}/end-occupancy`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .send({ endOn: '2026-07-01' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${tA.workspaceId}/houses/${tA.house1Id}`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('If-Match', '"1"')
      .send({ occupancyStatus: 'VACANT' })
      .expect(200);
  });

  it('members_allow_unknown_names_enforce_single_head_and_soft_archive', async () => {
    const t = await createTenantAndTwoHouses('members');

    const hhRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/houses/${t.house1Id}/households`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ label: 'KK Member Test' })
      .expect(201);
    const hhId = hhRes.body.response_output.detail.id as string;

    // Unknown name allowed (no mandatory NIK/KK/name)
    const mAnon = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/households/${hhId}/members`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ nickname: 'Pak RT Synth', isHead: true })
      .expect(201);
    const mAnonId = mAnon.body.response_output.detail.id as string;

    // Second active head rejected -> 409 PW-DUPLICATE-HEAD
    const dupHead = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/households/${hhId}/members`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .send({ displayName: 'Second Head', isHead: true })
      .expect(409);
    expect(dupHead.body.response_output.detail.error_code).toBe('PW-DUPLICATE-HEAD');

    // Soft-archive head -> row stays archived_at NOT NULL
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${t.workspaceId}/members/${mAnonId}`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('If-Match', '"1"')
      .expect(200);

    const dbRow = await dataSource.query<Array<{ archived_at: Date | null }>>(
      `SELECT archived_at FROM family_members WHERE id = $1`,
      [mAnonId],
    );
    expect(dbRow[0]?.archived_at).not.toBeNull();
  });
});
