import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnablePostgis1735261200001 implements MigrationInterface {
  name = 'EnablePostgis1735261200001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS postgis');
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Intentionally do not drop the PostGIS extension on normal rollback to avoid
    // destructive cascading loss of spatial columns/data (see PW-01 foundation plan).
  }
}
