import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  FamilyMemberDto,
  HoldingRelation,
  HouseHoldingDto,
  HouseholdDto,
  PersonDirectoryItemDto,
  WorkspaceRole,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { extractPgErrorCode } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  grantedRecordExistsSql,
  SharingPolicyService,
} from '../sharing-policy/sharing-policy.service';
import type {
  CreateFamilyMemberDto,
  CreateHouseholdDto,
  EndOccupancyDto,
  MoveHouseholdDto,
  UpdateFamilyMemberDto,
  UpdateHouseholdDto,
} from './households.dto';

interface HoldingRow {
  id: string;
  house_id: string;
  household_id: string;
  relation: HoldingRelation;
  start_on: string | Date;
  end_on: string | Date | null;
}

interface HouseholdRow {
  id: string;
  workspace_id: string;
  label: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

interface MemberRow {
  id: string;
  household_id: string;
  display_name: string | null;
  nickname: string | null;
  relation: string | null;
  is_head: boolean;
  version: number;
}

function formatDateOnly(value: string | Date): string {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function trimNullable(value: string | null | undefined, fallback: string | null = null): string | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toHoldingDto(row: HoldingRow): HouseHoldingDto {
  return {
    id: row.id,
    houseId: row.house_id,
    householdId: row.household_id,
    relation: row.relation,
    startOn: formatDateOnly(row.start_on),
    endOn: row.end_on ? formatDateOnly(row.end_on) : null,
  };
}

function toMemberDto(row: MemberRow): FamilyMemberDto {
  return {
    id: row.id,
    householdId: row.household_id,
    displayName: row.display_name,
    nickname: row.nickname,
    relation: row.relation,
    isHead: row.is_head,
    version: row.version,
  };
}

@Injectable()
export class HouseholdsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly sharingPolicyService: SharingPolicyService,
  ) {}

  private async assertHouseActive(
    manager: EntityManager,
    workspaceId: string,
    houseId: string,
  ): Promise<{ id: string; occupancy_status: string }> {
    const rows = await manager.query<Array<{ id: string; occupancy_status: string }>>(
      `
        SELECT h.id, h.occupancy_status
        FROM houses h
        INNER JOIN buildings b ON b.workspace_id = h.workspace_id AND b.id = h.building_id
        WHERE h.workspace_id = $1 AND h.id = $2 AND h.archived_at IS NULL AND b.archived_at IS NULL
        FOR UPDATE OF h
      `,
      [workspaceId, houseId],
    );
    const house = rows[0];
    if (!house) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
        id: 'Rumah tidak ditemukan',
        en: 'House not found',
      });
    }
    return house;
  }

  private async loadHouseholdDto(
    manager: EntityManager,
    workspaceId: string,
    householdId: string,
  ): Promise<HouseholdDto> {
    const hhRows = await manager.query<HouseholdRow[]>(
      `
        SELECT id, workspace_id, label, version, created_at, updated_at
        FROM households
        WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
      `,
      [workspaceId, householdId],
    );
    const hh = hhRows[0];
    if (!hh) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Keluarga tidak ditemukan',
        en: 'Household not found',
      });
    }

    const holdingRows = await manager.query<HoldingRow[]>(
      `
        SELECT id, house_id, household_id, relation, start_on, end_on
        FROM house_holdings
        WHERE workspace_id = $1 AND household_id = $2 AND end_on IS NULL
        LIMIT 1
      `,
      [workspaceId, householdId],
    );

    const memberRows = await manager.query<MemberRow[]>(
      `
        SELECT id, household_id, display_name, nickname, relation, is_head, version
        FROM family_members
        WHERE workspace_id = $1 AND household_id = $2 AND archived_at IS NULL
        ORDER BY is_head DESC, created_at ASC, id ASC
      `,
      [workspaceId, householdId],
    );

    return {
      id: hh.id,
      workspaceId: hh.workspace_id,
      label: hh.label,
      version: hh.version,
      activeHolding: holdingRows[0] ? toHoldingDto(holdingRows[0]) : null,
      members: memberRows.map(toMemberDto),
      createdAt: new Date(hh.created_at).toISOString(),
      updatedAt: new Date(hh.updated_at).toISOString(),
    };
  }

  async listByHouse(
    workspaceId: string,
    houseId: string,
    role?: WorkspaceRole,
  ): Promise<HouseholdDto[]> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (!accessFilter.unrestricted) {
      const houseGranted = await this.sharingPolicyService.isRecordGranted(
        workspaceId,
        role,
        'HOUSE_DETAILS',
        'HOUSE',
        houseId,
      );
      if (!houseGranted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
          id: 'Rumah tidak ditemukan',
          en: 'House not found',
        });
      }
      if (!accessFilter.allowedCategories.has('HOUSEHOLDS')) {
        return [];
      }
    }

    const householdGrantClause = accessFilter.unrestricted
      ? ''
      : `AND ${grantedRecordExistsSql('$1', 'HOUSEHOLDS', 'HOUSEHOLD', 'hh.id')}`;
    const allowMembers =
      accessFilter.unrestricted || accessFilter.allowedCategories.has('FAMILY_MEMBERS');
    const memberGrantClause = accessFilter.unrestricted
      ? ''
      : `AND ${grantedRecordExistsSql('$1', 'FAMILY_MEMBERS', 'FAMILY_MEMBER', 'family_members.id')}`;

    return this.dataSource.transaction(async (manager) => {
      await this.assertHouseActive(manager, workspaceId, houseId);

      // Single batched query set (eliminates N+1 per household).
      const hhRows = await manager.query<HouseholdRow[]>(
        `
          SELECT hh.id, hh.workspace_id, hh.label, hh.version, hh.created_at, hh.updated_at
          FROM households hh
          INNER JOIN house_holdings ho
            ON ho.workspace_id = hh.workspace_id AND ho.household_id = hh.id
          WHERE hh.workspace_id = $1
            AND ho.house_id = $2
            AND ho.end_on IS NULL
            AND hh.archived_at IS NULL
            ${householdGrantClause}
          ORDER BY ho.start_on ASC, hh.created_at ASC
        `,
        [workspaceId, houseId],
      );

      if (hhRows.length === 0) {
        return [];
      }

      const householdIds = hhRows.map((row) => row.id);
      const [holdingRows, memberRows] = await Promise.all([
        manager.query<HoldingRow[]>(
          `
            SELECT id, house_id, household_id, relation, start_on, end_on
            FROM house_holdings
            WHERE workspace_id = $1
              AND household_id = ANY($2::uuid[])
              AND end_on IS NULL
          `,
          [workspaceId, householdIds],
        ),
        allowMembers
          ? manager.query<MemberRow[]>(
              `
                SELECT id, household_id, display_name, nickname, relation, is_head, version
                FROM family_members
                WHERE workspace_id = $1
                  AND household_id = ANY($2::uuid[])
                  AND archived_at IS NULL
                  ${memberGrantClause}
                ORDER BY is_head DESC, created_at ASC, id ASC
              `,
              [workspaceId, householdIds],
            )
          : Promise.resolve<MemberRow[]>([]),
      ]);

      const holdingByHousehold = new Map<string, HoldingRow>();
      for (const h of holdingRows) {
        holdingByHousehold.set(h.household_id, h);
      }
      const membersByHousehold = new Map<string, FamilyMemberDto[]>();
      for (const m of memberRows) {
        const list = membersByHousehold.get(m.household_id) ?? [];
        list.push(toMemberDto(m));
        membersByHousehold.set(m.household_id, list);
      }

      return hhRows.map((hh) => {
        const holding = holdingByHousehold.get(hh.id);
        return {
          id: hh.id,
          workspaceId: hh.workspace_id,
          label: hh.label,
          version: hh.version,
          activeHolding: holding ? toHoldingDto(holding) : null,
          members: membersByHousehold.get(hh.id) ?? [],
          createdAt: new Date(hh.created_at).toISOString(),
          updatedAt: new Date(hh.updated_at).toISOString(),
        };
      });
    });
  }

  async listPeople(
    workspaceId: string,
    role?: WorkspaceRole,
  ): Promise<PersonDirectoryItemDto[]> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (
      !accessFilter.unrestricted &&
      (!accessFilter.allowedCategories.has('FAMILY_MEMBERS') ||
        !accessFilter.allowedCategories.has('HOUSEHOLDS') ||
        !accessFilter.allowedCategories.has('HOUSE_DETAILS'))
    ) {
      return [];
    }

    const grantClauses = accessFilter.unrestricted
      ? ''
      : `
          AND ${grantedRecordExistsSql('$1', 'FAMILY_MEMBERS', 'FAMILY_MEMBER', 'fm.id')}
          AND ${grantedRecordExistsSql('$1', 'HOUSEHOLDS', 'HOUSEHOLD', 'hh.id')}
          AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}
        `;

    const rows = await this.dataSource.query<
      Array<{
        id: string;
        household_id: string;
        household_label: string | null;
        house_id: string;
        building_id: string;
        house_label: string | null;
        display_name: string | null;
        nickname: string | null;
        relation: string | null;
        is_head: boolean;
      }>
    >(
      `
        SELECT
          fm.id,
          fm.household_id,
          hh.label AS household_label,
          h.id AS house_id,
          h.building_id,
          h.label AS house_label,
          fm.display_name,
          fm.nickname,
          fm.relation,
          fm.is_head
        FROM family_members fm
        INNER JOIN households hh
          ON hh.workspace_id = fm.workspace_id
         AND hh.id = fm.household_id
         AND hh.archived_at IS NULL
        INNER JOIN house_holdings ho
          ON ho.workspace_id = hh.workspace_id
         AND ho.household_id = hh.id
         AND ho.end_on IS NULL
        INNER JOIN houses h
          ON h.workspace_id = ho.workspace_id
         AND h.id = ho.house_id
         AND h.archived_at IS NULL
        INNER JOIN buildings b
          ON b.workspace_id = h.workspace_id
         AND b.id = h.building_id
         AND b.archived_at IS NULL
        WHERE fm.workspace_id = $1
          AND fm.archived_at IS NULL
          ${grantClauses}
        ORDER BY COALESCE(fm.display_name, fm.nickname, '') ASC, fm.created_at ASC
      `,
      [workspaceId],
    );

    return rows.map((row) => ({
      id: row.id,
      householdId: row.household_id,
      householdLabel: row.household_label,
      houseId: row.house_id,
      buildingId: row.building_id,
      houseLabel: row.house_label,
      displayName: row.display_name,
      nickname: row.nickname,
      relation: row.relation,
      isHead: row.is_head,
    }));
  }

  async createInHouse(
    workspaceId: string,
    houseId: string,
    dto: CreateHouseholdDto,
  ): Promise<HouseholdDto> {
    return this.dataSource.transaction(async (manager) => {
      const house = await this.assertHouseActive(manager, workspaceId, houseId);
      if (house.occupancy_status === 'VACANT') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-HOUSE-VACANT-CONFLICT', {
          id: 'Rumah berstatus KOSONG; ubah status hunian terlebih dahulu sebelum menambah keluarga aktif',
          en: 'Cannot add active household to a VACANT house',
        });
      }

      const householdId = randomUUID();
      const label = trimNullable(dto.label, null);
      const startOn = dto.startOn ?? todayIsoDate();
      const relation = dto.relation ?? 'UNKNOWN';

      await manager.query(
        `INSERT INTO households (id, workspace_id, label, version) VALUES ($1, $2, $3, 1)`,
        [householdId, workspaceId, label],
      );

      await manager.query(
        `
          INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on, end_on)
          VALUES ($1, $2, $3, $4, $5, $6::date, NULL)
        `,
        [randomUUID(), workspaceId, houseId, householdId, relation, startOn],
      );

      return this.loadHouseholdDto(manager, workspaceId, householdId);
    });
  }

  async updateHousehold(
    workspaceId: string,
    householdId: string,
    expectedVersion: number,
    dto: UpdateHouseholdDto,
  ): Promise<HouseholdDto> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<HouseholdRow[]>(
        `
          SELECT id, workspace_id, label, version, created_at, updated_at
          FROM households
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, householdId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Keluarga tidak ditemukan',
          en: 'Household not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi keluarga sudah berubah, muat ulang',
          en: 'Household version conflict, please refresh',
        });
      }

      const nextLabel = trimNullable(dto.label, current.label);
      await manager.query(
        `
          UPDATE households
          SET label = $1, version = version + 1, updated_at = now()
          WHERE workspace_id = $2 AND id = $3 AND version = $4
        `,
        [nextLabel, workspaceId, householdId, expectedVersion],
      );

      return this.loadHouseholdDto(manager, workspaceId, householdId);
    });
  }

  async endOccupancy(
    workspaceId: string,
    householdId: string,
    dto: EndOccupancyDto,
  ): Promise<HouseHoldingDto> {
    return this.dataSource.transaction(async (manager) => {
      const activeRows = await manager.query<HoldingRow[]>(
        `
          SELECT id, house_id, household_id, relation, start_on, end_on
          FROM house_holdings
          WHERE workspace_id = $1 AND household_id = $2 AND end_on IS NULL
          FOR UPDATE
        `,
        [workspaceId, householdId],
      );
      const active = activeRows[0];
      if (!active) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-ACTIVE-HOLDING-NOT-FOUND', {
          id: 'Tidak ada hunian aktif untuk keluarga ini',
          en: 'No active occupancy found for household',
        });
      }

      const endOn = dto.endOn ?? todayIsoDate();
      const startOn = formatDateOnly(active.start_on);
      if (endOn < startOn) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-DATE-RANGE', {
          id: 'Tanggal selesai tidak boleh sebelum tanggal mulai',
          en: 'endOn must be on or after startOn',
        });
      }

      try {
        const result = await manager.query<[HoldingRow[], number]>(
          `
            UPDATE house_holdings
            SET end_on = $1::date, updated_at = now()
            WHERE id = $2
            RETURNING id, house_id, household_id, relation, start_on, end_on
          `,
          [endOn, active.id],
        );
        const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as HoldingRow[]);
        return toHoldingDto(rows[0]!);
      } catch (error) {
        if (extractPgErrorCode(error) === '23P01') {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-OCCUPANCY-OVERLAP', {
            id: 'Rentang tanggal hunian bertabrakan dengan riwayat sebelumnya',
            en: 'Occupancy date range overlaps existing history',
          });
        }
        throw error;
      }
    });
  }

  async moveHousehold(
    workspaceId: string,
    householdId: string,
    dto: MoveHouseholdDto,
  ): Promise<HouseHoldingDto> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const target = await this.assertHouseActive(manager, workspaceId, dto.targetHouseId);
        if (target.occupancy_status === 'VACANT') {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-HOUSE-VACANT-CONFLICT', {
            id: 'Rumah tujuan berstatus KOSONG; ubah status hunian terlebih dahulu',
            en: 'Cannot move household into a VACANT house',
          });
        }

        const activeRows = await manager.query<HoldingRow[]>(
          `
            SELECT id, house_id, household_id, relation, start_on, end_on
            FROM house_holdings
            WHERE workspace_id = $1 AND household_id = $2 AND end_on IS NULL
            FOR UPDATE
          `,
          [workspaceId, householdId],
        );
        const active = activeRows[0];
        if (!active) {
          throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-ACTIVE-HOLDING-NOT-FOUND', {
            id: 'Keluarga tidak ditemukan atau tidak punya hunian aktif',
            en: 'Active occupancy not found for household',
          });
        }

        if (active.house_id === dto.targetHouseId) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-MOVE-SAME-HOUSE', {
            id: 'Rumah tujuan sama dengan rumah saat ini',
            en: 'Target house is the same as current house',
          });
        }

        const currentStart = formatDateOnly(active.start_on);
        if (dto.startOn < currentStart) {
          throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-DATE-RANGE', {
            id: 'Tanggal pindah tidak boleh sebelum tanggal mulai hunian saat ini',
            en: 'Move startOn must be on or after current occupancy startOn',
          });
        }

        // Close old holding (history preserved, never deleted) using half-open [start_on, end_on).
        await manager.query(
          `UPDATE house_holdings SET end_on = $1::date, updated_at = now() WHERE id = $2`,
          [dto.startOn, active.id],
        );

        const inserted = await manager.query<HoldingRow[]>(
          `
            INSERT INTO house_holdings (id, workspace_id, house_id, household_id, relation, start_on, end_on)
            VALUES ($1, $2, $3, $4, $5, $6::date, NULL)
            RETURNING id, house_id, household_id, relation, start_on, end_on
          `,
          [randomUUID(), workspaceId, dto.targetHouseId, householdId, dto.relation ?? 'UNKNOWN', dto.startOn],
        );
        return toHoldingDto(inserted[0]!);
      });
    } catch (error) {
      const code = extractPgErrorCode(error);
      if (code === '23P01' || code === '23505') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-OCCUPANCY-OVERLAP', {
          id: 'Rentang tanggal pindah bertabrakan dengan riwayat hunian',
          en: 'Move date range overlaps existing occupancy history',
        });
      }
      throw error;
    }
  }

  async listMembers(
    workspaceId: string,
    householdId: string,
    role?: WorkspaceRole,
  ): Promise<FamilyMemberDto[]> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (!accessFilter.unrestricted) {
      const hhGranted = await this.sharingPolicyService.isRecordGranted(
        workspaceId,
        role,
        'HOUSEHOLDS',
        'HOUSEHOLD',
        householdId,
      );
      if (!hhGranted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Keluarga tidak ditemukan',
          en: 'Household not found',
        });
      }
      if (!accessFilter.allowedCategories.has('FAMILY_MEMBERS')) {
        return [];
      }
    }

    const hhRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM households WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, householdId],
    );
    if (!hhRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Keluarga tidak ditemukan',
        en: 'Household not found',
      });
    }

    const memberGrantClause = accessFilter.unrestricted
      ? ''
      : `AND ${grantedRecordExistsSql('$1', 'FAMILY_MEMBERS', 'FAMILY_MEMBER', 'family_members.id')}`;

    const rows = await this.dataSource.query<MemberRow[]>(
      `
        SELECT id, household_id, display_name, nickname, relation, is_head, version
        FROM family_members
        WHERE workspace_id = $1 AND household_id = $2 AND archived_at IS NULL
          ${memberGrantClause}
        ORDER BY is_head DESC, created_at ASC, id ASC
      `,
      [workspaceId, householdId],
    );
    return rows.map(toMemberDto);
  }

  async createMember(
    workspaceId: string,
    householdId: string,
    dto: CreateFamilyMemberDto,
  ): Promise<FamilyMemberDto> {
    const hhRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM households WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, householdId],
    );
    if (!hhRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Keluarga tidak ditemukan',
        en: 'Household not found',
      });
    }

    try {
      const inserted = await this.dataSource.query<MemberRow[]>(
        `
          INSERT INTO family_members (
            id, workspace_id, household_id, display_name, nickname, relation, is_head, version
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, 1)
          RETURNING id, household_id, display_name, nickname, relation, is_head, version
        `,
        [
          randomUUID(),
          workspaceId,
          householdId,
          trimNullable(dto.displayName, null),
          trimNullable(dto.nickname, null),
          trimNullable(dto.relation, null),
          dto.isHead ?? false,
        ],
      );
      return toMemberDto(inserted[0]!);
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DUPLICATE-HEAD', {
          id: 'Keluarga sudah memiliki satu kepala keluarga aktif',
          en: 'Household already has an active head of household',
        });
      }
      throw error;
    }
  }

  async updateMember(
    workspaceId: string,
    memberId: string,
    expectedVersion: number,
    dto: UpdateFamilyMemberDto,
  ): Promise<FamilyMemberDto> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const currentRows = await manager.query<MemberRow[]>(
          `
            SELECT id, household_id, display_name, nickname, relation, is_head, version
            FROM family_members
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
            FOR UPDATE
          `,
          [workspaceId, memberId],
        );
        const current = currentRows[0];
        if (!current) {
          throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
            id: 'Anggota keluarga tidak ditemukan',
            en: 'Family member not found',
          });
        }
        if (current.version !== expectedVersion) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
            id: 'Versi anggota keluarga sudah berubah, muat ulang',
            en: 'Member version conflict, please refresh',
          });
        }

        const result = await manager.query<[MemberRow[], number]>(
          `
            UPDATE family_members
            SET
              display_name = $1,
              nickname = $2,
              relation = $3,
              is_head = $4,
              version = version + 1,
              updated_at = now()
            WHERE workspace_id = $5 AND id = $6 AND version = $7 AND archived_at IS NULL
            RETURNING id, household_id, display_name, nickname, relation, is_head, version
          `,
          [
            trimNullable(dto.displayName, current.display_name),
            trimNullable(dto.nickname, current.nickname),
            trimNullable(dto.relation, current.relation),
            dto.isHead ?? current.is_head,
            workspaceId,
            memberId,
            expectedVersion,
          ],
        );
        const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as MemberRow[]);
        return toMemberDto(rows[0]!);
      });
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DUPLICATE-HEAD', {
          id: 'Keluarga sudah memiliki satu kepala keluarga aktif',
          en: 'Household already has an active head of household',
        });
      }
      throw error;
    }
  }

  async archiveMember(
    workspaceId: string,
    memberId: string,
    expectedVersion: number,
  ): Promise<{ id: string; archived: true }> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<Array<{ id: string; version: number }>>(
        `
          SELECT id, version FROM family_members
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, memberId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Anggota keluarga tidak ditemukan',
          en: 'Family member not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi anggota keluarga sudah berubah, muat ulang',
          en: 'Member version conflict, please refresh',
        });
      }

      await manager.query(
        `
          UPDATE family_members
          SET archived_at = now(), version = version + 1, updated_at = now()
          WHERE workspace_id = $1 AND id = $2 AND version = $3
        `,
        [workspaceId, memberId, expectedVersion],
      );
      return { id: memberId, archived: true };
    });
  }
}
