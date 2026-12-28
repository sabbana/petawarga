import 'dotenv/config';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import {
  API_PREFIX,
  CSRF_HEADER_NAME,
  MARKER_TRANSFER_FORMAT,
  type MarkerExportCollectionDto,
} from '@petawarga/contracts';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConfiguredNestApp } from '../src/app-factory';

const BASE_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4000';

interface UserCtx {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

describe('Marker Export / Import / Copy E2E (BR-02, BR-06, BR-11, BR-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const createdEmails: string[] = [];

  async function registerUser(label: string): Promise<UserCtx> {
    const email = `pw-transfer-${label}-${Date.now()}@example.test`;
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

  async function createWorkspace(user: UserCtx, name: string): Promise<string> {
    const res = await user.agent
      .post(`${API_PREFIX}/workspaces`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, user.csrfToken)
      .send({ name })
      .expect(201);
    return res.body.response_output.detail.id as string;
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

  it('exports non-PII GeoJSON, imports cross-account with dedup & house invariant, and copies same-account', async () => {
    const userA = await registerUser('owner-a');
    const userB = await registerUser('owner-b');

    const wsA1 = await createWorkspace(userA, 'Source WS A1');
    const wsA2 = await createWorkspace(userA, 'Target WS A2');
    const wsB = await createWorkspace(userB, 'Target WS B');

    // Create area in wsA1 (must return 404 if referenced as targetAreaId in wsB)
    const areaARes = await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/areas`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ name: 'RT Sintetis 01', kind: 'RT' })
      .expect(201);
    const areaAId = areaARes.body.response_output.detail.id as string;

    // 1) Residential marker with PII label, private note & recognition
    const resHome = await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/buildings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({
        areaId: areaAId,
        classification: 'RESIDENTIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Rumah Sintetis Rahasia',
        geometry: { type: 'Point', coordinates: [110.2001, -7.2001] },
      })
      .expect(201);
    const homeBuildingId = resHome.body.response_output.detail.id as string;
    const homeHouseId = resHome.body.response_output.detail.houseId as string;

    await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/houses/${homeHouseId}/my-notes`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ body: 'Catatan privat rahasia tidak boleh ikut ekspor' })
      .expect(201);

    await userA.agent
      .put(`${API_PREFIX}/workspaces/${wsA1}/houses/${homeHouseId}/my-recognition`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ status: 'KNOWN', isHome: true })
      .expect(200);

    // 2) Commercial building with profile including contactLabel PII
    const resShop = await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/buildings`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({
        areaId: areaAId,
        classification: 'COMMERCIAL',
        mappingMethod: 'MANUAL_MARKER',
        label: 'Warung Contoh',
        geometry: { type: 'Point', coordinates: [110.2005, -7.2005] },
      })
      .expect(201);
    const shopId = resShop.body.response_output.detail.id as string;

    await userA.agent
      .put(`${API_PREFIX}/workspaces/${wsA1}/buildings/${shopId}/profile`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({
        categorySubtype: 'Kelontong',
        operationalStatus: 'ACTIVE',
        operatingHours: '08:00-21:00',
        contactLabel: '0800-PII-NEVER-EXPORT',
        shortDescription: 'Toko contoh sintetis',
      })
      .expect(200);

    // 3) CANDIDATE row (must NOT be exported)
    await dataSource.query(
      `
        INSERT INTO buildings (
          id, workspace_id, area_id, state, classification, mapping_method, geometry, label, version
        )
        VALUES (
          gen_random_uuid(), $1, $2, 'CANDIDATE', 'UNKNOWN', 'PROVIDER',
          ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[110.201,-7.201],[110.2011,-7.201],[110.2011,-7.2011],[110.201,-7.2011],[110.201,-7.201]]]}'), 4326),
          'Candidate Hidden', 1
        )
      `,
      [wsA1, areaAId],
    );

    // Foreign User B cannot export wsA1 (404 anti-enumeration)
    await userB.agent
      .get(`${API_PREFIX}/workspaces/${wsA1}/markers/export`)
      .expect(404);

    // Owner A exports default GeoJSON (residential labels stripped by default)
    const exportRes = await userA.agent
      .get(`${API_PREFIX}/workspaces/${wsA1}/markers/export`)
      .expect(200);

    expect(exportRes.headers['cache-control']).toBe('private, no-store, max-age=0');
    expect(exportRes.headers['x-content-type-options']).toBe('nosniff');
    expect(exportRes.headers['content-disposition']).toContain('attachment; filename="petawarga-markers-');

    const rawText = exportRes.text;
    expect(rawText).not.toContain('Catatan privat rahasia');
    expect(rawText).not.toContain('0800-PII-NEVER-EXPORT');
    expect(rawText).not.toContain('Rumah Sintetis Rahasia');
    expect(rawText).not.toContain('Candidate Hidden');
    expect(rawText).not.toContain(wsA1);
    expect(rawText).not.toContain(homeBuildingId);
    expect(rawText).not.toContain(homeHouseId);

    const exported = JSON.parse(rawText) as MarkerExportCollectionDto;
    expect(exported.type).toBe('FeatureCollection');
    expect(exported.petawargaFormat).toBe(MARKER_TRANSFER_FORMAT);
    expect(exported.truncated).toBe(false);
    expect(exported.features).toHaveLength(2);

    const shopFeature = exported.features.find((f) => f.properties.classification === 'COMMERCIAL');
    expect(shopFeature?.properties.label).toBe('Warung Contoh');
    expect(shopFeature?.properties.profile).toEqual({
      categorySubtype: 'Kelontong',
      operationalStatus: 'ACTIVE',
      operatingHours: '08:00-21:00',
      shortDescription: 'Toko contoh sintetis',
    });

    // Opt-in residential labels works explicitly
    const exportWithLabels = await userA.agent
      .get(`${API_PREFIX}/workspaces/${wsA1}/markers/export?includeResidentialLabels=true`)
      .expect(200);
    expect(exportWithLabels.text).toContain('Rumah Sintetis Rahasia');

    // Cross-account dry-run import into User B's wsB writes 0 rows
    const dryRes = await userB.agent
      .post(`${API_PREFIX}/workspaces/${wsB}/markers/import`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userB.csrfToken)
      .send({ dryRun: true, features: exported.features })
      .expect(200);
    expect(dryRes.body.response_output.detail).toMatchObject({
      dryRun: true,
      totalReceived: 2,
      importedCount: 2,
      skippedDuplicates: 0,
      invalidCount: 0,
    });
    const dryCountRows = await dataSource.query<Array<{ count: string }>>(
      `SELECT COUNT(*)::text AS count FROM buildings WHERE workspace_id = $1`,
      [wsB],
    );
    expect(dryCountRows[0]?.count).toBe('0');

    // Foreign targetAreaId in import returns 404
    await userB.agent
      .post(`${API_PREFIX}/workspaces/${wsB}/markers/import`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userB.csrfToken)
      .send({ targetAreaId: areaAId, features: exported.features })
      .expect(404);

    // Real cross-account import (with 1 invalid item mixed in)
    const importRes = await userB.agent
      .post(`${API_PREFIX}/workspaces/${wsB}/markers/import`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userB.csrfToken)
      .send({
        features: [
          ...exported.features,
          { type: 'Feature', geometry: { type: 'Point', coordinates: [200, 99] } },
        ],
      })
      .expect(200);
    expect(importRes.body.response_output.detail).toMatchObject({
      dryRun: false,
      totalReceived: 3,
      importedCount: 2,
      skippedDuplicates: 0,
      invalidCount: 1,
    });

    // Verify RESIDENTIAL house invariant created in wsB & no contactLabel copied
    const houseCountRows = await dataSource.query<Array<{ house_count: string }>>(
      `SELECT COUNT(*)::text AS house_count FROM houses WHERE workspace_id = $1 AND archived_at IS NULL`,
      [wsB],
    );
    expect(houseCountRows[0]?.house_count).toBe('1');
    const profilesB = await dataSource.query<Array<{ contact_label: string | null; operating_hours: string | null }>>(
      `SELECT contact_label, operating_hours FROM building_profiles WHERE workspace_id = $1`,
      [wsB],
    );
    expect(profilesB).toEqual([{ contact_label: null, operating_hours: '08:00-21:00' }]);

    // Re-import with default SKIP_NEARBY skips both duplicates
    const dedupRes = await userB.agent
      .post(`${API_PREFIX}/workspaces/${wsB}/markers/import`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userB.csrfToken)
      .send({ features: exported.features })
      .expect(200);
    expect(dedupRes.body.response_output.detail).toMatchObject({
      importedCount: 0,
      skippedDuplicates: 2,
      invalidCount: 0,
    });

    // Same-account direct copy wsA1 -> wsA2
    const copyRes = await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/markers/copy-to`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ targetWorkspaceId: wsA2 })
      .expect(200);
    expect(copyRes.body.response_output.detail).toMatchObject({
      dryRun: false,
      importedCount: 2,
      skippedDuplicates: 0,
      invalidCount: 0,
    });

    // Same-account copy to same workspace -> 422
    await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/markers/copy-to`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ targetWorkspaceId: wsA1 })
      .expect(422);

    // Direct copy to another user's workspace -> 404 anti-enumeration
    await userA.agent
      .post(`${API_PREFIX}/workspaces/${wsA1}/markers/copy-to`)
      .set('Origin', BASE_ORIGIN)
      .set(CSRF_HEADER_NAME, userA.csrfToken)
      .send({ targetWorkspaceId: wsB })
      .expect(404);

    // Audit events recorded without leaking PII
    const audits = await dataSource.query<Array<{ action: string }>>(
      `SELECT action FROM audit_events WHERE workspace_id = ANY($1) ORDER BY created_at ASC`,
      [[wsA1, wsA2, wsB]],
    );
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('markers.exported');
    expect(actions).toContain('markers.imported');
    expect(actions).toContain('markers.copied');
  });
});
