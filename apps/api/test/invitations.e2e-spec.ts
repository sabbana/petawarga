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
import { hashInviteToken } from '../src/modules/workspace/workspace.service';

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

describe('Shared workspace, invitations, role guards & downgrade revoke (PW-12 E2E)', () => {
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

  async function register(label: string) {
    const email = `pw12-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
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

  it('enforces hashed single-use/expiring/email-bound invitations, role matrix, immediate revoke (incl. photos), and non-restoring private downgrade', async () => {
    const owner = await register('owner');
    const admin = await register('admin');
    const editor = await register('editor');
    const viewer = await register('viewer');
    const stranger = await register('stranger');

    // 1. Create PRIVATE workspace
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'Synthetic Shared WS' })
      .expect(201);
    const wsId = wsRes.body.response_output.detail.id as string;
    let wsVersion = wsRes.body.response_output.detail.version as number;

    // Cannot create invitations while PRIVATE -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(409);

    // Enable SHARED mode (COMMUNITY still rejected 403)
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'COMMUNITY' })
      .expect(403);

    const sharedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);
    wsVersion = sharedRes.body.response_output.detail.version as number;

    // Owner creates building + private photo to test media revocation
    const bldRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Synth House 1',
        geometry: { type: 'Point', coordinates: [110.001, -7.001] },
      })
      .expect(201);
    const buildingId = bldRes.body.response_output.detail.id as string;

    const jpegBuf = await sharp({
      create: { width: 12, height: 12, channels: 3, background: { r: 23, g: 100, b: 72 } },
    })
      .jpeg()
      .toBuffer();
    const photoRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings/${buildingId}/photos`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('file', jpegBuf, 'house.jpg')
      .expect(201);
    const photoId = photoRes.body.response_output.detail.id as string;

    // 2. Owner creates email-bound VIEWER invitation; verify DB stores hash ONLY
    const viewerInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER', inviteeEmail: viewer.email, expiresInHours: 24 })
      .expect(201);
    const viewerToken = viewerInv.body.response_output.detail.inviteToken as string;
    const viewerInvId = viewerInv.body.response_output.detail.invitation.id as string;
    expect(viewerToken.length).toBeGreaterThan(20);

    const dbInv = await dataSource.query<Array<{ token_hash: string }>>(
      `SELECT token_hash FROM workspace_invitations WHERE id = $1`,
      [viewerInvId],
    );
    expect(dbInv[0]?.token_hash).toBe(hashInviteToken(viewerToken));
    expect(dbInv[0]?.token_hash).not.toBe(viewerToken);

    // Email mismatch rejected 403
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${stranger.sessionCookie}`)
      .set(CSRF_HEADER_NAME, stranger.csrfToken)
      .send({ token: viewerToken })
      .expect(403);

    // Bound email accepts cleanly -> 200
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .send({ token: viewerToken })
      .expect(200);

    // Replay of consumed token rejected -> 409
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${stranger.sessionCookie}`)
      .set(CSRF_HEADER_NAME, stranger.csrfToken)
      .send({ token: viewerToken })
      .expect(409);

    // 3. Revoked token & expired token rejected
    const revokedInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(201);
    const revokedToken = revokedInv.body.response_output.detail.inviteToken as string;
    const revokedInvId = revokedInv.body.response_output.detail.invitation.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations/${revokedInvId}/revoke`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${stranger.sessionCookie}`)
      .set(CSRF_HEADER_NAME, stranger.csrfToken)
      .send({ token: revokedToken })
      .expect(409);

    const expInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(201);
    const expToken = expInv.body.response_output.detail.inviteToken as string;
    const expInvId = expInv.body.response_output.detail.invitation.id as string;
    await dataSource.query(
      `UPDATE workspace_invitations SET created_at = now() - interval '2 days', expires_at = now() - interval '1 hour' WHERE id = $1`,
      [expInvId],
    );
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${stranger.sessionCookie}`)
      .set(CSRF_HEADER_NAME, stranger.csrfToken)
      .send({ token: expToken })
      .expect(409);

    // 4. Invite ADMIN and EDITOR
    const adminInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'ADMIN' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .send({ token: adminInv.body.response_output.detail.inviteToken })
      .expect(200);

    const editorInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .send({ role: 'EDITOR' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ token: editorInv.body.response_output.detail.inviteToken })
      .expect(200);

    // 5. Role matrix checks
    // VIEWER can read workspace metadata, CANNOT see ungranted photo (PW-13 default deny -> 404)
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    // Enable PHOTOS policy + per-record PHOTO grant -> VIEWER gets 200
    await request(app.getHttpServer())
      .put(`/api/v1/workspaces/${wsId}/sharing-policy`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"0"')
      .send({ allowedCategories: ['PHOTOS'] })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/sharing-grants`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        recordType: 'PHOTO',
        recordId: photoId,
        category: 'PHOTOS',
        authorizationBasis: 'Synthetic resident consent for photo test',
      })
      .expect(201);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .send({
        classification: 'COMMERCIAL',
        mappingMethod: 'MANUAL_MARKER',
        geometry: { type: 'Point', coordinates: [110.002, -7.002] },
      })
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/memberships`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(403);

    // EDITOR can create building, CANNOT manage members/invitations/visibility
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({
        classification: 'COMMERCIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Editor Shop',
        geometry: { type: 'Point', coordinates: [110.003, -7.002] },
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(403);

    // BR-11: EDITOR private note is invisible to OWNER even in SHARED workspace
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/buildings/${buildingId}/my-notes`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .set(CSRF_HEADER_NAME, editor.csrfToken)
      .send({ body: 'PrivateEditorOnlySecret' })
      .expect(201);
    const ownerNotes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/buildings/${buildingId}/my-notes`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(ownerNotes.body.response_output.list.content).toHaveLength(0);

    // ADMIN cannot change visibility or create ADMIN invitations
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'PRIVATE' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .send({ role: 'ADMIN' })
      .expect(403);

    // 6. Owner cannot remove self (BR-01)
    const membersRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/memberships`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const members = membersRes.body.response_output.list.content as Array<{
      id: string;
      userId: string;
      role: string;
    }>;
    const ownerMember = members.find((m) => m.role === 'OWNER')!;
    const viewerMember = members.find((m) => m.userId === viewer.userId)!;

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/memberships/${ownerMember.id}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(403);

    // 7. Immediate revoke: revoked VIEWER immediately loses workspace & photo access (404)
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/memberships/${viewerMember.id}`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .set(CSRF_HEADER_NAME, admin.csrfToken)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/photos/${photoId}/content`)
      .set('Cookie', `pw_session=${viewer.sessionCookie}`)
      .expect(404);

    // 8. Downgrade SHARED -> PRIVATE revokes remaining members & pending invitations
    const pendingInv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(201);
    const pendingToken = pendingInv.body.response_output.detail.inviteToken as string;

    const downRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'PRIVATE' })
      .expect(200);
    wsVersion = downRes.body.response_output.detail.version as number;

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Cookie', `pw_session=${stranger.sessionCookie}`)
      .set(CSRF_HEADER_NAME, stranger.csrfToken)
      .send({ token: pendingToken })
      .expect(409);

    // Re-enabling SHARED NEVER auto-restores revoked members (BR-14)
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${editor.sessionCookie}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Cookie', `pw_session=${admin.sessionCookie}`)
      .expect(404);

    // Audit events logged with zero plaintext invite tokens
    const auditRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/audit-events`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const actions = (auditRes.body.response_output.list.content as Array<{ action: string }>).map(
      (a) => a.action,
    );
    expect(actions).toContain('workspace.visibility.downgraded_to_private');
    expect(actions).toContain('invitation.accepted');
    expect(actions).toContain('member.revoked');
    expect(JSON.stringify(auditRes.body)).not.toContain(viewerToken);

    // Delete photo cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/photos/${photoId}`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);
  });
});
