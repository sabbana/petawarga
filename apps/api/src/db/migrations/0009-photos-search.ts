import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PhotosSearch1735261200009 implements MigrationInterface {
  name = 'PhotosSearch1735261200009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE house_photos (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        house_id uuid NOT NULL,
        uploaded_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        object_key text NOT NULL,
        content_type text NOT NULL
          CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
        byte_size integer NOT NULL
          CHECK (byte_size > 0 AND byte_size <= 5242880),
        width integer NOT NULL CHECK (width > 0),
        height integer NOT NULL CHECK (height > 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_house_photos_workspace_object_key
          UNIQUE (workspace_id, object_key),
        CONSTRAINT fk_house_photos_house_same_workspace
          FOREIGN KEY (workspace_id, house_id)
          REFERENCES houses(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_house_photos_workspace_house
      ON house_photos (workspace_id, house_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS house_photos');
  }
}
