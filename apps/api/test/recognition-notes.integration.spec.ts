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
import { RecognitionNotesService } from '../src/modules/recognition-notes/recognition-notes.service';
import { SharingPolicyService } from '../src/modules/sharing-policy/sharing-policy.service';

describe('Recognition & private notes DB constraints and actor isolation integration', () => {
  let dataSource: DataSource;
  let service: RecognitionNotesService;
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
      ],
      migrationsTableName: 'typeorm_migrations',
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
    service = new RecognitionNotesService(dataSource, new SharingPolicyService(dataSource));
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

  it('enforces single home index, non-empty note check, cross-workspace FK, and owner cannot read other author rows', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();
    const wsId = randomUUID();
    const otherWsId = randomUUID();
    const bld1Id = randomUUID();
    const bld2Id = randomUUID();
    const house1Id = randomUUID();
    const house2Id = randomUUID();
    userIds.push(ownerId, otherUserId);

    await dataSource.query(
      `INSERT INTO users (id, email_normalized, password_hash, display_name)
       VALUES ($1, $2, 'synth', 'Owner'), ($3, $4, 'synth', 'Other')`,
      [ownerId, `rec-owner-${ownerId}@example.test`, otherUserId, `rec-other-${otherUserId}@example.test`],
    );
    await dataSource.query(
      `INSERT INTO workspaces (id, name, owner_user_id, visibility, version)
       VALUES ($1, 'WS1', $2, 'PRIVATE', 1), ($3, 'WS2', $4, 'PRIVATE', 1)`,
      [wsId, ownerId, otherWsId, otherUserId],
    );
    await dataSource.query(
      `INSERT INTO buildings (id, workspace_id, state, classification, mapping_method, geometry)
       VALUES
         ($1, $3, 'REGISTERED', 'RESIDENTIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.0, -7.0), 4326)),
         ($2, $3, 'REGISTERED', 'RESIDENTIAL', 'MANUAL_MARKER', ST_SetSRID(ST_MakePoint(110.001, -7.001), 4326))`,
      [bld1Id, bld2Id, wsId],
    );
    await dataSource.query(
      `INSERT INTO houses (id, workspace_id, building_id, occupancy_status)
       VALUES ($1, $3, $4, 'UNKNOWN'), ($2, $3, $5, 'UNKNOWN')`,
      [house1Id, house2Id, wsId, bld1Id, bld2Id],
    );

    // Partial unique index prevents two is_home=true rows for same (workspace_id, user_id)
    await dataSource.query(
      `INSERT INTO house_recognition (id, workspace_id, house_id, user_id, recognition_status, is_home)
       VALUES ($1, $2, $3, $4, 'KNOWN', true)`,
      [randomUUID(), wsId, house1Id, ownerId],
    );
    await expect(
      dataSource.query(
        `INSERT INTO house_recognition (id, workspace_id, house_id, user_id, recognition_status, is_home)
         VALUES ($1, $2, $3, $4, 'PARTIAL', true)`,
        [randomUUID(), wsId, house2Id, ownerId],
      ),
    ).rejects.toThrow();

    // Non-empty note body CHECK
    await expect(
      dataSource.query(
        `INSERT INTO house_notes (id, workspace_id, house_id, author_user_id, body)
         VALUES ($1, $2, $3, $4, '   ')`,
        [randomUUID(), wsId, house1Id, ownerId],
      ),
    ).rejects.toThrow();

    // Cross-workspace composite FK prevents linking house1Id (wsId) inside otherWsId
    await expect(
      dataSource.query(
        `INSERT INTO house_notes (id, workspace_id, house_id, author_user_id, body)
         VALUES ($1, $2, $3, $4, 'Bad FK')`,
        [randomUUID(), otherWsId, house1Id, otherUserId],
      ),
    ).rejects.toThrow();

    // Critical Phase 2+ invariant (BR-11): even workspace OWNER cannot read/edit/delete another user's note or recognition
    const otherNote = await service.createMyNote(wsId, otherUserId, house1Id, {
      body: 'Synthetic private note of non-owner',
    });
    await service.upsertMyRecognition(wsId, otherUserId, house2Id, {
      status: 'KNOWN',
      isHome: true,
    });

    const ownerNotes = await service.listMyNotes(wsId, ownerId, house1Id);
    expect(ownerNotes).toEqual([]);

    await expect(
      service.updateMyNote(wsId, ownerId, otherNote.id, 1, { body: 'Tamper' }),
    ).rejects.toMatchObject({ status: 404 });

    await expect(service.deleteMyNote(wsId, ownerId, otherNote.id)).rejects.toMatchObject({
      status: 404,
    });

    const ownerRecOnHouse2 = await service.getMyRecognition(wsId, ownerId, house2Id);
    expect(ownerRecOnHouse2.status).toBe('UNKNOWN');
    expect(ownerRecOnHouse2.isHome).toBe(false);

    // Owner insights count only owner's own recognition (0 known)
    const ownerInsights = await service.getRecognitionInsights(wsId, ownerId);
    expect(ownerInsights.totalHouses).toBe(2);
    expect(ownerInsights.knownCount).toBe(1); // only house1 where owner marked KNOWN
    expect(ownerInsights.unknownCount).toBe(1); // house2 is UNKNOWN for owner despite otherUserId marking KNOWN

    // Hard delete by original author removes the row permanently from PostgreSQL
    await service.deleteMyNote(wsId, otherUserId, otherNote.id);
    const remaining = await dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM house_notes WHERE id = $1`,
      [otherNote.id],
    );
    expect(remaining).toHaveLength(0);
  });
});
