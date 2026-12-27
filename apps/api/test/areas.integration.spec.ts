import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/common/config/env';
import { EnablePostgis1735261200001 } from '../src/db/migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from '../src/db/migrations/0002-auth-workspace';
import { Areas1735261200003 } from '../src/db/migrations/0003-areas';

describe('Areas DB constraints integration', () => {
  let dataSource: DataSource;
  const userIds: string[] = [];

  beforeAll(async () => {
    const config = validateEnv(process.env);
    dataSource = new DataSource({
      type: 'postgres',
      url: config.databaseUrl,
      synchronize: false,
      migrations: [EnablePostgis1735261200001, AuthWorkspace1735261200002, Areas1735261200003],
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

  it('enforces tenant-aware parent FK, no self-parent check, valid geometry check, and GiST index', async () => {
    const userId = randomUUID();
    const wsA = randomUUID();
    const wsB = randomUUID();
    const parentInB = randomUUID();
    userIds.push(userId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, $3, $4)`,
      [userId, `area-int-${userId}@example.test`, 'synthetic-hash', 'Synthetic Area User'],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version) VALUES ($1, 'WS A', $3, 'PRIVATE', 1), ($2, 'WS B', $3, 'PRIVATE', 1)`,
      [wsA, wsB, userId],
    );
    await dataSource.query(
      `INSERT INTO areas (id, workspace_id, kind, name) VALUES ($1, $2, 'RW', 'Parent B')`,
      [parentInB, wsB],
    );

    // Cross-workspace parent FK rejected by DB
    await expect(
      dataSource.query(
        `INSERT INTO areas (id, workspace_id, parent_id, kind, name) VALUES ($1, $2, $3, 'RT', 'Child A')`,
        [randomUUID(), wsA, parentInB],
      ),
    ).rejects.toThrow();

    // Self-parent CHECK rejected
    const selfId = randomUUID();
    await expect(
      dataSource.query(
        `INSERT INTO areas (id, workspace_id, parent_id, kind, name) VALUES ($1, $2, $1, 'RT', 'Self')`,
        [selfId, wsA],
      ),
    ).rejects.toThrow();

    // Invalid self-intersecting bowtie rejected by chk_areas_boundary_valid
    const bowtie = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.002, -7.002],
          [110.002, -7.0],
          [110.0, -7.002],
          [110.0, -7.0],
        ],
      ],
    });
    await expect(
      dataSource.query(
        `INSERT INTO areas (id, workspace_id, kind, name, boundary)
         VALUES ($1, $2, 'RT', 'Bowtie', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)))`,
        [randomUUID(), wsA, bowtie],
      ),
    ).rejects.toThrow();

    // Verify GiST index exists
    const idx = await dataSource.query<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'areas' AND indexname = 'idx_areas_boundary_gist'`,
    );
    expect(idx).toHaveLength(1);
  });
});
