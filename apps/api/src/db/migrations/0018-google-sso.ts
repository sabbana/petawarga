import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds optional Google SSO identity linkage (D38):
 * - Allows SSO-only accounts to have a NULL password_hash (password login still returns generic 401).
 * - Links external OAuth provider subjects to local users deterministically and idempotently.
 */
export class GoogleSso1735261200018 implements MigrationInterface {
  name = 'GoogleSso1735261200018';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL`);

    await queryRunner.query(`
      CREATE TABLE user_oauth_identities (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider text NOT NULL CHECK (provider IN ('google')),
        provider_subject text NOT NULL,
        email_normalized text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_user_oauth_provider_subject UNIQUE (provider, provider_subject),
        CONSTRAINT uq_user_oauth_user_provider UNIQUE (user_id, provider)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX idx_user_oauth_identities_user_id ON user_oauth_identities(user_id)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_user_oauth_identities_user_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_oauth_identities`);
    // Only restore NOT NULL if no SSO-only users exist without a password hash.
    await queryRunner.query(`
      UPDATE users SET password_hash = '!sso-disabled!' WHERE password_hash IS NULL
    `);
    await queryRunner.query(`ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL`);
  }
}
