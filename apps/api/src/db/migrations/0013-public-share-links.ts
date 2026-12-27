import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PublicShareLinks1735261200013 implements MigrationInterface {
  name = 'PublicShareLinks1735261200013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE public_share_links (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        building_id uuid NOT NULL,
        token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
        ttl_days integer NOT NULL CHECK (ttl_days IN (7, 30)),
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL,
        revoked_by_user_id uuid NULL REFERENCES users(id),
        created_by_user_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_public_share_links_expiry CHECK (expires_at > created_at),
        CONSTRAINT fk_public_share_links_building_same_workspace
          FOREIGN KEY (workspace_id, building_id)
          REFERENCES buildings(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_public_share_links_active_lookup
      ON public_share_links (token_hash)
      WHERE revoked_at IS NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_public_share_links_workspace_building
      ON public_share_links (workspace_id, building_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS public_share_links');
  }
}
