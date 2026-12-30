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

describe('Phase 4 Public Incidents & Hazard Layer (I01–I08 E2E)', () => {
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
    const email = `inc-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label} SecretName` })
      .expect(201);

    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);
    return { userId, email, csrfToken, sessionCookie };
  }

  it('enforces I01–I08: verification gate, Point/Polygon/LineString validation, category TTL & history, EXIF-stripped opt-in photos, strict zero-PII public JSON, instant revoke, and cross-tenant 404', async () => {
    const owner = await register('owner');
    const editor = await register('editor');
    const outsider = await register('outsider');

    // 1. Create workspace, add private residential house + private note to verify strict isolation (BR-18 / I06).
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'RW Synth Kejadian' })
      .expect(201);
    const ws = wsRes.body.response_output.detail;

    const privateHouseRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'SecretPrivateResidence99',
        geometry: { type: 'Point', coordinates: [110.005, -7.005] },
      })
      .expect(201);
    const houseId = privateHouseRes.body.response_output.detail.houseId as string;

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/houses/${houseId}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'TOP_SECRET_RESIDENT_NOTE_DO_NOT_LEAK' })
      .expect(201);

    // 2. Verify OWNER can create an incident share link EVEN IN PRIVATE workspace mode (D36).
    const shareRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incident-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlHours: 24 })
      .expect(201);
    const shareToken = shareRes.body.response_output.detail.shareToken as string;
    const shareId = shareRes.body.response_output.detail.share.id as string;

    // Upgrade to SHARED so we can invite an EDITOR to test I01 (REPORTED -> VERIFIED gate).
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
      .send({ role: 'EDITOR', expiresInHours: 24 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ token: invRes.body.response_output.detail.inviteToken })
      .expect(200);

    // I07: Non-owner (EDITOR) cannot create or list incident share links (403).
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incident-shares`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ ttlHours: 24 })
      .expect(403);

    // I03: Reject invalid geometries (1-point LineString & self-intersecting bowtie Polygon) with 422.
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        category: 'ROAD_BLOCKED',
        title: 'Bad Line',
        geometry: { type: 'LineString', coordinates: [[110.001, -7.001]] },
      })
      .expect(422);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        category: 'FLOOD',
        title: 'Bowtie Invalid Polygon',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [110.001, -7.001],
              [110.002, -7.002],
              [110.002, -7.001],
              [110.001, -7.002],
              [110.001, -7.001],
            ],
          ],
        },
      })
      .expect(422);

    // I02 + I03: OWNER creates Polygon flood (48h TTL) & LineString bridge collapse (720h TTL) -> auto-VERIFIED.
    const floodRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        category: 'FLOOD',
        severity: 'HIGH',
        title: 'Banjir Gang Utara',
        description: 'Air setinggi lutut, gunakan jalur timur.',
        waterDepthCm: 45,
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [110.001, -7.001],
              [110.002, -7.001],
              [110.002, -7.002],
              [110.001, -7.002],
              [110.001, -7.001],
            ],
          ],
        },
      })
      .expect(201);
    const flood = floodRes.body.response_output.detail;
    expect(flood.status).toBe('VERIFIED');
    expect(flood.waterDepthCm).toBe(45);
    const floodTtlHours =
      (new Date(flood.expiresAt).getTime() - new Date(flood.createdAt).getTime()) / 3_600_000;
    expect(floodTtlHours).toBeGreaterThan(47.5);
    expect(floodTtlHours).toBeLessThan(48.5);

    const bridgeRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        category: 'BRIDGE_COLLAPSE',
        severity: 'CRITICAL',
        title: 'Jembatan Sungai Ambruk',
        geometry: {
          type: 'LineString',
          coordinates: [
            [110.003, -7.001],
            [110.0035, -7.0015],
          ],
        },
      })
      .expect(201);
    const bridge = bridgeRes.body.response_output.detail;
    expect(bridge.status).toBe('VERIFIED');
    const bridgeTtlHours =
      (new Date(bridge.expiresAt).getTime() - new Date(bridge.createdAt).getTime()) / 3_600_000;
    expect(bridgeTtlHours).toBeGreaterThan(719);

    // I01: EDITOR creates Point fallen tree -> REPORTED (hidden from public until OWNER verifies).
    const treeRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({
        category: 'FALLEN_TREE',
        severity: 'MEDIUM',
        title: 'Pohon Tumbang Depan Pos',
        geometry: { type: 'Point', coordinates: [110.004, -7.002] },
      })
      .expect(201);
    const tree = treeRes.body.response_output.detail;
    expect(tree.status).toBe('REPORTED');

    // Public read BEFORE verification: must contain ONLY flood & bridge (NOT tree), ZERO PII/IDs (I01, I02, I06).
    const pubBefore = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    expect(pubBefore.headers['cache-control']).toBe('no-store');
    expect(pubBefore.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(pubBefore.headers['x-content-type-options']).toBe('nosniff');
    expect(pubBefore.headers['referrer-policy']).toBe('no-referrer');

    const pubBeforeJson = JSON.stringify(pubBefore.body);
    const pubBeforeItems = pubBefore.body.response_output.detail.items as Array<{
      title: string;
      photoUrls: string[];
    }>;
    expect(pubBeforeItems.map((i) => i.title)).toContain('Banjir Gang Utara');
    expect(pubBeforeItems.map((i) => i.title)).toContain('Jembatan Sungai Ambruk');
    expect(pubBeforeItems.map((i) => i.title)).not.toContain('Pohon Tumbang Depan Pos');

    // Strict zero-PII / zero-ID / zero-residential assertions (I06 / BR-18 / BR-20).
    expect(pubBeforeJson).not.toContain(ws.id);
    expect(pubBeforeJson).not.toContain(flood.id);
    expect(pubBeforeJson).not.toContain(bridge.id);
    expect(pubBeforeJson).not.toContain(owner.userId);
    expect(pubBeforeJson).not.toContain(owner.email);
    expect(pubBeforeJson).not.toContain('SecretName');
    expect(pubBeforeJson).not.toContain('SecretPrivateResidence99');
    expect(pubBeforeJson).not.toContain('TOP_SECRET_RESIDENT_NOTE_DO_NOT_LEAK');

    // EDITOR cannot self-verify (403); OWNER verifies tree -> now visible publicly (I01).
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${tree.id}/verify`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .set('If-Match', `"${tree.version}"`)
      .expect(403);

    const verifiedTreeRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${tree.id}/verify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${tree.version}"`)
      .expect(200);
    expect(verifiedTreeRes.body.response_output.detail.status).toBe('VERIFIED');

    const pubAfterVerify = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    expect(
      (pubAfterVerify.body.response_output.detail.items as Array<{ title: string }>).map(
        (i) => i.title,
      ),
    ).toContain('Pohon Tumbang Depan Pos');

    // I05: Upload photo with EXIF metadata -> default public_visible=false -> public 404 until opt-in; EXIF stripped!
    const jpegWithExif = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 220, g: 40, b: 40 } },
    })
      .withExif({
        IFD0: { ImageDescription: 'SENSITIVE_GPS_EXIF_MARKER' },
      })
      .jpeg()
      .toBuffer();
    expect(jpegWithExif.toString('latin1')).toContain('SENSITIVE_GPS_EXIF_MARKER');

    // Reject spoofed SVG upload with 422.
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${flood.id}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('file', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
        filename: 'evil.svg',
        contentType: 'image/svg+xml',
      })
      .expect(422);

    const photoRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${flood.id}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('file', jpegWithExif, { filename: 'flood.jpg', contentType: 'image/jpeg' })
      .expect(201);
    const photo = photoRes.body.response_output.detail;
    expect(photo.publicVisible).toBe(false);

    // Public photo MUST return 404 while publicVisible === false.
    await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}/photos/${photo.id}`)
      .expect(404);

    // EDITOR cannot opt-in public visibility (403).
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/incident-photos/${photo.id}/visibility`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ publicVisible: true })
      .expect(403);

    // OWNER opts in public visibility -> public photo returns 200 with EXIF stripped & private headers!
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/incident-photos/${photo.id}/visibility`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ publicVisible: true })
      .expect(200);

    const pubPhotoRes = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}/photos/${photo.id}`)
      .expect(200);
    expect(pubPhotoRes.headers['content-type']).toContain('image/webp');
    expect(pubPhotoRes.headers['cache-control']).toBe('private, no-store, max-age=0');
    expect(pubPhotoRes.headers['x-content-type-options']).toBe('nosniff');
    expect(pubPhotoRes.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(Buffer.from(pubPhotoRes.body).toString('latin1')).not.toContain(
      'SENSITIVE_GPS_EXIF_MARKER',
    );

    // I04: Resolve flood AND expire bridge -> both vanish from public, stay in internal history!
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${flood.id}/resolve`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${flood.version}"`)
      .expect(200);

    await dataSource.query(
      `UPDATE incident_reports SET expires_at = now() - interval '1 hour' WHERE id = $1`,
      [bridge.id],
    );

    // Photo of resolved flood must immediately 404 on public endpoint too!
    await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}/photos/${photo.id}`)
      .expect(404);

    const pubAfterResolve = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    const remainingPublicTitles = (
      pubAfterResolve.body.response_output.detail.items as Array<{ title: string }>
    ).map((i) => i.title);
    expect(remainingPublicTitles).not.toContain('Banjir Gang Utara');
    expect(remainingPublicTitles).not.toContain('Jembatan Sungai Ambruk');
    expect(remainingPublicTitles).toContain('Pohon Tumbang Depan Pos');

    const historyRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents?scope=history`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const historyTitles = (
      historyRes.body.response_output.list.content as Array<{ title: string }>
    ).map((i) => i.title);
    expect(historyTitles).toContain('Banjir Gang Utara');
    expect(historyTitles).toContain('Jembatan Sungai Ambruk');

    // I08: Cross-tenant outsider gets 404 anti-enumeration everywhere.
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents/${flood.id}`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incident-photos/${photo.id}/content`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws.id}/incident-shares/${shareId}`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .set(CSRF_HEADER_NAME, outsider.csrfToken)
      .expect(404);

    // I07: Instant revoke invalidates public link immediately.
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws.id}/incident-shares/${shareId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(404);
  });

  it('enforces I09 (D39): opt-in anonymous citizen submissions, honeypot rejection, admin verification gate, EXIF-stripped private photo, and strict zero-leak of reporterLabel', async () => {
    const owner = await register('anon-owner');
    const outsider = await register('anon-outsider');

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'RW Synth Lapor Warga' })
      .expect(201);
    const ws = wsRes.body.response_output.detail;

    // 1. Default share link has allowPublicSubmissions = false.
    const shareRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incident-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlHours: 24 })
      .expect(201);
    const shareId = shareRes.body.response_output.detail.share.id as string;
    const shareToken = shareRes.body.response_output.detail.shareToken as string;
    expect(shareRes.body.response_output.detail.share.allowPublicSubmissions).toBe(false);

    // Submitting while disabled must be rejected with 403.
    await request(app.getHttpServer())
      .post(`/api/v1/public/incidents/${shareToken}/submissions`)
      .field('category', 'FLOOD')
      .field('title', 'Banjir Saat Nonaktif')
      .field('lon', '110.002')
      .field('lat', '-7.002')
      .expect(403);

    // Cross-tenant outsider cannot toggle share link (404).
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/incident-shares/${shareId}`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .set(CSRF_HEADER_NAME, outsider.csrfToken)
      .send({ allowPublicSubmissions: true })
      .expect(404);

    // 2. OWNER enables citizen submissions on the link.
    const enableRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/incident-shares/${shareId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ allowPublicSubmissions: true })
      .expect(200);
    expect(enableRes.body.response_output.detail.allowPublicSubmissions).toBe(true);

    const pubMapBefore = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    expect(pubMapBefore.body.response_output.detail.allowPublicSubmissions).toBe(true);

    // 3. Honeypot rejection.
    await request(app.getHttpServer())
      .post(`/api/v1/public/incidents/${shareToken}/submissions`)
      .field('category', 'FLOOD')
      .field('title', 'Bot Spam Report')
      .field('lon', '110.002')
      .field('lat', '-7.002')
      .field('website', 'https://spam-bot.invalid')
      .expect(422);

    // 4. Legitimate anonymous citizen report with optional photo + moderator-only reporterLabel.
    const sampleImg = await sharp({
      create: { width: 48, height: 48, channels: 3, background: { r: 22, g: 110, b: 80 } },
    })
      .jpeg()
      .toBuffer();

    const submitRes = await request(app.getHttpServer())
      .post(`/api/v1/public/incidents/${shareToken}/submissions`)
      .field('category', 'FLOOD')
      .field('severity', 'HIGH')
      .field('title', 'Genangan Gang Selatan Warga')
      .field('description', 'Motor disarankan lewat gang timur')
      .field('waterDepthCm', '45')
      .field('reporterLabel', 'SECRET_CITIZEN_NICKNAME_99')
      .field('lon', '110.003')
      .field('lat', '-7.003')
      .attach('file', sampleImg, { filename: 'banjir.jpg', contentType: 'image/jpeg' })
      .expect(201);

    expect(submitRes.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(submitRes.headers['cache-control']).toBe('no-store');
    expect(submitRes.body.response_output.detail).toEqual({
      accepted: true,
      status: 'REPORTED',
      photoAttached: true,
    });
    expect(JSON.stringify(submitRes.body)).not.toContain(ws.id);

    // 5. Must NOT appear on public map before admin verification!
    const pubPending = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    expect(pubPending.body.response_output.detail.items).toHaveLength(0);

    // 6. OWNER sees it in internal workspace moderation queue with metadata & private WebP photo.
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const queued = listRes.body.response_output.list.content[0];
    expect(queued.title).toBe('Genangan Gang Selatan Warga');
    expect(queued.status).toBe('REPORTED');
    expect(queued.reportedByUserId).toBeNull();
    expect(queued.submittedViaPublicLink).toBe(true);
    expect(queued.reporterLabel).toBe('SECRET_CITIZEN_NICKNAME_99');

    const photosRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents/${queued.id}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(photosRes.body.response_output.list.content).toHaveLength(1);
    expect(photosRes.body.response_output.list.content[0].publicVisible).toBe(false);
    expect(photosRes.body.response_output.list.content[0].contentType).toBe('image/webp');

    // 7. OWNER verifies -> now visible publicly, still ZERO reporterLabel & photo still private!
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${queued.id}/verify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${queued.version}"`)
      .expect(200);

    const pubVerified = await request(app.getHttpServer())
      .get(`/api/v1/public/incidents/${shareToken}`)
      .expect(200);
    expect(pubVerified.body.response_output.detail.items).toHaveLength(1);
    expect(pubVerified.body.response_output.detail.items[0].title).toBe(
      'Genangan Gang Selatan Warga',
    );
    expect(pubVerified.body.response_output.detail.items[0].photoUrls).toHaveLength(0);
    expect(JSON.stringify(pubVerified.body)).not.toContain('SECRET_CITIZEN_NICKNAME_99');

    // 8. OWNER disables citizen submissions -> subsequent POST fails 403.
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/incident-shares/${shareId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ allowPublicSubmissions: false })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/public/incidents/${shareToken}/submissions`)
      .field('category', 'FLOOD')
      .field('title', 'Banjir Setelah Dimatikan')
      .field('lon', '110.002')
      .field('lat', '-7.002')
      .expect(403);
  });
});
