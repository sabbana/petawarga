import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BuildingProfiles1735261200010 implements MigrationInterface {
  name = 'BuildingProfiles1735261200010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE building_profiles (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        building_id uuid NOT NULL,
        category_subtype text NULL CHECK (category_subtype IS NULL OR length(category_subtype) <= 80),
        operational_status text NOT NULL DEFAULT 'UNKNOWN'
          CHECK (operational_status IN ('UNKNOWN', 'ACTIVE', 'TEMPORARILY_CLOSED', 'UNDER_RENOVATION', 'INACTIVE')),
        operating_hours text NULL CHECK (operating_hours IS NULL OR length(operating_hours) <= 120),
        contact_label text NULL CHECK (contact_label IS NULL OR length(contact_label) <= 120),
        short_description text NULL CHECK (short_description IS NULL OR length(short_description) <= 300),
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        archived_at timestamptz NULL,
        CONSTRAINT uq_building_profiles_workspace_building
          UNIQUE (workspace_id, building_id),
        CONSTRAINT fk_building_profiles_building_same_workspace
          FOREIGN KEY (workspace_id, building_id)
          REFERENCES buildings(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_building_profiles_workspace_status
      ON building_profiles (workspace_id, operational_status)
      WHERE archived_at IS NULL
    `);

    // Extend house_notes to support building-level author-only notes for non-residential buildings.
    await queryRunner.query(`
      ALTER TABLE house_notes
      ADD COLUMN building_id uuid NULL
    `);
    await queryRunner.query(`
      UPDATE house_notes n
      SET building_id = h.building_id
      FROM houses h
      WHERE h.workspace_id = n.workspace_id
        AND h.id = n.house_id
        AND n.building_id IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE house_notes
      ALTER COLUMN building_id SET NOT NULL,
      ALTER COLUMN house_id DROP NOT NULL,
      ADD CONSTRAINT fk_house_notes_building_same_workspace
        FOREIGN KEY (workspace_id, building_id)
        REFERENCES buildings(workspace_id, id)
        ON DELETE CASCADE
    `);
    await queryRunner.query(`
      CREATE INDEX idx_house_notes_workspace_building_author
      ON house_notes (workspace_id, building_id, author_user_id, created_at DESC)
    `);

    // Extend house_photos to support building-level private EXIF-stripped photos for non-residential buildings.
    await queryRunner.query(`
      ALTER TABLE house_photos
      ADD COLUMN building_id uuid NULL
    `);
    await queryRunner.query(`
      UPDATE house_photos p
      SET building_id = h.building_id
      FROM houses h
      WHERE h.workspace_id = p.workspace_id
        AND h.id = p.house_id
        AND p.building_id IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE house_photos
      ALTER COLUMN building_id SET NOT NULL,
      ALTER COLUMN house_id DROP NOT NULL,
      ADD CONSTRAINT fk_house_photos_building_same_workspace
        FOREIGN KEY (workspace_id, building_id)
        REFERENCES buildings(workspace_id, id)
        ON DELETE CASCADE
    `);
    await queryRunner.query(`
      CREATE INDEX idx_house_photos_workspace_building
      ON house_photos (workspace_id, building_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS idx_house_photos_workspace_building');
    await queryRunner.query(`
      ALTER TABLE house_photos
      DROP CONSTRAINT IF EXISTS fk_house_photos_building_same_workspace,
      DROP COLUMN IF EXISTS building_id
    `);
    await queryRunner.query('DELETE FROM house_photos WHERE house_id IS NULL');
    await queryRunner.query('ALTER TABLE house_photos ALTER COLUMN house_id SET NOT NULL');

    await queryRunner.query('DROP INDEX IF EXISTS idx_house_notes_workspace_building_author');
    await queryRunner.query(`
      ALTER TABLE house_notes
      DROP CONSTRAINT IF EXISTS fk_house_notes_building_same_workspace,
      DROP COLUMN IF EXISTS building_id
    `);
    await queryRunner.query('DELETE FROM house_notes WHERE house_id IS NULL');
    await queryRunner.query('ALTER TABLE house_notes ALTER COLUMN house_id SET NOT NULL');

    await queryRunner.query('DROP TABLE IF EXISTS building_profiles');
  }
}
