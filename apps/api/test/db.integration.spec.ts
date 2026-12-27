import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { validateEnv } from '../src/common/config/env';
import { EnablePostgis1735261200001 } from '../src/db/migrations/0001-enable-postgis';

describe('PostGIS database integration', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    const config = validateEnv(process.env);
    dataSource = new DataSource({
      type: 'postgres',
      url: config.databaseUrl,
      synchronize: false,
      migrations: [EnablePostgis1735261200001],
      migrationsTableName: 'typeorm_migrations',
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  it('postgis_migration_available using synthetic coordinates', async () => {
    await dataSource.runMigrations();

    const sridRows = await dataSource.query<Array<{ srid: number }>>(
      'SELECT ST_SRID(ST_SetSRID(ST_MakePoint(110, -7), 4326)) AS srid',
    );
    expect(sridRows[0]?.srid).toBe(4326);

    const versionRows = await dataSource.query<Array<{ version: string }>>(
      'SELECT postgis_full_version() AS version',
    );
    expect(versionRows[0]?.version).toContain('POSTGIS=');
  });

  it('migrate_repeat_no_pending', async () => {
    const applied = await dataSource.runMigrations();
    expect(applied).toHaveLength(0);
    const pending = await dataSource.showMigrations();
    expect(pending).toBe(false);
  });
});
