import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CommunityDiscovery1735261200015 implements MigrationInterface {
  name = 'CommunityDiscovery1735261200015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE workspaces
      ADD COLUMN IF NOT EXISTS region_label text NULL
        CHECK (region_label IS NULL OR length(region_label) <= 80),
      ADD COLUMN IF NOT EXISTS discoverable boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      CREATE TABLE community_join_requests (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        requester_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        message text NULL CHECK (message IS NULL OR length(message) <= 300),
        status text NOT NULL DEFAULT 'PENDING'
          CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
        reviewed_by_user_id uuid NULL REFERENCES users(id),
        reviewed_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_community_join_pending
      ON community_join_requests (workspace_id, requester_user_id)
      WHERE status = 'PENDING'
    `);

    await queryRunner.query(`
      CREATE INDEX idx_community_join_workspace_status
      ON community_join_requests (workspace_id, status, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_workspaces_community_discoverable
      ON workspaces (visibility, discoverable)
      WHERE archived_at IS NULL AND visibility = 'COMMUNITY' AND discoverable = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS idx_workspaces_community_discoverable');
    await queryRunner.query('DROP INDEX IF EXISTS idx_community_join_workspace_status');
    await queryRunner.query('DROP INDEX IF EXISTS uq_community_join_pending');
    await queryRunner.query('DROP TABLE IF EXISTS community_join_requests');
    await queryRunner.query(`
      ALTER TABLE workspaces
      DROP COLUMN IF EXISTS discoverable,
      DROP COLUMN IF EXISTS region_label
    `);
  }
}
