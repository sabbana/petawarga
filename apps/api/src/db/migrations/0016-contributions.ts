import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Contributions1735261200016 implements MigrationInterface {
  name = 'Contributions1735261200016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE contribution_proposals (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        building_id uuid NOT NULL,
        base_version integer NOT NULL CHECK (base_version >= 1),
        author_user_id uuid NOT NULL REFERENCES users(id),
        patch_json jsonb NOT NULL CHECK (jsonb_typeof(patch_json) = 'object'),
        summary text NULL CHECK (summary IS NULL OR length(summary) <= 240),
        status text NOT NULL DEFAULT 'PENDING'
          CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'STALE')),
        moderation_reason text NULL CHECK (moderation_reason IS NULL OR length(moderation_reason) <= 300),
        reviewed_by_user_id uuid NULL REFERENCES users(id),
        reviewed_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_contribution_proposals_building_same_workspace
          FOREIGN KEY (workspace_id, building_id)
          REFERENCES buildings(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_contribution_proposals_workspace_status
      ON contribution_proposals (workspace_id, status, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_contribution_proposals_building
      ON contribution_proposals (workspace_id, building_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS idx_contribution_proposals_building');
    await queryRunner.query('DROP INDEX IF EXISTS idx_contribution_proposals_workspace_status');
    await queryRunner.query('DROP TABLE IF EXISTS contribution_proposals');
  }
}
