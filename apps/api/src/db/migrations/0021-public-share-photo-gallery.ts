import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D42: Opt-in public photo gallery for eligible non-residential public share links.
 * Strictly defaults to false (private) and includes a DB-level CHECK preventing
 * any photo attached to a residential house (`house_id IS NOT NULL`) from ever
 * being marked public_visible = true.
 */
export class PublicSharePhotoGallery1735261200021 implements MigrationInterface {
  name = 'PublicSharePhotoGallery1735261200021';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE house_photos
        ADD COLUMN IF NOT EXISTS public_visible BOOLEAN NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'chk_house_photos_public_only_non_house'
        ) THEN
          ALTER TABLE house_photos
            ADD CONSTRAINT chk_house_photos_public_only_non_house
            CHECK (NOT public_visible OR house_id IS NULL);
        END IF;
      END
      $$
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_house_photos_public_building
        ON house_photos (workspace_id, building_id, created_at DESC)
        WHERE public_visible = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_house_photos_public_building`);
    await queryRunner.query(`
      ALTER TABLE house_photos
        DROP CONSTRAINT IF EXISTS chk_house_photos_public_only_non_house
    `);
    await queryRunner.query(`
      ALTER TABLE house_photos
        DROP COLUMN IF EXISTS public_visible
    `);
  }
}
