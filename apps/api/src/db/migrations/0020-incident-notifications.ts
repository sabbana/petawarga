import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds per-workspace incident moderation notification preferences (D40):
 * - email_on_incident_report (default true; uses configured MailProvider/Resend)
 * - telegram_enabled & telegram_chat_id (uses server-side TELEGRAM_BOT_TOKEN; zero secrets in DB)
 */
export class IncidentNotifications1735261200020 implements MigrationInterface {
  name = 'IncidentNotifications1735261200020';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE workspace_notification_settings (
        workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
        email_on_incident_report boolean NOT NULL DEFAULT true,
        telegram_enabled boolean NOT NULL DEFAULT false,
        telegram_chat_id text NULL CHECK (
          telegram_chat_id IS NULL OR (char_length(telegram_chat_id) >= 5 AND length(telegram_chat_id) <= 64)
        ),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS workspace_notification_settings');
  }
}
