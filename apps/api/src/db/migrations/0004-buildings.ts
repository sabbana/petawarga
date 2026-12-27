import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Buildings1735261200004 implements MigrationInterface {
  name = 'Buildings1735261200004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE buildings (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        area_id uuid NULL,
        state text NOT NULL CHECK (state IN ('CANDIDATE', 'REGISTERED', 'IGNORED')),
        classification text NOT NULL CHECK (classification IN (
          'UNKNOWN', 'RESIDENTIAL', 'COMMERCIAL', 'RELIGIOUS',
          'PUBLIC_FACILITY', 'EDUCATION', 'STORAGE', 'OTHER'
        )),
        mapping_method text NOT NULL CHECK (mapping_method IN ('PROVIDER', 'MANUAL_POLYGON', 'MANUAL_MARKER')),
        geometry geometry(Geometry, 4326) NOT NULL,
        label text NULL,
        overlap_status text NULL CHECK (overlap_status IN ('CONTAINED', 'PARTIAL')),
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_buildings_workspace_id UNIQUE (workspace_id, id),
        CONSTRAINT fk_buildings_area_same_workspace
          FOREIGN KEY (workspace_id, area_id)
          REFERENCES areas(workspace_id, id),
        CONSTRAINT chk_buildings_geom_valid CHECK (
          ST_SRID(geometry) = 4326
          AND ST_IsValid(geometry)
          AND NOT ST_IsEmpty(geometry)
        ),
        CONSTRAINT chk_buildings_method_geom_type CHECK (
          (mapping_method = 'MANUAL_MARKER' AND GeometryType(geometry) = 'POINT')
          OR (
            mapping_method IN ('PROVIDER', 'MANUAL_POLYGON')
            AND GeometryType(geometry) IN ('POLYGON', 'MULTIPOLYGON')
          )
        )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_buildings_geom_gist
      ON buildings USING GIST (geometry)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_buildings_workspace_area_state
      ON buildings (workspace_id, area_id, state)
      WHERE archived_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS buildings');
  }
}
