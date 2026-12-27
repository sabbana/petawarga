import { HttpStatus, Injectable } from '@nestjs/common';
import type { HouseDto, OccupancyStatus, WorkspaceRole } from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  grantedRecordExistsSql,
  SharingPolicyService,
} from '../sharing-policy/sharing-policy.service';
import type { UpdateHouseDto } from './houses.dto';

interface HouseRow {
  id: string;
  workspace_id: string;
  building_id: string;
  area_id: string | null;
  label: string | null;
  house_number: string | null;
  address: string | null;
  occupancy_status: OccupancyStatus;
  version: number;
  created_at: Date;
  updated_at: Date;
}

function toHouseDto(row: HouseRow): HouseDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    buildingId: row.building_id,
    areaId: row.area_id,
    label: row.label,
    houseNumber: row.house_number,
    address: row.address,
    occupancyStatus: row.occupancy_status,
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function normalizeOptionalText(value: string | null | undefined, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class HousesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly sharingPolicyService: SharingPolicyService,
  ) {}

  /**
   * Ensures exactly one active house row exists for a registered residential building.
   * Called inside the caller's transaction (BR-06).
   */
  async ensureActiveHouseForBuilding(
    manager: EntityManager,
    workspaceId: string,
    buildingId: string,
    label?: string | null,
  ): Promise<string> {
    const existing = await manager.query<Array<{ id: string }>>(
      `
        SELECT id FROM houses
        WHERE workspace_id = $1 AND building_id = $2 AND archived_at IS NULL
        LIMIT 1
      `,
      [workspaceId, buildingId],
    );
    if (existing[0]) {
      return existing[0].id;
    }

    const houseId = randomUUID();
    await manager.query(
      `
        INSERT INTO houses (id, workspace_id, building_id, label, occupancy_status, version)
        VALUES ($1, $2, $3, $4, 'UNKNOWN', 1)
      `,
      [houseId, workspaceId, buildingId, label ?? null],
    );
    return houseId;
  }

  async findActiveHouseIdByBuilding(
    manager: EntityManager,
    workspaceId: string,
    buildingId: string,
  ): Promise<string | null> {
    const rows = await manager.query<Array<{ id: string }>>(
      `
        SELECT id FROM houses
        WHERE workspace_id = $1 AND building_id = $2 AND archived_at IS NULL
        LIMIT 1
      `,
      [workspaceId, buildingId],
    );
    return rows[0]?.id ?? null;
  }

  async archiveByBuilding(
    manager: EntityManager,
    workspaceId: string,
    buildingId: string,
  ): Promise<void> {
    await manager.query(
      `
        UPDATE houses
        SET archived_at = now(), version = version + 1, updated_at = now()
        WHERE workspace_id = $1 AND building_id = $2 AND archived_at IS NULL
      `,
      [workspaceId, buildingId],
    );
  }

  async list(
    workspaceId: string,
    filters: {
      q?: string;
      areaId?: string;
      occupancy?: OccupancyStatus;
      page: number;
      rowsPerPage: number;
      role?: WorkspaceRole;
    },
  ): Promise<{ items: HouseDto[]; total: number }> {
    if (filters.areaId) {
      const areaRows = await this.dataSource.query<Array<{ id: string }>>(
        `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
        [workspaceId, filters.areaId],
      );
      if (!areaRows[0]) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
          id: 'Area tidak ditemukan',
          en: 'Area not found',
        });
      }
    }

    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(
      workspaceId,
      filters.role,
    );
    if (!accessFilter.unrestricted && !accessFilter.allowedCategories.has('HOUSE_DETAILS')) {
      return { items: [], total: 0 };
    }

    const params: unknown[] = [workspaceId];
    const conditions: string[] = [
      'h.workspace_id = $1',
      'h.archived_at IS NULL',
      'b.archived_at IS NULL',
      "b.state = 'REGISTERED'",
    ];
    if (!accessFilter.unrestricted) {
      conditions.push(grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id'));
    }

    if (filters.areaId) {
      params.push(filters.areaId);
      conditions.push(`b.area_id = $${params.length}`);
    }
    if (filters.occupancy) {
      params.push(filters.occupancy);
      conditions.push(`h.occupancy_status = $${params.length}`);
    }
    if (filters.q) {
      params.push(`%${filters.q}%`);
      const qParam = `$${params.length}`;
      conditions.push(
        `(COALESCE(h.label, '') ILIKE ${qParam} OR COALESCE(h.house_number, '') ILIKE ${qParam} OR COALESCE(h.address, '') ILIKE ${qParam} OR COALESCE(b.label, '') ILIKE ${qParam})`,
      );
    }

    const whereSql = conditions.join(' AND ');
    const countRows = await this.dataSource.query<Array<{ cnt: string }>>(
      `
        SELECT COUNT(*)::text AS cnt
        FROM houses h
        INNER JOIN buildings b ON b.workspace_id = h.workspace_id AND b.id = h.building_id
        WHERE ${whereSql}
      `,
      params,
    );
    const total = Number(countRows[0]?.cnt ?? 0);

    const offset = (filters.page - 1) * filters.rowsPerPage;
    params.push(filters.rowsPerPage, offset);
    const limitParam = `$${params.length - 1}`;
    const offsetParam = `$${params.length}`;

    const rows = await this.dataSource.query<HouseRow[]>(
      `
        SELECT
          h.id, h.workspace_id, h.building_id, b.area_id,
          COALESCE(h.label, b.label) AS label,
          h.house_number, h.address, h.occupancy_status,
          h.version, h.created_at, h.updated_at
        FROM houses h
        INNER JOIN buildings b ON b.workspace_id = h.workspace_id AND b.id = h.building_id
        WHERE ${whereSql}
        ORDER BY h.created_at DESC, h.id ASC
        LIMIT ${limitParam} OFFSET ${offsetParam}
      `,
      params,
    );

    return {
      items: rows.map(toHouseDto),
      total,
    };
  }

  async getOne(
    workspaceId: string,
    houseId: string,
    role?: WorkspaceRole,
  ): Promise<HouseDto> {
    const granted = await this.sharingPolicyService.isRecordGranted(
      workspaceId,
      role,
      'HOUSE_DETAILS',
      'HOUSE',
      houseId,
    );
    if (!granted) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Rumah tidak ditemukan',
        en: 'House not found',
      });
    }

    const rows = await this.dataSource.query<HouseRow[]>(
      `
        SELECT
          h.id, h.workspace_id, h.building_id, b.area_id,
          h.label, h.house_number, h.address, h.occupancy_status,
          h.version, h.created_at, h.updated_at
        FROM houses h
        INNER JOIN buildings b ON b.workspace_id = h.workspace_id AND b.id = h.building_id
        WHERE h.workspace_id = $1 AND h.id = $2 AND h.archived_at IS NULL AND b.archived_at IS NULL
      `,
      [workspaceId, houseId],
    );
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Rumah tidak ditemukan',
        en: 'House not found',
      });
    }
    return toHouseDto(rows[0]);
  }

  async update(
    workspaceId: string,
    houseId: string,
    expectedVersion: number,
    dto: UpdateHouseDto,
  ): Promise<HouseDto> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<HouseRow[]>(
        `
          SELECT
            h.id, h.workspace_id, h.building_id, b.area_id,
            h.label, h.house_number, h.address, h.occupancy_status,
            h.version, h.created_at, h.updated_at
          FROM houses h
          INNER JOIN buildings b ON b.workspace_id = h.workspace_id AND b.id = h.building_id
          WHERE h.workspace_id = $1 AND h.id = $2 AND h.archived_at IS NULL AND b.archived_at IS NULL
          FOR UPDATE OF h
        `,
        [workspaceId, houseId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Rumah tidak ditemukan',
          en: 'House not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi rumah sudah berubah, muat ulang',
          en: 'House version conflict, please refresh',
        });
      }

      const nextLabel = normalizeOptionalText(dto.label, current.label);
      const nextHouseNumber = normalizeOptionalText(dto.houseNumber, current.house_number);
      const nextAddress = normalizeOptionalText(dto.address, current.address);
      const nextOccupancy = dto.occupancyStatus ?? current.occupancy_status;
      if (nextOccupancy === 'VACANT') {
        const activeHoldings = await manager.query<Array<{ id: string }>>(
          `
            SELECT id FROM house_holdings
            WHERE workspace_id = $1 AND house_id = $2 AND end_on IS NULL
            LIMIT 1
          `,
          [workspaceId, houseId],
        );
        if (activeHoldings[0]) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-OCCUPANCY-VACANT-CONFLICT', {
            id: 'Rumah tidak dapat ditandai KOSONG selama masih ada keluarga aktif',
            en: 'Cannot set house to VACANT while active occupancy exists',
          });
        }
      }

      const result = await manager.query<[HouseRow[], number]>(
        `
          UPDATE houses
          SET
            label = $1,
            house_number = $2,
            address = $3,
            occupancy_status = $4,
            version = version + 1,
            updated_at = now()
          WHERE workspace_id = $5 AND id = $6 AND version = $7 AND archived_at IS NULL
          RETURNING
            id, workspace_id, building_id, NULL::uuid AS area_id,
            label, house_number, address, occupancy_status,
            version, created_at, updated_at
        `,
        [
          nextLabel,
          nextHouseNumber,
          nextAddress,
          nextOccupancy,
          workspaceId,
          houseId,
          expectedVersion,
        ],
      );

      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as HouseRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi rumah sudah berubah, muat ulang',
          en: 'House version conflict, please refresh',
        });
      }
      return toHouseDto({ ...updated, area_id: current.area_id });
    });
  }
}
