import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AuthEmailTokens1735261200014 implements MigrationInterface {
  name = 'AuthEmailTokens1735261200014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS email_verified_at timestamptz NULL
    `);

    await queryRunner.query(`
      CREATE TABLE auth_action_tokens (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose text NOT NULL CHECK (purpose IN ('PASSWORD_RESET', 'EMAIL_VERIFY')),
        token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
        expires_at timestamptz NOT NULL,
        used_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_auth_action_tokens_expiry CHECK (expires_at > created_at)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_auth_action_tokens_user_purpose
      ON auth_action_tokens (user_id, purpose)
      WHERE used_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS auth_action_tokens');
    await queryRunner.query('ALTER TABLE users DROP COLUMN IF EXISTS email_verified_at');
  }
}
