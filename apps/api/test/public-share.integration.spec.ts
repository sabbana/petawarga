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
import { RecognitionNotes1735261200008 } from '../src/db/migrations/0008-recognition-notes';
import { PhotosSearch1735261200009 } from '../src/db/migrations/0009-photos-search';
import { BuildingProfiles1735261200010 } from '../src/db/migrations/0010-building-profiles';
import { SharedInvitations1735261200011 } from '../src/db/migrations/0011-shared-invitations';
import { SharingPolicy1735261200012 } from '../src/db/migrations/0012-sharing-policy';
import { PublicShareLinks1735261200013 } from '../src/db/migrations/0013-public-share-links';
import {
  generatePublicShareToken,
  hashPublicShareToken,
} from '../src/modules/public-share/public-share.service';

describe('public_share_links DB constraints (D34)', () => {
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
        RecognitionNotes1735261200008,
        PhotosSearch1735261200009,
        BuildingProfiles1735261200010,
        SharedInvitations1735261200011,
        SharingPolicy1735261200012,
        PublicShareLinks1735261200013,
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

  it('enforces unique token_hash, allowed ttl_days, expiry > created_at, and same-workspace building FK', async () => {
    const ownerId = randomUUID();
    const wsId = randomUUID();
    const otherWsId = randomUUID();
    const bldId = randomUUID();
    userIds.push(ownerId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, display_name, password_hash) VALUES ($1, $2, 'Synth', 'hash')`,
      [ownerId, `ps-int-${randomUUID().slice(0, 8)}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, owner_user_id, name, visibility) VALUES ($1, $3, 'WS1', 'PRIVATE'), ($2, $3, 'WS2', 'PRIVATE')`,
      [wsId, otherWsId, ownerId],
    );
    await dataSource.query(
      `
        INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry, label)
        VALUES ($1, $2, 'REGISTERED', 'COMMERCIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.0, -7.0), 4326), 'Synth Shop')
      `,
      [bldId, wsId],
    );

    const token = generatePublicShareToken();
    const hash = hashPublicShareToken(token);

    // Valid row succeeds.
    await dataSource.query(
      `
        INSERT INTO public_share_links (id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id)
        VALUES ($1, $2, $3, $4, 7, now() + interval '7 days', $5)
      `,
      [randomUUID(), wsId, bldId, hash, ownerId],
    );

    // Duplicate token_hash fails.
    await expect(
      dataSource.query(
        `
          INSERT INTO public_share_links (id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id)
          VALUES ($1, $2, $3, $4, 7, now() + interval '7 days', $5)
        `,
        [randomUUID(), wsId, bldId, hash, ownerId],
      ),
    ).rejects.toThrow();

    // Cross-workspace FK fails.
    await expect(
      dataSource.query(
        `
          INSERT INTO public_share_links (id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id)
          VALUES ($1, $2, $3, $4, 7, now() + interval '7 days', $5)
        `,
        [randomUUID(), otherWsId, bldId, hashPublicShareToken(generatePublicShareToken()), ownerId],
      ),
    ).rejects.toThrow();

    // Invalid TTL fails.
    await expect(
      dataSource.query(
        `
          INSERT INTO public_share_links (id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id)
          VALUES ($1, $2, $3, $4, 99, now() + interval '99 days', $5)
        `,
        [randomUUID(), wsId, bldId, hashPublicShareToken(generatePublicShareToken()), ownerId],
      ),
    ).rejects.toThrow();

    // Expired on insert fails.
    await expect(
      dataSource.query(
        `
          INSERT INTO public_share_links (id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id)
          VALUES ($1, $2, $3, $4, 7, now() - interval '1 hour', $5)
        `,
        [randomUUID(), wsId, bldId, hashPublicShareToken(generatePublicShareToken()), ownerId],
      ),
    ).rejects.toThrow();
  });
});
