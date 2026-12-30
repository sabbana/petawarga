import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds opt-in anonymous citizen incident submissions scoped to public incident share links (D39):
 * - incident_share_links.allow_public_submissions (default false)
 * - incident_reports.reported_by_user_id nullable + submitted_via_share_id + reporter_label (moderator-only)
 * - incident_photos.uploaded_by_user_id nullable (still public_visible=false until OWNER/ADMIN opt-in)
 */
export class IncidentPublicSubmissions1735261200019 implements MigrationInterface {
  name = 'IncidentPublicSubmissions1735261200019';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE incident_share_links
      ADD COLUMN allow_public_submissions boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE incident_reports
      ALTER COLUMN reported_by_user_id DROP NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE incident_reports
      ADD COLUMN submitted_via_share_id uuid NULL REFERENCES incident_share_links(id) ON DELETE SET NULL,
      ADD COLUMN reporter_label text NULL CHECK (reporter_label IS NULL OR length(reporter_label) <= 80)
    `);

    await queryRunner.query(`
      ALTER TABLE incident_photos
      ALTER COLUMN uploaded_by_user_id DROP NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM incident_photos WHERE uploaded_by_user_id IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE incident_photos
      ALTER COLUMN uploaded_by_user_id SET NOT NULL
    `);
    await queryRunner.query(`
      DELETE FROM incident_reports WHERE reported_by_user_id IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE incident_reports
      DROP COLUMN IF EXISTS reporter_label,
      DROP COLUMN IF EXISTS submitted_via_share_id
    `);
    await queryRunner.query(`
      ALTER TABLE incident_reports
      ALTER COLUMN reported_by_user_id SET NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE incident_share_links
      DROP COLUMN IF EXISTS allow_public_submissions
    `);
  }
}
