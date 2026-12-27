import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Households1735261200007 implements MigrationInterface {
  name = 'Households1735261200007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS btree_gist');

    await queryRunner.query(`
      CREATE TABLE households (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        label text NULL,
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_households_workspace_id UNIQUE (workspace_id, id)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE house_holdings (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        house_id uuid NOT NULL,
        household_id uuid NOT NULL,
        relation text NOT NULL DEFAULT 'UNKNOWN'
          CHECK (relation IN ('OWNER', 'TENANT', 'OTHER', 'UNKNOWN')),
        start_on date NOT NULL,
        end_on date NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_house_holdings_house_same_workspace
          FOREIGN KEY (workspace_id, house_id)
          REFERENCES houses(workspace_id, id)
          ON DELETE CASCADE,
        CONSTRAINT fk_house_holdings_household_same_workspace
          FOREIGN KEY (workspace_id, household_id)
          REFERENCES households(workspace_id, id)
          ON DELETE CASCADE,
        CONSTRAINT chk_house_holdings_dates CHECK (end_on IS NULL OR end_on >= start_on),
        CONSTRAINT excl_house_holdings_no_overlap
          EXCLUDE USING gist (
            workspace_id WITH =,
            household_id WITH =,
            daterange(start_on, COALESCE(end_on, 'infinity'::date), '[)') WITH &&
          )
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_house_holdings_active_household
      ON house_holdings (workspace_id, household_id)
      WHERE end_on IS NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_house_holdings_house_active
      ON house_holdings (workspace_id, house_id)
      WHERE end_on IS NULL
    `);

    await queryRunner.query(`
      CREATE TABLE family_members (
        id uuid PRIMARY KEY,
        workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        household_id uuid NOT NULL,
        display_name text NULL,
        nickname text NULL,
        relation text NULL,
        is_head boolean NOT NULL DEFAULT false,
        version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
        archived_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_family_members_workspace_id UNIQUE (workspace_id, id),
        CONSTRAINT fk_family_members_household_same_workspace
          FOREIGN KEY (workspace_id, household_id)
          REFERENCES households(workspace_id, id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_family_members_single_active_head
      ON family_members (workspace_id, household_id)
      WHERE is_head = true AND archived_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS family_members');
    await queryRunner.query('DROP TABLE IF EXISTS house_holdings');
    await queryRunner.query('DROP TABLE IF EXISTS households');
    // Intentionally do not drop btree_gist on normal rollback.
  }
}
