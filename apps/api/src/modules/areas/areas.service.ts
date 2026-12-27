import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AREA_MAX_SQM,
  AREA_WARN_SQM,
  type AreaBoundary,
  type AreaDto,
  type AreaKind,
  type GeoJsonMultiPolygon,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  stripAltitudeTo2D,
  validateAreaBoundaryGeoJson,
} from '../../common/validation/geojson';
import type { CreateAreaDto, UpdateAreaDto } from './areas.dto';

interface AreaQueryRow {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  kind: AreaKind;
  name: string;
  boundary_geojson: string | null;
  area_sqm: string | number | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

function mapAreaRow(row: AreaQueryRow): AreaDto {
  const areaSqm = row.area_sqm !== null && row.area_sqm !== undefined ? Number(row.area_sqm) : null;
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    parentId: row.parent_id,
    kind: row.kind,
    name: row.name,
    boundary: row.boundary_geojson ? (JSON.parse(row.boundary_geojson) as GeoJsonMultiPolygon) : null,
    areaSqm,
    areaWarning: areaSqm !== null && areaSqm > AREA_WARN_SQM,
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

@Injectable()
export class AreasService {
  constructor(private readonly dataSource: DataSource) {}

  private async validateBoundaryWithPostgis(
    manager: EntityManager,
    boundary: AreaBoundary,
  ): Promise<{ normalizedJson: string; areaSqm: number }> {
    const precheck = validateAreaBoundaryGeoJson(boundary);
    if (!precheck.valid) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Batas area GeoJSON tidak valid',
        en: precheck.error ?? 'Invalid GeoJSON boundary',
      });
    }

    const cleanJson = JSON.stringify(stripAltitudeTo2D(boundary));

    let rows: Array<{ is_valid: boolean; is_empty: boolean; area_sqm: string | number; multi_json: string }>;
    try {
      rows = await manager.query(
        `
          WITH parsed AS (
            SELECT ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS geom
          )
          SELECT
            ST_IsValid(geom) AS is_valid,
            ST_IsEmpty(geom) AS is_empty,
            ST_Area(geom::geography) AS area_sqm,
            ST_AsGeoJSON(geom) AS multi_json
          FROM parsed
        `,
        [cleanJson],
      );
    } catch {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri batas area tidak dapat diproses',
        en: 'Boundary geometry could not be parsed',
      });
    }

    const check = rows[0];
    if (!check || !check.is_valid || check.is_empty) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri batas area tidak valid atau kosong',
        en: 'Boundary geometry is invalid or empty',
      });
    }

    const areaSqm = Number(check.area_sqm);
    if (!Number.isFinite(areaSqm) || areaSqm <= 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Luas batas area harus lebih besar dari nol',
        en: 'Boundary area must be greater than zero',
      });
    }

    if (areaSqm > AREA_MAX_SQM) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-CAP-EXCEEDED', {
        id: 'Luas area melebihi batas maksimum 4 km²',
        en: 'Area boundary exceeds maximum cap of 4 km²',
      });
    }

    return {
      normalizedJson: check.multi_json,
      areaSqm,
    };
  }

  private async assertParentInWorkspace(
    manager: EntityManager,
    workspaceId: string,
    parentId: string,
  ): Promise<void> {
    const rows = await manager.query<Array<{ id: string }>>(
      `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, parentId],
    );
    if (!rows[0]) {
      // Anti-enumeration: 404 whether missing, archived, or belongs to another workspace (D24/C8).
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PARENT-AREA-NOT-FOUND', {
        id: 'Area induk tidak ditemukan',
        en: 'Parent area not found',
      });
    }
  }

  private async assertNoCycle(
    manager: EntityManager,
    workspaceId: string,
    areaId: string,
    newParentId: string,
  ): Promise<void> {
    if (areaId === newParentId) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-CYCLE', {
        id: 'Area tidak boleh menjadi induk dirinya sendiri',
        en: 'Area cannot be its own parent',
      });
    }

    // Walk up ancestors of newParentId; if areaId appears, setting parent creates a cycle.
    const rows = await manager.query<Array<{ id: string }>>(
      `
        WITH RECURSIVE ancestors AS (
          SELECT id, parent_id
          FROM areas
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          UNION ALL
          SELECT a.id, a.parent_id
          FROM areas a
          INNER JOIN ancestors anc ON a.id = anc.parent_id
          WHERE a.workspace_id = $1 AND a.archived_at IS NULL
        )
        SELECT id FROM ancestors WHERE id = $3 LIMIT 1
      `,
      [workspaceId, newParentId, areaId],
    );

    if (rows[0]) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-CYCLE', {
        id: 'Perubahan induk akan membuat siklus hierarki area',
        en: 'Reparenting would create a cycle in area hierarchy',
      });
    }
  }

  async list(workspaceId: string): Promise<AreaDto[]> {
    const rows = await this.dataSource.query<AreaQueryRow[]>(
      `
        SELECT
          id, workspace_id, parent_id, kind, name,
          CASE WHEN boundary IS NOT NULL THEN ST_AsGeoJSON(boundary) ELSE NULL END AS boundary_geojson,
          CASE WHEN boundary IS NOT NULL THEN ST_Area(boundary::geography) ELSE NULL END AS area_sqm,
          version, created_at, updated_at
        FROM areas
        WHERE workspace_id = $1 AND archived_at IS NULL
        ORDER BY parent_id NULLS FIRST, name ASC, created_at ASC
      `,
      [workspaceId],
    );
    return rows.map(mapAreaRow);
  }

  async create(workspaceId: string, dto: CreateAreaDto): Promise<AreaDto> {
    const name = dto.name.trim();
    if (name.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-NAME-INVALID', {
        id: 'Nama area wajib diisi',
        en: 'Area name is required',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const parentId = dto.parentId ?? null;
      if (parentId !== null) {
        await this.assertParentInWorkspace(manager, workspaceId, parentId);
      }

      let normalizedGeoJson: string | null = null;
      if (dto.boundary !== undefined && dto.boundary !== null) {
        const checked = await this.validateBoundaryWithPostgis(manager, dto.boundary);
        normalizedGeoJson = checked.normalizedJson;
      }

      const areaId = randomUUID();
      const rows = await manager.query<AreaQueryRow[]>(
        `
          INSERT INTO areas (id, workspace_id, parent_id, kind, name, boundary, version)
          VALUES (
            $1,
            $2,
            $3,
            $4,
            $5,
            CASE WHEN $6::text IS NOT NULL THEN ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326)) ELSE NULL END,
            1
          )
          RETURNING
            id, workspace_id, parent_id, kind, name,
            CASE WHEN boundary IS NOT NULL THEN ST_AsGeoJSON(boundary) ELSE NULL END AS boundary_geojson,
            CASE WHEN boundary IS NOT NULL THEN ST_Area(boundary::geography) ELSE NULL END AS area_sqm,
            version, created_at, updated_at
        `,
        [areaId, workspaceId, parentId, dto.kind, name, normalizedGeoJson],
      );

      const created = rows[0];
      if (!created) {
        throw new Error('Area insert returned no row');
      }
      return mapAreaRow(created);
    });
  }

  async update(
    workspaceId: string,
    areaId: string,
    expectedVersion: number,
    dto: UpdateAreaDto,
  ): Promise<AreaDto> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<AreaQueryRow[]>(
        `
          SELECT
            id, workspace_id, parent_id, kind, name,
            CASE WHEN boundary IS NOT NULL THEN ST_AsGeoJSON(boundary) ELSE NULL END AS boundary_geojson,
            CASE WHEN boundary IS NOT NULL THEN ST_Area(boundary::geography) ELSE NULL END AS area_sqm,
            version, created_at, updated_at
          FROM areas
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, areaId],
      );

      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Area tidak ditemukan',
          en: 'Area not found',
        });
      }

      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi area sudah berubah, muat ulang',
          en: 'Area version conflict, please refresh',
        });
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : current.name;
      if (nextName.length === 0) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-NAME-INVALID', {
          id: 'Nama area wajib diisi',
          en: 'Area name is required',
        });
      }

      const nextKind = dto.kind ?? current.kind;
      const nextParentId = dto.parentId !== undefined ? dto.parentId : current.parent_id;

      if (nextParentId !== null) {
        await this.assertParentInWorkspace(manager, workspaceId, nextParentId);
        await this.assertNoCycle(manager, workspaceId, areaId, nextParentId);
      }

      let boundaryJsonToWrite = current.boundary_geojson;
      if (dto.boundary !== undefined) {
        if (dto.boundary === null) {
          boundaryJsonToWrite = null;
        } else {
          const checked = await this.validateBoundaryWithPostgis(manager, dto.boundary);
          boundaryJsonToWrite = checked.normalizedJson;
        }
      }

      const result = await manager.query<[AreaQueryRow[], number]>(
        `
          UPDATE areas
          SET
            name = $1,
            kind = $2,
            parent_id = $3,
            boundary = CASE WHEN $4::text IS NOT NULL THEN ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4::text), 4326)) ELSE NULL END,
            version = version + 1,
            updated_at = now()
          WHERE workspace_id = $5 AND id = $6 AND version = $7 AND archived_at IS NULL
          RETURNING
            id, workspace_id, parent_id, kind, name,
            CASE WHEN boundary IS NOT NULL THEN ST_AsGeoJSON(boundary) ELSE NULL END AS boundary_geojson,
            CASE WHEN boundary IS NOT NULL THEN ST_Area(boundary::geography) ELSE NULL END AS area_sqm,
            version, created_at, updated_at
        `,
        [nextName, nextKind, nextParentId, boundaryJsonToWrite, workspaceId, areaId, expectedVersion],
      );

      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as AreaQueryRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi area sudah berubah, muat ulang',
          en: 'Area version conflict, please refresh',
        });
      }
      return mapAreaRow(updated);
    });
  }
}
