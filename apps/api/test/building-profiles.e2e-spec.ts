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

describe('Building profiles, non-residential notes/photos, search, insights & safe reclassify (E2E)', () => {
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
    const email = `bprof-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  async function createPointBuilding(
    tenant: { sessionCookie: string; csrfToken: string; workspaceId: string },
    classification: string,
    label: string,
    lonOffset = 0,
  ) {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tenant.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${tenant.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tenant.csrfToken)
      .send({
        classification,
        mappingMethod: 'MANUAL_MARKER',
        label,
        geometry: { type: 'Point', coordinates: [110.001 + lonOffset, -7.001] },
      })
      .expect(201);
    return res.body.response_output.detail as {
      id: string;
      version: number;
      houseId: string | null;
      classification: string;
    };
  }

  it('supports non-residential profiles, photos, author-only notes, search, and separate insights counts', async () => {
    const owner = await createTenant('owner');
    const outsider = await createTenant('outsider');

    const mosque = await createPointBuilding(owner, 'RELIGIOUS', 'Masjid Contoh', 0.0001);
    const shop = await createPointBuilding(owner, 'COMMERCIAL', 'Warung Contoh', 0.0002);
    const house = await createPointBuilding(owner, 'RESIDENTIAL', 'Rumah Contoh', 0.0003);
    expect(mosque.houseId).toBeNull();
    expect(shop.houseId).toBeNull();
    expect(house.houseId).toBeTruthy();

    // Upsert religious building profile
    const createdProf = await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${owner.workspaceId}/buildings/${mosque.id}/profile`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        categorySubtype: 'Masjid',
        operationalStatus: 'ACTIVE',
        operatingHours: 'Sholat 5 waktu',
        contactLabel: 'DKM Contoh',
        shortDescription: 'Tempat ibadah lingkungan sintetis',
      })
      .expect(200);
    expect(createdProf.body.response_output.detail.categorySubtype).toBe('Masjid');
    expect(createdProf.body.response_output.detail.version).toBe(1);

    // Stale If-Match returns 409
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${owner.workspaceId}/buildings/${mosque.id}/profile`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"99"')
      .send({ operationalStatus: 'INACTIVE' })
      .expect(409);

    // Valid If-Match updates cleanly
    const updatedProf = await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${owner.workspaceId}/buildings/${mosque.id}/profile`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"1"')
      .send({
        categorySubtype: 'Masjid',
        operationalStatus: 'UNDER_RENOVATION',
        operatingHours: 'Sholat 5 waktu',
        contactLabel: 'DKM Contoh',
        shortDescription: 'Renovasi serambi sintetis',
      })
      .expect(200);
    expect(updatedProf.body.response_output.detail.version).toBe(2);

    // Cross-tenant GET/PUT returns 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${outsider.workspaceId}/buildings/${mosque.id}/profile`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);

    // Building-level private photo upload on COMMERCIAL shop
    const jpegBuf = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 20, g: 120, b: 80 } },
    })
      .jpeg()
      .toBuffer();

    const photoRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/buildings/${shop.id}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('file', jpegBuf, 'shop.jpg')
      .expect(201);
    const photoId = photoRes.body.response_output.detail.id as string;
    expect(photoRes.body.response_output.detail.houseId).toBeNull();
    expect(photoRes.body.response_output.detail.buildingId).toBe(shop.id);

    const stream = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${owner.workspaceId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(stream.headers['cache-control']).toContain('private');
    expect(stream.headers['cache-control']).toContain('no-store');
    expect(stream.headers['x-content-type-options']).toBe('nosniff');

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${outsider.workspaceId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);

    // Building-level private note on RELIGIOUS mosque
    const noteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/buildings/${mosque.id}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'Catatan pribadi jadwal kerja bakti masjid' })
      .expect(201);
    expect(noteRes.body.response_output.detail.houseId).toBeNull();
    expect(noteRes.body.response_output.detail.buildingId).toBe(mosque.id);

    // Search matches building profile & building-level note
    const searchProf = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${owner.workspaceId}/search?q=Renovasi`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(
      (searchProf.body.response_output.detail.items as Array<{ buildingId: string }>).some(
        (i) => i.buildingId === mosque.id,
      ),
    ).toBe(true);

    const searchNote = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${owner.workspaceId}/search?q=bakti`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(
      (searchNote.body.response_output.detail.items as Array<{ kind: string; buildingId: string }>).some(
        (i) => i.kind === 'NOTE' && i.buildingId === mosque.id,
      ),
    ).toBe(true);

    // Insights keeps recognition denominator strictly RESIDENTIAL (1 house) and exposes buildingTypeCounts
    const insights = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${owner.workspaceId}/insights/summary`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const summary = insights.body.response_output.detail as {
      registeredHouses: number;
      knownPercent: number;
      buildingTypeCounts: Array<{ classification: string; count: number }>;
    };
    expect(summary.registeredHouses).toBe(1);
    expect(summary.knownPercent).toBe(0);
    expect(summary.buildingTypeCounts).toEqual(
      expect.arrayContaining([
        { classification: 'COMMERCIAL', count: 1 },
        { classification: 'RELIGIOUS', count: 1 },
        { classification: 'RESIDENTIAL', count: 1 },
      ]),
    );

    // Delete uploaded photo cleanly from disk
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${owner.workspaceId}/photos/${photoId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);
  });

  it('requires confirmation to convert an empty RESIDENTIAL building and blocks when dependent records exist', async () => {
    const owner = await createTenant('reclass');
    const emptyHouseBld = await createPointBuilding(owner, 'RESIDENTIAL', 'Salah Pilih Warung', 0.0001);

    // Without confirmation -> 409 PW-RECLASSIFY-CONFIRM-REQUIRED
    const confirmReq = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/buildings/${emptyHouseBld.id}/classify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${emptyHouseBld.version}"`)
      .send({ classification: 'COMMERCIAL', label: 'Warung Pecel Lele Sintetis' })
      .expect(409);
    expect(confirmReq.body.response_output.detail.error_code).toBe(
      'PW-RECLASSIFY-CONFIRM-REQUIRED',
    );

    // With confirmation -> succeeds & archives empty house
    const converted = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/buildings/${emptyHouseBld.id}/classify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${emptyHouseBld.version}"`)
      .send({
        classification: 'COMMERCIAL',
        label: 'Warung Pecel Lele Sintetis',
        confirmArchiveEmptyHouse: true,
      })
      .expect(200);
    expect(converted.body.response_output.detail.classification).toBe('COMMERCIAL');
    expect(converted.body.response_output.detail.houseId).toBeNull();

    // House with a note must remain blocked even with confirmArchiveEmptyHouse: true
    const occupiedHouseBld = await createPointBuilding(owner, 'RESIDENTIAL', 'Rumah Bernote', 0.0002);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/houses/${occupiedHouseBld.houseId}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'Catatan penting penghuni' })
      .expect(201);

    const blocked = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${owner.workspaceId}/buildings/${occupiedHouseBld.id}/classify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${occupiedHouseBld.version}"`)
      .send({ classification: 'COMMERCIAL', confirmArchiveEmptyHouse: true })
      .expect(409);
    expect(blocked.body.response_output.detail.error_code).toBe('PW-RECLASSIFY-BLOCKED');
  });
});
