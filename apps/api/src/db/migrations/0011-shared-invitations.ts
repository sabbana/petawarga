import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SharedInvitations1735261200011 implements MigrationInterface {
  name = 'SharedInvitations1735261200011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE workspace_invitations (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        invited_by_user_id uuid NOT NULL REFERENCES users(id),
        role text NOT NULL CHECK (role IN ('ADMIN', 'EDITOR', 'VIEWER')),
        invitee_email_normalized text NULL,
        token_hash text NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        used_at timestamptz NULL,
        used_by_user_id uuid NULL REFERENCES users(id),
        revoked_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (expires_at > created_at)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_workspace_invitations_workspace_created
      ON workspace_invitations (workspace_id, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_workspace_invitations_pending
      ON workspace_invitations (workspace_id, expires_at)
      WHERE used_at IS NULL AND revoked_at IS NULL
    `);

    // Minimal security audit log (zero PII, zero tokens, zero personal note payloads).
    await queryRunner.query(`
      CREATE TABLE audit_events (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        actor_user_id uuid NULL REFERENCES users(id),
        action text NOT NULL,
        object_id uuid NULL,
        trace_id text NOT NULL,
        outcome text NOT NULL CHECK (outcome IN ('ok', 'denied', 'error')),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_audit_events_workspace_created
      ON audit_events (workspace_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS audit_events');
    await queryRunner.query('DROP TABLE IF EXISTS workspace_invitations');
  }
}
