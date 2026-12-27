import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Houses1735261200006 implements MigrationInterface {
  name = 'Houses1735261200006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE houses (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        building_id uuid NOT NULL,
        label text NULL,
        house_number text NULL,
        address text NULL,
        occupancy_status text NOT NULL DEFAULT 'UNKNOWN'
          CHECK (occupancy_status IN ('UNKNOWN', 'OCCUPIED', 'VACANT')),
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_houses_workspace_id UNIQUE (workspace_id, id),
        CONSTRAINT fk_houses_building_same_workspace
          FOREIGN KEY (workspace_id, building_id)
          REFERENCES buildings(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_houses_active_building
      ON houses (workspace_id, building_id)
      WHERE archived_at IS NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_houses_workspace_active
      ON houses (workspace_id, created_at DESC)
      WHERE archived_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS houses');
  }
}
