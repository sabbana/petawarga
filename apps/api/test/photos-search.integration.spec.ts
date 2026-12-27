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
import { SearchService } from '../src/modules/search/search.service';
import { SharingPolicyService } from '../src/modules/sharing-policy/sharing-policy.service';

describe('Photos DB constraints & actor-private search integration', () => {
  let dataSource: DataSource;
  let searchService: SearchService;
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
      ],
      migrationsTableName: 'typeorm_migrations',
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
    searchService = new SearchService(dataSource, new SharingPolicyService(dataSource));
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

  it('enforces house_photos checks/FK and ensures search never leaks another author note to owner', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();
    const wsId = randomUUID();
    const otherWsId = randomUUID();
    const bldId = randomUUID();
    const houseId = randomUUID();
    const hhId = randomUUID();
    userIds.push(ownerId, otherUserId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name)
       VALUES ($1, $2, 'synth', 'Owner'), ($3, $4, 'synth', 'Other')`,
      [ownerId, `ps-owner-${ownerId}@example.test`, otherUserId, `ps-other-${otherUserId}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version)
       VALUES ($1, 'WS1', $2, 'PRIVATE', 1), ($3, 'WS2', $4, 'PRIVATE', 1)`,
      [wsId, ownerId, otherWsId, otherUserId],
    );
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry, label)
       VALUES ($1, $2, 'REGISTERED', 'RESIDENTIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.01, -7.01), 4326), 'SynthBldAlpha')`,
      [bldId, wsId],
    );
    await dataSource.query(
      `INSERT INTO houses (id, workspace_id, building_id, label, house_number, occupancy_status)
       VALUES ($1, $2, $3, 'Rumah Melati', '12A', 'OCCUPIED')`,
      [houseId, wsId, bldId],
    );

    // Invalid content_type rejected
    await expect(
      dataSource.query(
        `INSERT INTO house_photos (id, workspace_id, house_id, uploaded_by_user_id, object_key, content_type, byte_size, width, height)
         VALUES ($1, $2, $3, $4, 'k1.svg', 'image/svg+xml', 100, 10, 10)`,
        [randomUUID(), wsId, houseId, ownerId],
      ),
    ).rejects.toThrow();

    // Oversized byte_size rejected
    await expect(
      dataSource.query(
        `INSERT INTO house_photos (id, workspace_id, house_id, uploaded_by_user_id, object_key, content_type, byte_size, width, height)
         VALUES ($1, $2, $3, $4, 'k2.jpg', 'image/jpeg', 6000000, 10, 10)`,
        [randomUUID(), wsId, houseId, ownerId],
      ),
    ).rejects.toThrow();

    // Cross-workspace composite FK rejected
    await expect(
      dataSource.query(
        `INSERT INTO house_photos (id, workspace_id, house_id, uploaded_by_user_id, object_key, content_type, byte_size, width, height)
         VALUES ($1, $2, $3, $4, 'k3.jpg', 'image/jpeg', 100, 10, 10)`,
        [randomUUID(), otherWsId, houseId, otherUserId],
      ),
    ).rejects.toThrow();

    // Duplicate object_key in same workspace rejected
    await dataSource.query(
      `INSERT INTO house_photos (id, workspace_id, building_id, house_id, uploaded_by_user_id, object_key, content_type, byte_size, width, height)
       VALUES ($1, $2, $3, $4, $5, 'same/key.jpg', 'image/jpeg', 100, 10, 10)`,
      [randomUUID(), wsId, bldId, houseId, ownerId],
    );
    await expect(
      dataSource.query(
        `INSERT INTO house_photos (id, workspace_id, building_id, house_id, uploaded_by_user_id, object_key, content_type, byte_size, width, height)
         VALUES ($1, $2, $3, $4, $5, 'same/key.jpg', 'image/jpeg', 100, 10, 10)`,
        [randomUUID(), wsId, bldId, houseId, ownerId],
      ),
    ).rejects.toThrow();

    // Search actor isolation (BR-11): owner search NEVER matches otherUserId's private note
    await dataSource.query(
      `INSERT INTO households (id, workspace_id, label) VALUES ($1, $2, 'Keluarga Sentosa')`,
      [hhId, wsId],
    );
    await dataSource.query(
      `INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on)
       VALUES ($1, $2, $3, $4, 'OWNER', '2026-01-01')`,
      [randomUUID(), wsId, houseId, hhId],
    );
    await dataSource.query(
      `INSERT INTO house_notes (id, workspace_id, building_id, house_id, author_user_id, body)
       VALUES ($1, $2, $3, $4, $5, 'SecretTokenXYZ private note')`,
      [randomUUID(), wsId, bldId, houseId, otherUserId],
    );

    const ownerSecretSearch = await searchService.search(wsId, ownerId, 'SecretTokenXYZ');
    expect(ownerSecretSearch.items).toHaveLength(0);

    const otherSecretSearch = await searchService.search(wsId, otherUserId, 'SecretTokenXYZ');
    expect(otherSecretSearch.items).toHaveLength(1);
    expect(otherSecretSearch.items[0]?.kind).toBe('NOTE');
    expect(otherSecretSearch.items[0]?.center).toEqual([110.01, -7.01]);

    // Wildcard characters must match literally (not match everything)
    const wildcardSearch = await searchService.search(wsId, ownerId, '%%%');
    expect(wildcardSearch.items).toHaveLength(0);
  });
});
