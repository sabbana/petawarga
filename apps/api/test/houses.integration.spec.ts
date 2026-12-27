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

describe('Houses DB constraints integration', () => {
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

  it('enforces one active house per building, cross-workspace FK, and occupancy check', async () => {
    const userId = randomUUID();
    const wsA = randomUUID();
    const wsB = randomUUID();
    const bldA = randomUUID();
    userIds.push(userId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, 'synth', 'Synth')`,
      [userId, `house-int-${userId}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version) VALUES ($1, 'A', $3, 'PRIVATE', 1), ($2, 'B', $3, 'PRIVATE', 1)`,
      [wsA, wsB, userId],
    );
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
       VALUES ($1, $2, 'REGISTERED', 'RESIDENTIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.0, -7.0), 4326))`,
      [bldA, wsA],
    );

    // Valid first active house
    await dataSource.query(
      `INSERT INTO houses (id, workspace_id, building_id, occupancy_status) VALUES ($1, $2, $3, 'UNKNOWN')`,
      [randomUUID(), wsA, bldA],
    );

    // Second active house on same building rejected by partial unique index
    await expect(
      dataSource.query(
        `INSERT INTO houses (id, workspace_id, building_id, occupancy_status) VALUES ($1, $2, $3, 'UNKNOWN')`,
        [randomUUID(), wsA, bldA],
      ),
    ).rejects.toThrow();

    // Cross-workspace FK rejected
    await expect(
      dataSource.query(
        `INSERT INTO houses (id, workspace_id, building_id, occupancy_status) VALUES ($1, $2, $3, 'UNKNOWN')`,
        [randomUUID(), wsB, bldA],
      ),
    ).rejects.toThrow();

    // Invalid occupancy_status rejected
    await expect(
      dataSource.query(
        `INSERT INTO houses (id, workspace_id, building_id, occupancy_status) VALUES ($1, $2, $3, 'INVALID')`,
        [randomUUID(), wsA, randomUUID()],
      ),
    ).rejects.toThrow();
  });
});
