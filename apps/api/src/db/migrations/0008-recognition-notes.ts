import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RecognitionNotes1735261200008 implements MigrationInterface {
  name = 'RecognitionNotes1735261200008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE house_notes (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        house_id uuid NOT NULL,
        author_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body text NOT NULL,
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_house_notes_house_same_workspace
          FOREIGN KEY (workspace_id, house_id)
          REFERENCES houses(workspace_id, id)
          ON DELETE CASCADE,
        CONSTRAINT chk_house_notes_body_nonempty CHECK (length(btrim(body)) > 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_house_notes_actor_house
      ON house_notes (workspace_id, house_id, author_user_id, created_at DESC)
    `);

    await queryRunner.query(`
      CREATE TABLE house_recognition (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        house_id uuid NOT NULL,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        recognition_status text NOT NULL DEFAULT 'UNKNOWN'
          CHECK (recognition_status IN ('UNKNOWN', 'PARTIAL', 'KNOWN')),
        is_home boolean NOT NULL DEFAULT false,
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_house_recognition_user_house
          UNIQUE (workspace_id, house_id, user_id),
        CONSTRAINT fk_house_recognition_house_same_workspace
          FOREIGN KEY (workspace_id, house_id)
          REFERENCES houses(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_house_recognition_single_home
      ON house_recognition (workspace_id, user_id)
      WHERE is_home = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS house_recognition');
    await queryRunner.query('DROP TABLE IF EXISTS house_notes');
  }
}
