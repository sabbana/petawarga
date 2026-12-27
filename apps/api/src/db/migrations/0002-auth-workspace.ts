import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AuthWorkspace1735261200002 implements MigrationInterface {
  name = 'AuthWorkspace1735261200002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email_normalized text NOT NULL UNIQUE,
        password_hash text NOT NULL,
        display_name text NOT NULL,
        status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE sessions (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash text NOT NULL UNIQUE,
        csrf_token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        absolute_expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL,
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (expires_at <= absolute_expires_at)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_sessions_user_id ON sessions (user_id)
    `);

    await queryRunner.query(`
      CREATE TABLE workspaces (
        id uuid PRIMARY KEY,
        name text NOT NULL CHECK (char_length(trim(name)) > 0),
        owner_user_id uuid NOT NULL REFERENCES users(id),
        visibility text NOT NULL DEFAULT 'PRIVATE' CHECK (visibility IN ('PRIVATE', 'SHARED', 'COMMUNITY')),
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_workspaces_owner_user_id ON workspaces (owner_user_id)
    `);

    await queryRunner.query(`
      CREATE TABLE workspace_members (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role text NOT NULL CHECK (role IN ('OWNER', 'ADMIN', 'EDITOR', 'VIEWER')),
        status text NOT NULL CHECK (status IN ('ACTIVE', 'REVOKED')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_workspace_members_workspace_user UNIQUE (workspace_id, user_id),
        CONSTRAINT uq_workspace_members_workspace_id UNIQUE (workspace_id, id)
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_workspace_single_owner
      ON workspace_members (workspace_id)
      WHERE role = 'OWNER' AND status = 'ACTIVE'
    `);

    await queryRunner.query(`
      CREATE INDEX idx_workspace_members_user_active
      ON workspace_members (user_id)
      WHERE status = 'ACTIVE'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS workspace_members');
    await queryRunner.query('DROP TABLE IF EXISTS workspaces');
    await queryRunner.query('DROP TABLE IF EXISTS sessions');
    await queryRunner.query('DROP TABLE IF EXISTS users');
  }
}
