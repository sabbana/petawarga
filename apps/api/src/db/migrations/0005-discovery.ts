import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Discovery1735261200005 implements MigrationInterface {
  name = 'Discovery1735261200005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE building_sources (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        building_id uuid NOT NULL,
        provider text NOT NULL,
        external_id text NOT NULL,
        source_geometry geometry(MultiPolygon, 4326) NOT NULL,
        source_revision text NULL,
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_building_sources_provider_ext UNIQUE (workspace_id, provider, external_id),
        CONSTRAINT fk_building_sources_building_same_workspace
          FOREIGN KEY (workspace_id, building_id)
          REFERENCES buildings(workspace_id, id)
          ON DELETE CASCADE,
        CONSTRAINT chk_building_sources_geom_valid CHECK (
          ST_SRID(source_geometry) = 4326
          AND ST_IsValid(source_geometry)
          AND NOT ST_IsEmpty(source_geometry)
        )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_building_sources_building_id
      ON building_sources (workspace_id, building_id)
    `);

    await queryRunner.query(`
      CREATE TABLE discovery_jobs (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        area_id uuid NOT NULL,
        requested_by uuid NOT NULL REFERENCES users(id),
        status text NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
        provider text NOT NULL,
        boundary_snapshot geometry(MultiPolygon, 4326) NOT NULL,
        cursor text NULL,
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        pages_processed integer NOT NULL DEFAULT 0 CHECK (pages_processed >= 0),
        processed_count integer NOT NULL DEFAULT 0 CHECK (processed_count >= 0),
        error_code text NULL,
        lease_expires_at timestamptz NULL,
        idempotency_key uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_discovery_jobs_idempotency UNIQUE (workspace_id, idempotency_key),
        CONSTRAINT fk_discovery_jobs_area_same_workspace
          FOREIGN KEY (workspace_id, area_id)
          REFERENCES areas(workspace_id, id)
          ON DELETE CASCADE,
        CONSTRAINT chk_discovery_jobs_boundary_valid CHECK (
          ST_SRID(boundary_snapshot) = 4326
          AND ST_IsValid(boundary_snapshot)
          AND NOT ST_IsEmpty(boundary_snapshot)
        )
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_discovery_active_job_per_area
      ON discovery_jobs (workspace_id, area_id)
      WHERE status IN ('PENDING', 'RUNNING')
    `);

    await queryRunner.query(`
      CREATE INDEX idx_discovery_jobs_workspace_created
      ON discovery_jobs (workspace_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS discovery_jobs');
    await queryRunner.query('DROP TABLE IF EXISTS building_sources');
  }
}
