import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type BuildingClassification,
  type BuildingDetailDto,
  type BuildingGeometry,
  type BuildingState,
  type BuildingViewportItemDto,
  type BuildingViewportResponseDto,
  type MappingMethod,
  type OverlapStatus,
  VIEWPORT_MAX_BUILDINGS,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  type ParsedBbox,
  stripBuildingGeometryTo2D,
  validateBuildingGeometryForMethod,
} from '../../common/validation/geojson';
import type { CreateBuildingDto, UpdateBuildingDto } from './buildings.dto';

interface BuildingRow {
  id: string;
  workspace_id: string;
  area_id: string | null;
  state: BuildingState;
  classification: BuildingClassification;
  mapping_method: MappingMethod;
  geometry_geojson: string;
  label: string | null;
  overlap_status: OverlapStatus | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

function toDetailDto(row: BuildingRow): BuildingDetailDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    areaId: row.area_id,
    state: row.state,
    classification: row.classification,
    mappingMethod: row.mapping_method,
    geometry: JSON.parse(row.geometry_geojson) as BuildingGeometry,
    label: row.label,
    overlapStatus: row.overlap_status,
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toViewportDto(row: {
  id: string;
  geometry_geojson: string;
  state: BuildingState;
  classification: BuildingClassification;
  mapping_method: MappingMethod;
  overlap_status: OverlapStatus | null;
  version: number;
}): BuildingViewportItemDto {
  return {
    buildingId: row.id,
    geometry: JSON.parse(row.geometry_geojson) as BuildingGeometry,
    state: row.state,
    classification: row.classification,
    mappingMethod: row.mapping_method,
    overlapStatus: row.overlap_status,
    version: row.version,
  };
}

@Injectable()
export class BuildingsService {
  constructor(private readonly dataSource: DataSource) {}

  private async assertAreaInWorkspace(
    manager: EntityManager,
    workspaceId: string,
    areaId: string,
  ): Promise<void> {
    const rows = await manager.query<Array<{ id: string }>>(
      `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, areaId],
    );
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
        id: 'Area tidak ditemukan',
        en: 'Area not found',
      });
    }
  }

  private async validateGeometryWithPostgis(
    manager: EntityManager,
    mappingMethod: MappingMethod,
    geometry: BuildingGeometry,
  ): Promise<string> {
    const precheck = validateBuildingGeometryForMethod(mappingMethod, geometry);
    if (!precheck.valid) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri bangunan tidak valid atau tidak sesuai metode pemetaan',
        en: precheck.error ?? 'Invalid geometry for mapping method',
      });
    }

    const cleanJson = JSON.stringify(stripBuildingGeometryTo2D(geometry));
    let rows: Array<{ is_valid: boolean; is_empty: boolean; geom_type: string; out_json: string }>;
    try {
      rows = await manager.query(
        `
          WITH parsed AS (
            SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom
          )
          SELECT
            ST_IsValid(geom) AS is_valid,
            ST_IsEmpty(geom) AS is_empty,
            GeometryType(geom) AS geom_type,
            ST_AsGeoJSON(geom) AS out_json
          FROM parsed
        `,
        [cleanJson],
      );
    } catch {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri bangunan tidak dapat diproses',
        en: 'Building geometry could not be parsed',
      });
    }

    const check = rows[0];
    if (!check || !check.is_valid || check.is_empty) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri bangunan tidak valid atau kosong',
        en: 'Building geometry is invalid or empty',
      });
    }

    if (mappingMethod === 'MANUAL_MARKER' && check.geom_type !== 'POINT') {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-GEOMETRY-TYPE-MISMATCH', {
        id: 'Metode penanda manual wajib menggunakan geometri Point',
        en: 'MANUAL_MARKER requires Point geometry',
      });
    }
    if (
      mappingMethod !== 'MANUAL_MARKER' &&
      check.geom_type !== 'POLYGON' &&
      check.geom_type !== 'MULTIPOLYGON'
    ) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-GEOMETRY-TYPE-MISMATCH', {
        id: 'Metode poligon wajib menggunakan geometri Polygon/MultiPolygon',
        en: 'Polygon mapping requires Polygon or MultiPolygon geometry',
      });
    }

    return check.out_json;
  }

  async listViewport(
    workspaceId: string,
    bbox: ParsedBbox,
    filters: {
      areaId?: string;
      state?: BuildingState;
      classification?: BuildingClassification;
    },
  ): Promise<BuildingViewportResponseDto> {
    if (filters.areaId) {
      await this.assertAreaInWorkspace(this.dataSource.manager, workspaceId, filters.areaId);
    }

    const params: unknown[] = [
      workspaceId,
      bbox.minLon,
      bbox.minLat,
      bbox.maxLon,
      bbox.maxLat,
    ];
    const conditions: string[] = [
      'workspace_id = $1',
      'archived_at IS NULL',
      'geometry && ST_MakeEnvelope($2, $3, $4, $5, 4326)',
      'ST_Intersects(geometry, ST_MakeEnvelope($2, $3, $4, $5, 4326))',
    ];

    if (filters.areaId) {
      params.push(filters.areaId);
      conditions.push(`area_id = $${params.length}`);
    }
    if (filters.state) {
      params.push(filters.state);
      conditions.push(`state = $${params.length}`);
    }
    if (filters.classification) {
      params.push(filters.classification);
      conditions.push(`classification = $${params.length}`);
    }

    // Fetch cap + 1 to detect truncation accurately without an extra COUNT query.
    params.push(VIEWPORT_MAX_BUILDINGS + 1);
    const limitParam = `$${params.length}`;

    const rows = await this.dataSource.query<
      Array<{
        id: string;
        geometry_geojson: string;
        state: BuildingState;
        classification: BuildingClassification;
        mapping_method: MappingMethod;
        overlap_status: OverlapStatus | null;
        version: number;
      }>
    >(
      `
        SELECT
          id,
          ST_AsGeoJSON(geometry) AS geometry_geojson,
          state,
          classification,
          mapping_method,
          overlap_status,
          version
        FROM buildings
        WHERE ${conditions.join(' AND ')}
        ORDER BY updated_at DESC, id ASC
        LIMIT ${limitParam}
      `,
      params,
    );

    const truncated = rows.length > VIEWPORT_MAX_BUILDINGS;
    const sliced = truncated ? rows.slice(0, VIEWPORT_MAX_BUILDINGS) : rows;
    return {
      items: sliced.map(toViewportDto),
      truncated,
    };
  }

  async createManual(workspaceId: string, dto: CreateBuildingDto): Promise<BuildingDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const areaId = dto.areaId ?? null;
      if (areaId !== null) {
        await this.assertAreaInWorkspace(manager, workspaceId, areaId);
      }

      const normalizedGeoJson = await this.validateGeometryWithPostgis(
        manager,
        dto.mappingMethod,
        dto.geometry,
      );

      const label = dto.label !== undefined && dto.label !== null ? dto.label.trim() || null : null;
      const buildingId = randomUUID();

      // Manual mapping starts REGISTERED (BR-06).
      const rows = await manager.query<BuildingRow[]>(
        `
          INSERT INTO buildings (
            id, workspace_id, area_id, state, classification, mapping_method, geometry, label, version
          )
          VALUES (
            $1, $2, $3, 'REGISTERED', $4, $5, ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326), $7, 1
          )
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [buildingId, workspaceId, areaId, dto.classification, dto.mappingMethod, normalizedGeoJson, label],
      );

      const created = rows[0];
      if (!created) {
        throw new Error('Building insert returned no row');
      }
      return toDetailDto(created);
    });
  }

  async getOne(workspaceId: string, buildingId: string): Promise<BuildingDetailDto> {
    const rows = await this.dataSource.query<BuildingRow[]>(
      `
        SELECT
          id, workspace_id, area_id, state, classification, mapping_method,
          ST_AsGeoJSON(geometry) AS geometry_geojson,
          label, overlap_status, version, created_at, updated_at
        FROM buildings
        WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
      `,
      [workspaceId, buildingId],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Bangunan tidak ditemukan',
        en: 'Building not found',
      });
    }
    return toDetailDto(row);
  }

  async update(
    workspaceId: string,
    buildingId: string,
    expectedVersion: number,
    dto: UpdateBuildingDto,
  ): Promise<BuildingDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<BuildingRow[]>(
        `
          SELECT
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
          FROM buildings
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, buildingId],
      );

      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }

      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }

      const nextAreaId = dto.areaId !== undefined ? dto.areaId : current.area_id;
      if (nextAreaId !== null) {
        await this.assertAreaInWorkspace(manager, workspaceId, nextAreaId);
      }

      const nextMethod = dto.mappingMethod ?? current.mapping_method;
      const nextLabel =
        dto.label !== undefined ? (dto.label === null ? null : dto.label.trim() || null) : current.label;

      // Re-validate geometry if either geometry or mappingMethod changed (supports marker -> polygon upgrade preserving ID!).
      let nextGeoJson = current.geometry_geojson;
      if (dto.geometry !== undefined || dto.mappingMethod !== undefined) {
        const targetGeom =
          dto.geometry ?? (JSON.parse(current.geometry_geojson) as BuildingGeometry);
        nextGeoJson = await this.validateGeometryWithPostgis(manager, nextMethod, targetGeom);
      }

      const result = await manager.query<[BuildingRow[], number]>(
        `
          UPDATE buildings
          SET
            area_id = $1,
            mapping_method = $2,
            geometry = ST_SetSRID(ST_GeomFromGeoJSON($3::text), 4326),
            label = $4,
            version = version + 1,
            updated_at = now()
          WHERE workspace_id = $5 AND id = $6 AND version = $7 AND archived_at IS NULL
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [nextAreaId, nextMethod, nextGeoJson, nextLabel, workspaceId, buildingId, expectedVersion],
      );

      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as BuildingRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }
      return toDetailDto(updated);
    });
  }
}
