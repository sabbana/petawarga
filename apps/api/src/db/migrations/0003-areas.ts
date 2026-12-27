import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Areas1735261200003 implements MigrationInterface {
  name = 'Areas1735261200003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE areas (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        parent_id uuid NULL,
        kind text NOT NULL CHECK (kind IN ('CUSTOM', 'VILLAGE', 'HAMLET', 'RW', 'RT')),
        name text NOT NULL CHECK (char_length(trim(name)) > 0),
        boundary geometry(MultiPolygon, 4326) NULL,
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_areas_workspace_id UNIQUE (workspace_id, id),
        CONSTRAINT fk_areas_parent_same_workspace
          FOREIGN KEY (workspace_id, parent_id)
          REFERENCES areas(workspace_id, id),
        CONSTRAINT chk_areas_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id),
        CONSTRAINT chk_areas_boundary_valid CHECK (
          boundary IS NULL OR (
            ST_SRID(boundary) = 4326
            AND ST_IsValid(boundary)
            AND NOT ST_IsEmpty(boundary)
          )
        )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_areas_boundary_gist
      ON areas USING GIST (boundary)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_areas_workspace_parent
      ON areas (workspace_id, parent_id)
      WHERE archived_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS areas');
  }
}
