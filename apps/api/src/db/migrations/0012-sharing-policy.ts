import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SharingPolicy1735261200012 implements MigrationInterface {
  name = 'SharingPolicy1735261200012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE workspace_sharing_policies (
        workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
        allowed_categories text[] NOT NULL DEFAULT '{}'
          CHECK (allowed_categories <@ ARRAY['BUILDING_GEOMETRY', 'HOUSE_DETAILS', 'HOUSEHOLDS', 'FAMILY_MEMBERS', 'PHOTOS']::text[]),
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        changed_by_user_id uuid NULL REFERENCES users(id),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE sharing_grants (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        record_type text NOT NULL
          CHECK (record_type IN ('BUILDING', 'HOUSE', 'HOUSEHOLD', 'FAMILY_MEMBER', 'PHOTO')),
        record_id uuid NOT NULL,
        category text NOT NULL
          CHECK (category IN ('BUILDING_GEOMETRY', 'HOUSE_DETAILS', 'HOUSEHOLDS', 'FAMILY_MEMBERS', 'PHOTOS')),
        authorization_basis text NOT NULL
          CHECK (char_length(trim(authorization_basis)) > 0 AND length(authorization_basis) <= 160),
        granted_by_user_id uuid NOT NULL REFERENCES users(id),
        granted_at timestamptz NOT NULL DEFAULT now(),
        revoked_at timestamptz NULL,
        revoked_by_user_id uuid NULL REFERENCES users(id)
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_sharing_grants_active
      ON sharing_grants (workspace_id, record_type, record_id, category)
      WHERE revoked_at IS NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_sharing_grants_workspace_lookup
      ON sharing_grants (workspace_id, category, record_type, record_id)
      WHERE revoked_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS sharing_grants');
    await queryRunner.query('DROP TABLE IF EXISTS workspace_sharing_policies');
  }
}
