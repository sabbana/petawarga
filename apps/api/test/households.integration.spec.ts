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
import { Houses1735261200006 } from '../src/db/migrations/0006-houses';
import { Households1735261200007 } from '../src/db/migrations/0007-households';

describe('Households & holdings DB constraints integration', () => {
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
        Houses1735261200006,
        Households1735261200007,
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

  it('enforces btree_gist non-overlapping holdings, single active holding, and single active head', async () => {
    const userId = randomUUID();
    const wsId = randomUUID();
    const bldId = randomUUID();
    const houseId = randomUUID();
    const hhId = randomUUID();
    userIds.push(userId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, 'synth', 'Synth')`,
      [userId, `hh-int-${userId}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version) VALUES ($1, 'WS', $2, 'PRIVATE', 1)`,
      [wsId, userId],
    );
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
       VALUES ($1, $2, 'REGISTERED', 'RESIDENTIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.0, -7.0), 4326))`,
      [bldId, wsId],
    );
    await dataSource.query(
      `INSERT INTO houses (id, workspace_id, building_id, occupancy_status) VALUES ($1, $2, $3, 'UNKNOWN')`,
      [houseId, wsId, bldId],
    );
    await dataSource.query(
      `INSERT INTO households (id, workspace_id, label) VALUES ($1, $2, 'Keluarga Synth')`,
      [hhId, wsId],
    );

    // Closed historical holding [2026-01-01, 2026-06-01)
    await dataSource.query(
      `INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on, end_on)
       VALUES ($1, $2, $3, $4, 'TENANT', '2026-01-01', '2026-06-01')`,
      [randomUUID(), wsId, houseId, hhId],
    );

    // Overlapping holding [2026-05-01, 2026-07-01) rejected by btree_gist EXCLUDE
    await expect(
      dataSource.query(
        `INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on, end_on)
         VALUES ($1, $2, $3, $4, 'TENANT', '2026-05-01', '2026-07-01')`,
        [randomUUID(), wsId, houseId, hhId],
      ),
    ).rejects.toThrow();

    // Adjacent half-open active holding [2026-06-01, infinity) SUCCEEDS
    await dataSource.query(
      `INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on, end_on)
       VALUES ($1, $2, $3, $4, 'OWNER', '2026-06-01', NULL)`,
      [randomUUID(), wsId, houseId, hhId],
    );

    // Second active head rejected by partial unique index
    await dataSource.query(
      `INSERT INTO family_members (id, workspace_id, household_id, display_name, is_head)
       VALUES ($1, $2, $3, 'Head 1', true)`,
      [randomUUID(), wsId, hhId],
    );
    await expect(
      dataSource.query(
        `INSERT INTO family_members (id, workspace_id, household_id, display_name, is_head)
         VALUES ($1, $2, $3, 'Head 2', true)`,
        [randomUUID(), wsId, hhId],
      ),
    ).rejects.toThrow();
  });
});
