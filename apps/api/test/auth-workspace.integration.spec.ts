import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/common/config/env';
import { EnablePostgis1735261200001 } from '../src/db/migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from '../src/db/migrations/0002-auth-workspace';

describe('Auth & workspace DB constraints integration', () => {
  let dataSource: DataSource;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const config = validateEnv(process.env);
    dataSource = new DataSource({
      type: 'postgres',
      url: config.databaseUrl,
      synchronize: false,
      migrations: [EnablePostgis1735261200001, AuthWorkspace1735261200002],
      migrationsTableName: 'typeorm_migrations',
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (createdUserIds.length > 0) {
        await dataSource.query('DELETE FROM workspaces WHERE owner_user_id = ANY($1::uuid[])', [
          createdUserIds,
        ]);
        await dataSource.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
      await dataSource.destroy();
    }
  });

  it('workspace_db_prevents_second_active_owner', async () => {
    const userA = randomUUID();
    const userB = randomUUID();
    const workspaceId = randomUUID();
    createdUserIds.push(userA, userB);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, $3, $4), ($5, $6, $7, $8)`,
      [
        userA,
        `owner-a-${userA}@example.test`,
        'synthetic-hash-a',
        'Synthetic Owner A',
        userB,
        `owner-b-${userB}@example.test`,
        'synthetic-hash-b',
        'Synthetic Owner B',
      ],
    );

    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version) VALUES ($1, $2, $3, 'PRIVATE', 1)`,
      [workspaceId, 'Synthetic WS', userA],
    );

    await dataSource.query(
      `INSERT INTO workspace_members (id, workspace_id, user_id, role, status) VALUES ($1, $2, $3, 'OWNER', 'ACTIVE')`,
      [randomUUID(), workspaceId, userA],
    );

    await expect(
      dataSource.query(
        `INSERT INTO workspace_members (id, workspace_id, user_id, role, status) VALUES ($1, $2, $3, 'OWNER', 'ACTIVE')`,
        [randomUUID(), workspaceId, userB],
      ),
    ).rejects.toThrow();
  });

  it('enforces session expiry <= absolute_expires_at and unique composite (workspace_id, id)', async () => {
    const userId = randomUUID();
    createdUserIds.push(userId);
    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name) VALUES ($1, $2, $3, $4)`,
      [userId, `sess-${userId}@example.test`, 'synthetic-hash', 'Synthetic Session User'],
    );

    const now = Date.now();
    await expect(
      dataSource.query(
        `INSERT INTO sessions (id, user_id, token_hash, csrf_token_hash, expires_at, absolute_expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          userId,
          `hash-${randomUUID()}`,
          `csrf-${randomUUID()}`,
          new Date(now + 40 * 86400_000),
          new Date(now + 30 * 86400_000),
        ],
      ),
    ).rejects.toThrow();

    const constraints = await dataSource.query<Array<{ conname: string }>>(
      `SELECT conname FROM pg_constraint WHERE conname = 'uq_workspace_members_workspace_id'`,
    );
    expect(constraints).toHaveLength(1);
  });
});
