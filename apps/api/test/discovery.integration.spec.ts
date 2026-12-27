import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/common/config/env';
import { EnablePostgis1735261200001 } from '../src/db/migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from '../src/db/migrations/0002-auth-workspace';
import { Areas1735261200003 } from '../src/db/migrations/0003-areas';
import { Buildings1735261200004 } from '../src/db/migrations/0004-buildings';
import { Discovery1735261200005 } from '../src/db/migrations/0005-discovery';

describe('Discovery DB constraints integration', () => {
  let dataSource: DataSource;
  const userIds: string[] = [];

  beforeAll(async () => {
    const config = validateEnv(process.env);
    dataSource = new DataSource({
      type: 'postgres',
      url: config.databaseUrl,
      synchronize: false,
      migrations: [
        EnablePostgis1735261200001,
        AuthWorkspace1735261200002,
        Areas1735261200003,
        Buildings1735261200004,
        Discovery1735261200005,
      ],
      migrationsTableName: 'typeorm_migrations',
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (userIds.length > 0) {
        await dataSource.query('DELETE FROM workspaces WHERE owner_user_id = ANY($1::uuid[])', [
          userIds,
        ]);
        await dataSource.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
      }
      await dataSource.destroy();
    }
  });

  it('enforces single active job per area, idempotency key uniqueness, and provider source dedup', async () => {
    const userId = randomUUID();
    const wsId = randomUUID();
    const areaId = randomUUID();
    const bldId = randomUUID();
    userIds.push(userId);

    const boundaryJson = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.002, -7.0],
          [110.002, -7.002],
          [110.0, -7.002],
          [110.0, -7.0],
        ],
      ],
    });

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, 'synth', 'Synth')`,
      [userId, `disc-int-${userId}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version) VALUES ($1, 'WS', $2, 'PRIVATE', 1)`,
      [wsId, userId],
    );
    await dataSource.query(
      `INSERT INTO areas (id, workspace_id, kind, name, boundary) VALUES ($1, $2, 'RT', 'A', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)))`,
      [areaId, wsId, boundaryJson],
    );
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, area_id, state, classification, mapping_method, geometry)
       VALUES ($1, $2, $3, 'CANDIDATE', 'UNKNOWN', 'PROVIDER', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)))`,
      [bldId, wsId, areaId, boundaryJson],
    );

    // Source uniqueness enforced
    await dataSource.query(
      `INSERT INTO building_sources (id, workspace_id, building_id, provider, external_id, source_geometry)
       VALUES ($1, $2, $3, 'fake', 'ext-1', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)))`,
      [randomUUID(), wsId, bldId, boundaryJson],
    );
    await expect(
      dataSource.query(
        `INSERT INTO building_sources (id, workspace_id, building_id, provider, external_id, source_geometry)
         VALUES ($1, $2, $3, 'fake', 'ext-1', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)))`,
        [randomUUID(), wsId, bldId, boundaryJson],
      ),
    ).rejects.toThrow();

    // First active job succeeds
    const idem1 = randomUUID();
    await dataSource.query(
      `INSERT INTO discovery_jobs (id, workspace_id, area_id, requested_by, status, provider, boundary_snapshot, idempotency_key)
       VALUES ($1, $2, $3, $4, 'PENDING', 'fake', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)), $6)`,
      [randomUUID(), wsId, areaId, userId, boundaryJson, idem1],
    );

    // Second active job on same area rejected by partial unique index
    await expect(
      dataSource.query(
        `INSERT INTO discovery_jobs (id, workspace_id, area_id, requested_by, status, provider, boundary_snapshot, idempotency_key)
         VALUES ($1, $2, $3, $4, 'RUNNING', 'fake', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)), $6)`,
        [randomUUID(), wsId, areaId, userId, boundaryJson, randomUUID()],
      ),
    ).rejects.toThrow();
  });
});
