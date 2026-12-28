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

describe('Phase 3 Community Discovery, Approvals & Contributions E2E (PW-15, PW-16, PW-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const createdEmails: string[] = [];

  async function registerUser(label: string): Promise<UserCtx> {
    const email = `pw-p3-${label}-${Date.now()}@example.test`;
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

  it('enforces closed community approval, metadata-only discovery, versioned proposals, stale conflict, idempotency, and downgrade', async () => {
    const owner = await registerUser('owner');
    const member = await registerUser('member');
    const outsider = await registerUser('outsider');

    // Create PRIVATE workspace
    const wsRes = await owner.agent
      .post(`${API_PREFIX}/workspaces`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'Komunitas Sintetis Melati' })
      .expect(201);
    const wsId = wsRes.body.response_output.detail.id as string;
    let wsVersion = wsRes.body.response_output.detail.version as number;

    // Cannot enable discovery in PRIVATE mode -> 422
    await owner.agent
      .put(`${API_PREFIX}/workspaces/${wsId}/community/settings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ discoverable: true, regionLabel: 'Kecamatan Contoh' })
      .expect(422);

    // Seed a building in wsId (must NOT appear in discovery metadata)
    const bRes = await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        classification: 'PUBLIC_FACILITY',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Pos Ronda Lama',
        geometry: { type: 'Point', coordinates: [110.3001, -7.3001] },
      })
      .expect(201);
    const buildingId = bRes.body.response_output.detail.id as string;

    // Switch to COMMUNITY mode (must stay discoverable=false — no auto-publish!)
    const commRes = await owner.agent
      .patch(`${API_PREFIX}/workspaces/${wsId}`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'COMMUNITY' })
      .expect(200);
    wsVersion = commRes.body.response_output.detail.version as number;

    const listBeforeOptIn = await member.agent
      .get(`${API_PREFIX}/community/workspaces?q=Melati`)
      .expect(200);
    expect(listBeforeOptIn.body.response_output.list.content).toHaveLength(0);

    // Cannot join non-discoverable community -> 404
    await member.agent
      .post(`${API_PREFIX}/community/workspaces/${wsId}/join-requests`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ message: 'Should fail' })
      .expect(404);

    // Owner explicitly opts in to metadata-only discovery
    await owner.agent
      .put(`${API_PREFIX}/workspaces/${wsId}/community/settings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ discoverable: true, regionLabel: 'Kecamatan Contoh' })
      .expect(200);

    // Discovery returns strictly coarse metadata (zero coordinates/buildings/names)
    const discoverRes = await member.agent
      .get(`${API_PREFIX}/community/workspaces?q=Melati`)
      .expect(200);
    const discoveredText = JSON.stringify(discoverRes.body);
    expect(discoveredText).not.toContain('Pos Ronda Lama');
    expect(discoveredText).not.toContain('110.3001');
    expect(discoveredText).not.toContain('Synthetic owner');
    expect(discoverRes.body.response_output.list.content[0]).toMatchObject({
      workspaceId: wsId,
      name: 'Komunitas Sintetis Melati',
      regionLabel: 'Kecamatan Contoh',
      memberCount: 1,
      requestStatus: 'NONE',
    });

    // Member submits join request; duplicate pending request -> 409
    const joinRes = await member.agent
      .post(`${API_PREFIX}/community/workspaces/${wsId}/join-requests`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ message: 'Tetangga sekitar contoh' })
      .expect(201);
    const joinRequestId = joinRes.body.response_output.detail.id as string;

    await member.agent
      .post(`${API_PREFIX}/community/workspaces/${wsId}/join-requests`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ message: 'Duplicate' })
      .expect(409);

    // Outsider cannot read join requests -> 404
    await outsider.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/community/join-requests`)
      .expect(404);

    // Owner approves member (defaults to least-privilege VIEWER); second approve -> 409
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/community/join-requests/${joinRequestId}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({})
      .expect(200);

    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/community/join-requests/${joinRequestId}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({})
      .expect(409);

    // Default-deny sharing policy STILL blocks newly joined VIEWER from seeing ungranted building!
    await member.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}`)
      .expect(404);

    // Hidden building proposal is also blocked 404 (anti-enumeration)
    await member.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}/proposals`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ baseVersion: 1, patch: { label: 'Blocked Proposal' } })
      .expect(404);

    // Owner explicitly allows BUILDING_GEOMETRY and grants this specific building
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
        recordId: buildingId,
        category: 'BUILDING_GEOMETRY',
        authorizationBasis: 'Public facility shared with community',
      })
      .expect(201);

    // Member cannot submit proposal with forbidden personal fields -> 422
    await member.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}/proposals`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ baseVersion: 1, patch: { notes: 'hack' } })
      .expect(422);

    // Member submits TWO valid proposals based on v1
    const prop1Res = await member.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}/proposals`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ baseVersion: 1, patch: { label: 'Pos Ronda Melati' }, summary: 'Update nama pos' })
      .expect(201);
    const prop1Id = prop1Res.body.response_output.detail.id as string;

    const prop2Res = await member.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}/proposals`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .send({ baseVersion: 1, patch: { label: 'Pos Ronda Stale' }, summary: 'Conflicting edit' })
      .expect(201);
    const prop2Id = prop2Res.body.response_output.detail.id as string;

    // Member (VIEWER) cannot approve own proposal -> 403
    await member.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/proposals/${prop1Id}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, member.csrfToken)
      .expect(403);

    // Owner approves prop1 -> applies label & bumps building version to 2
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/proposals/${prop1Id}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);

    // Double-approve prop1 -> 409 (cannot execute twice!)
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/proposals/${prop1Id}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(409);

    // Approving prop2 (baseVersion 1 != current version 2) -> 409 STALE & commits STALE status
    await owner.agent
      .post(`${API_PREFIX}/workspaces/${wsId}/proposals/${prop2Id}/approve`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(409);

    const staleRows = await dataSource.query<Array<{ status: string }>>(
      `SELECT status FROM contribution_proposals WHERE id = $1`,
      [prop2Id],
    );
    expect(staleRows[0]?.status).toBe('STALE');

    // Verify building label applied & version bumped
    const updatedBuilding = await owner.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}`)
      .expect(200);
    expect(updatedBuilding.body.response_output.detail.label).toBe('Pos Ronda Melati');
    expect(updatedBuilding.body.response_output.detail.version).toBe(2);

    // Downgrade COMMUNITY -> PRIVATE revokes member & disables discovery
    await owner.agent
      .patch(`${API_PREFIX}/workspaces/${wsId}`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${wsVersion}"`)
      .send({ visibility: 'PRIVATE' })
      .expect(200);

    await member.agent
      .get(`${API_PREFIX}/workspaces/${wsId}/buildings/${buildingId}`)
      .expect(404);

    const discoverAfterDowngrade = await outsider.agent
      .get(`${API_PREFIX}/community/workspaces?q=Melati`)
      .expect(200);
    expect(discoverAfterDowngrade.body.response_output.list.content).toHaveLength(0);
  });
});
