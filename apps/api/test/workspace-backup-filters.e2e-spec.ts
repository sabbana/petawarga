import 'dotenv/config';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { API_PREFIX, CSRF_HEADER_NAME } from '@petawarga/contracts';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConfiguredNestApp } from '../src/app-factory';

const BASE_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4000';

interface UserCtx {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Map filters (recognition/occupancy), Full Backup & Workspace Archive E2E (P08, BR-11, BR-13, BR-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const createdEmails: string[] = [];

  async function registerUser(label: string): Promise<UserCtx> {
    const email = `pw-gap-${label}-${Date.now()}@example.test`;
    createdEmails.push(email);
    const agent = request.agent(app.getHttpServer());
    const csrfRes = await agent.get(`${API_PREFIX}/auth/csrf`).expect(200);
    const initialCsrf = csrfRes.body.response_output.detail.csrfToken as string;
    const regRes = await agent
      .post(`${API_PREFIX}/auth/register`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, initialCsrf)
      .send({
        email,
        password: 'SyntheticPassword!123',
        displayName: `Synthetic ${label}`,
      })
      .expect(201);
    return {
      agent,
      csrfToken: regRes.body.response_output.detail.csrfToken as string,
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    const created = await createConfiguredNestApp();
    app = created.app;
    await app.init();
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized && createdEmails.length > 0) {
      await dataSource.query(
        `DELETE FROM workspaces WHERE owner_user_id IN (SELECT id FROM users WHERE email_normalized = ANY($1))`,
        [createdEmails],
      );
      await dataSource.query(`DELETE FROM users WHERE email_normalized = ANY($1)`, [createdEmails]);
    }
    if (app) await app.close();
  });

  it('filters buildings by actor-scoped recognition & gated occupancyStatus, exports owner-only backup, and archives workspace', async () => {
    const owner = await registerUser('owner');
    const viewer = await registerUser('viewer');

    const wsRes = await owner.agent
      .post(`${API_PREFIX}/workspaces`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'Gap Verification WS' })
      .expect(201);
    const wsId = wsRes.body.response_output.detail.id as string;
    let wsVersion = wsRes.body.response_output.detail.version as number;

    // Seed two RESIDENTIAL houses: one KNOWN + OCCUPIED, one UNKNOWN + VACANT
    const b1Res = await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'House Known Occupied',
        geometry: { type: 'Point', coordinates: [110.4001, -7.4001] },
      })
      .expect(201);
    const b1Id = b1Res.body.response_output.detail.id as string;
    const h1Id = b1Res.body.response_output.detail.houseId as string;

    const b2Res = await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'House Unknown Vacant',
        geometry: { type: 'Point', coordinates: [110.4005, -7.4005] },
      })
      .expect(201);
    const b2Id = b2Res.body.response_output.detail.id as string;
    const h2Id = b2Res.body.response_output.detail.houseId as string;

    await owner.agent
      .patch(`${API_PREFIX}/workspaces/${wsId}/houses/${h1Id}`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"1"')
      .send({ occupancyStatus: 'OCCUPIED' })
      .expect(200);

    await owner.agent
      .patch(`${API_PREFIX}/workspaces/${wsId}/houses/${h2Id}`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"1"')
      .send({ occupancyStatus: 'VACANT' })
      .expect(200);

    await owner.agent
      .put(`${API_PREFIX}/workspaces/${wsId}/houses/${h1Id}/my-recognition`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ status: 'KNOWN', isHome: false })
      .expect(200);

    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/houses/${h1Id}/my-notes`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ body: 'OWNER_PRIVATE_NOTE_OK' })
      .expect(201);

    const bbox = '110.399,-7.402,110.402,-7.399';

    // Filter by recognition=KNOWN -> only b1
    const knownRes = await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings?bbox=${bbox}&recognition=KNOWN`)
      .expect(200);
    expect(knownRes.body.response_output.detail.items.map((i: { buildingId: string }) => i.buildingId)).toEqual([b1Id]);

    // Overview endpoint returns all matching workspace markers even without bbox (bounded LIMIT 500)
    const overviewRes = await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings/overview`)
      .expect(200);
    expect(overviewRes.body.response_output.detail.items).toHaveLength(2);
    expect(overviewRes.body.response_output.detail.truncated).toBe(false);

    // Filter by occupancyStatus=VACANT -> only b2
    const vacantRes = await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings?bbox=${bbox}&occupancyStatus=VACANT`)
      .expect(200);
    expect(vacantRes.body.response_output.detail.items.map((i: { buildingId: string }) => i.buildingId)).toEqual([b2Id]);

    // Invalid filter enum -> 400
    await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings?bbox=${bbox}&recognition=BOGUS`)
      .expect(400);

    // Switch to SHARED and invite viewer with BUILDING_GEOMETRY only (NO HOUSE_DETAILS!)
    const sharedRes = await owner.agent
      .patch(`${API_PREFIX}/workspaces/${wsId}`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'SHARED' })
      .expect(200);
    wsVersion = sharedRes.body.response_output.detail.version as number;

    const invRes = await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/invitations`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ role: 'VIEWER' })
      .expect(201);
    const inviteToken = invRes.body.response_output.detail.inviteToken as string;

    await viewer.agent
      .post(`${API_PREFIX}/invitations/accept`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .send({ token: inviteToken })
      .expect(200);

    // Grant BUILDING_GEOMETRY (NOT HOUSE_DETAILS)
    await owner.agent
      .put(`${API_PREFIX}/workspaces/${wsId}/sharing-policy`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"0"')
      .send({ allowedCategories: ['BUILDING_GEOMETRY'] })
      .expect(200);

    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/sharing-grants`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        recordType: 'BUILDING',
        recordId: b1Id,
        category: 'BUILDING_GEOMETRY',
        authorizationBasis: 'Shared geometry only',
      })
      .expect(201);

    // Viewer adds private note on h1 (must NEVER appear in OWNER's full backup!)
    await dataSource.query(
      `
        INSERT INTO house_notes (id, workspace_id, building_id, house_id, author_user_id, body, version)
        SELECT gen_random_uuid(), $1, $2, $3, id, 'VIEWER_SECRET_NOTE_NEVER_BACKUP', 1
        FROM users WHERE email_normalized = $4
      `,
      [wsId, b1Id, h1Id, createdEmails[1]],
    );

    // Non-owner occupancyStatus filter returns empty (zero count oracle leak per BR-13)
    const viewerOracleRes = await viewer.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings?bbox=${bbox}&occupancyStatus=VACANT`)
      .expect(200);
    expect(viewerOracleRes.body.response_output.detail.items).toEqual([]);

    // Non-owner cannot export full backup -> 403
    await viewer.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/export/full-backup`)
      .expect(403);

    // Owner full backup contains owner's private note and STRICTLY EXCLUDES viewer's note
    const backupRes = await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/export/full-backup`)
      .expect(200);
    expect(backupRes.headers['cache-control']).toBe('private, no-store, max-age=0');
    expect(backupRes.headers['x-content-type-options']).toBe('nosniff');
    expect(backupRes.text).toContain('OWNER_PRIVATE_NOTE_OK');
    expect(backupRes.text).not.toContain('VIEWER_SECRET_NOTE_NEVER_BACKUP');

    // Non-owner cannot archive workspace -> 403
    await viewer.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/archive`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, viewer.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .expect(403);

    // Stale If-Match -> 409
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/archive`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', '"999"')
      .expect(409);

    // Owner archives workspace -> 200, subsequent GET -> 404
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/archive`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .expect(200);

    await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}`)
      .expect(404);
  });
});
