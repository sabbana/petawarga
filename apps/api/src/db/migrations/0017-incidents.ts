import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Incidents1735261200017 implements MigrationInterface {
  name = 'Incidents1735261200017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE incident_reports (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        area_id uuid NULL,
        category text NOT NULL CHECK (
          category IN ('FLOOD', 'BRIDGE_COLLAPSE', 'LANDSLIDE', 'FALLEN_TREE', 'FIRE', 'ROAD_BLOCKED', 'OTHER')
        ),
        severity text NOT NULL DEFAULT 'MEDIUM' CHECK (
          severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
        ),
        status text NOT NULL DEFAULT 'REPORTED' CHECK (
          status IN ('REPORTED', 'VERIFIED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED')
        ),
        title text NOT NULL CHECK (char_length(trim(title)) > 0 AND length(title) <= 120),
        description text NULL CHECK (description IS NULL OR length(description) <= 400),
        water_depth_cm integer NULL CHECK (water_depth_cm IS NULL OR (water_depth_cm >= 1 AND water_depth_cm <= 1000)),
        geometry geometry(Geometry, 4326) NOT NULL,
        reported_by_user_id uuid NOT NULL REFERENCES users(id),
        verified_by_user_id uuid NULL REFERENCES users(id),
        verified_at timestamptz NULL,
        expires_at timestamptz NOT NULL,
        resolved_at timestamptz NULL,
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_incident_reports_workspace_id UNIQUE (workspace_id, id),
        CONSTRAINT fk_incident_reports_area_same_workspace
          FOREIGN KEY (workspace_id, area_id)
          REFERENCES areas(workspace_id, id)
          ON DELETE SET NULL,
        CONSTRAINT chk_incident_geometry_valid CHECK (
          ST_SRID(geometry) = 4326
          AND ST_IsValid(geometry)
          AND NOT ST_IsEmpty(geometry)
          AND GeometryType(geometry) IN ('POINT', 'POLYGON', 'LINESTRING')
        )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_incident_reports_geom_gist
      ON incident_reports USING GIST (geometry)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_incident_reports_workspace_active
      ON incident_reports (workspace_id, status, expires_at DESC)
      WHERE archived_at IS NULL
    `);

    await queryRunner.query(`
      CREATE TABLE incident_photos (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        incident_id uuid NOT NULL,
        object_key text NOT NULL,
        content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
        byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 4194304),
        width integer NOT NULL CHECK (width > 0 AND width <= 2048),
        height integer NOT NULL CHECK (height > 0 AND height <= 2048),
        public_visible boolean NOT NULL DEFAULT false,
        uploaded_by_user_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_incident_photos_workspace_object_key UNIQUE (workspace_id, object_key),
        CONSTRAINT fk_incident_photos_incident_same_workspace
          FOREIGN KEY (workspace_id, incident_id)
          REFERENCES incident_reports(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_incident_photos_lookup
      ON incident_photos (workspace_id, incident_id, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE TABLE incident_share_links (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        area_id uuid NULL,
        token_hash text NOT NULL UNIQUE,
        ttl_hours integer NOT NULL CHECK (ttl_hours IN (24, 168, 720)),
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL,
        created_by_user_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_incident_share_expires_after_created CHECK (expires_at > created_at),
        CONSTRAINT fk_incident_share_area_same_workspace
          FOREIGN KEY (workspace_id, area_id)
          REFERENCES areas(workspace_id, id)
          ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_incident_share_workspace_active
      ON incident_share_links (workspace_id, created_at DESC)
      WHERE revoked_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS incident_share_links');
    await queryRunner.query('DROP TABLE IF EXISTS incident_photos');
    await queryRunner.query('DROP TABLE IF EXISTS incident_reports');
  }
}
