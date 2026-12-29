import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, CSRF_HEADER_NAME, MAX_PHOTO_BYTES } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

describe('Secure house photos & scoped search (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let storageDir: string;
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    storageDir = await mkdtemp(join(tmpdir(), 'pw-photos-test-'));
    process.env.PHOTO_STORAGE_DIR = storageDir;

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
    if (storageDir) {
      await rm(storageDir, { recursive: true, force: true });
    }
    delete process.env.PHOTO_STORAGE_DIR;
  });

  async function createTenant(label: string) {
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

  it('strips EXIF GPS, enforces private headers, rejects malicious/oversized files, isolates tenants, and scopes search', async () => {
    const a = await createTenant('a');
    const b = await createTenant('b');

    const bld = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/buildings`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.02, -7.02] },
        label: 'Rumah Anggrek',
      })
      .expect(201);
    const buildingId = bld.body.response_output.detail.id as string;
    const houseId = bld.body.response_output.detail.houseId as string;

    // 1. Reject spoofed SVG renamed .jpg
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${houseId}/photos`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .attach('file', Buffer.from('<svg><script>alert(1)</script></svg>'), {
        filename: 'evil.jpg',
        contentType: 'image/jpeg',
      })
      .expect(422);

    // 2. Reject oversized file (>4 MB)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${houseId}/photos`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .attach('file', Buffer.alloc(MAX_PHOTO_BYTES + 1024, 0xaa), {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
      })
      .expect(413);

    // 3. Upload valid JPEG with EXIF GPS metadata -> metadata stripped
    const jpegWithExif = await sharp({
      create: { width: 20, height: 15, channels: 3, background: { r: 20, g: 110, b: 60 } },
    })
      .jpeg()
      .withExif({
        IFD0: { Make: 'SynthPhone' },
        IFD3: { GPSLatitudeRef: 'S', GPSLongitudeRef: 'E' },
      })
      .toBuffer();

    const uploadRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${houseId}/photos`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .attach('file', jpegWithExif, {
        filename: 'house.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    const photoId = uploadRes.body.response_output.detail.id as string;
    expect(uploadRes.body.response_output.detail.objectKey).toBeUndefined();

    // Fetch content: verify private no-store cache headers & EXIF stripped
    const contentRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(contentRes.headers['content-type']).toContain('image/webp');
    expect(contentRes.headers['cache-control']).toContain('private');
    expect(contentRes.headers['cache-control']).toContain('no-store');
    expect(contentRes.headers['x-content-type-options']).toBe('nosniff');
    const fetchedMeta = await sharp(contentRes.body as Buffer).metadata();
    expect(fetchedMeta.format).toBe('webp');
    expect(fetchedMeta.exif).toBeUndefined();

    // 4. Cross-tenant photo metadata, content, and delete all return 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/houses/${houseId}/photos`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${a.workspaceId}/photos/${photoId}`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .set(CSRF_HEADER_NAME, b.csrfToken)
      .expect(404);

    // Delete photo as owner -> content returns 404
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${a.workspaceId}/photos/${photoId}`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(404);

    // 5. Scoped search: matches house + note for A, returns empty for B's workspace
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${a.workspaceId}/houses/${houseId}/my-notes`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .set(CSRF_HEADER_NAME, a.csrfToken)
      .send({ body: 'KeywordRahasia99 di dekat taman' })
      .expect(201);

    const searchA = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/search?q=Anggrek`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(searchA.body.response_output.detail.items.length).toBeGreaterThanOrEqual(1);
    expect(searchA.body.response_output.detail.items[0]).toMatchObject({
      buildingId,
      houseId,
      center: [110.02, -7.02],
    });

    const searchNoteA = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${a.workspaceId}/search?q=KeywordRahasia99`)
      .set('Cookie', `pw_session=${a.sessionCookie}`)
      .expect(200);
    expect(searchNoteA.body.response_output.detail.items).toHaveLength(1);
    expect(searchNoteA.body.response_output.detail.items[0].kind).toBe('NOTE');

    const searchB = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${b.workspaceId}/search?q=KeywordRahasia99`)
      .set('Cookie', `pw_session=${b.sessionCookie}`)
      .expect(200);
    expect(searchB.body.response_output.detail.items).toHaveLength(0);
  });
});
