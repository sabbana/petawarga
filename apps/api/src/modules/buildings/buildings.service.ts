import { HttpStatus, Injectable } from '@nestjs/common';
import {
  PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS,
  type BuildingClassification,
  type BuildingDetailDto,
  type BuildingGeometry,
  type BuildingProfileDto,
  type BuildingState,
  type BuildingViewportItemDto,
  type BuildingViewportResponseDto,
  type MappingMethod,
  type OccupancyStatus,
  type OperationalStatus,
  type OverlapStatus,
  type RecognitionStatus,
  type WorkspaceRole,
  VIEWPORT_MAX_BUILDINGS,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import { assertAreaInWorkspace } from '../../common/tenant/tenant-lookups';
import {
  type ParsedBbox,
  stripBuildingGeometryTo2D,
  validateBuildingGeometryForMethod,
} from '../../common/validation/geojson';
import { HousesService } from '../houses/houses.service';
import {
  grantedRecordExistsSql,
  SharingPolicyService,
} from '../sharing-policy/sharing-policy.service';
import type {
  ClassifyBuildingDto,
  CreateBuildingDto,
  UpdateBuildingDto,
  UpsertBuildingProfileDto,
} from './buildings.dto';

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
  house_id?: string | null;
  recognition_status?: RecognitionStatus | null;
  is_home?: boolean | null;
  version: number;
  archived_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toDetailDto(row: BuildingRow): BuildingDetailDto {
  const houseId = row.house_id ?? null;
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
    houseId,
    recognition: houseId ? (row.recognition_status ?? 'UNKNOWN') : null,
    isHome: houseId ? Boolean(row.is_home) : false,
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
  house_id: string | null;
  recognition_status?: RecognitionStatus | null;
  is_home?: boolean | null;
  version: number;
}): BuildingViewportItemDto {
  const houseId = row.house_id ?? null;
  return {
    buildingId: row.id,
    geometry: JSON.parse(row.geometry_geojson) as BuildingGeometry,
    state: row.state,
    classification: row.classification,
    mappingMethod: row.mapping_method,
    overlapStatus: row.overlap_status,
    houseId,
    recognition: houseId ? (row.recognition_status ?? 'UNKNOWN') : null,
    isHome: houseId ? Boolean(row.is_home) : false,
    version: row.version,
  };
}

@Injectable()
export class BuildingsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly housesService: HousesService,
    private readonly sharingPolicyService: SharingPolicyService,
  ) {}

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

  async listOverview(
    workspaceId: string,
    filters: {
      areaId?: string;
      state?: BuildingState;
      classification?: BuildingClassification;
      recognition?: RecognitionStatus;
      occupancyStatus?: OccupancyStatus;
      actorUserId?: string;
      role?: WorkspaceRole;
    },
  ): Promise<BuildingViewportResponseDto> {
    return this.queryBuildings(workspaceId, null, filters);
  }

  async listViewport(
    workspaceId: string,
    bbox: ParsedBbox,
    filters: {
      areaId?: string;
      state?: BuildingState;
      classification?: BuildingClassification;
      recognition?: RecognitionStatus;
      occupancyStatus?: OccupancyStatus;
      actorUserId?: string;
      role?: WorkspaceRole;
    },
  ): Promise<BuildingViewportResponseDto> {
    return this.queryBuildings(workspaceId, bbox, filters);
  }

  private async queryBuildings(
    workspaceId: string,
    bbox: ParsedBbox | null,
    filters: {
      areaId?: string;
      state?: BuildingState;
      classification?: BuildingClassification;
      recognition?: RecognitionStatus;
      occupancyStatus?: OccupancyStatus;
      actorUserId?: string;
      role?: WorkspaceRole;
    },
  ): Promise<BuildingViewportResponseDto> {
    if (filters.areaId) {
      await assertAreaInWorkspace(this.dataSource.manager, workspaceId, filters.areaId);
    }

    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(
      workspaceId,
      filters.role,
    );
    if (!accessFilter.unrestricted && !accessFilter.allowedCategories.has('BUILDING_GEOMETRY')) {
      return { items: [], truncated: false };
    }
    // BR-13: Prevent occupancyStatus filter acting as an unauthorized count oracle for non-owners.
    if (
      filters.occupancyStatus &&
      !accessFilter.unrestricted &&
      !accessFilter.allowedCategories.has('HOUSE_DETAILS')
    ) {
      return { items: [], truncated: false };
    }

    const params: unknown[] = [workspaceId];
    const conditions: string[] = ['b.workspace_id = $1', 'b.archived_at IS NULL'];
    if (bbox) {
      params.push(bbox.minLon, bbox.minLat, bbox.maxLon, bbox.maxLat);
      conditions.push(
        'b.geometry && ST_MakeEnvelope($2, $3, $4, $5, 4326)',
        'ST_Intersects(b.geometry, ST_MakeEnvelope($2, $3, $4, $5, 4326))',
      );
    }
    if (!accessFilter.unrestricted) {
      conditions.push(grantedRecordExistsSql('$1', 'BUILDING_GEOMETRY', 'BUILDING', 'b.id'));
    }

    if (filters.areaId) {
      params.push(filters.areaId);
      conditions.push(`b.area_id = $${params.length}`);
    }
    if (filters.state) {
      params.push(filters.state);
      conditions.push(`b.state = $${params.length}`);
    }
    if (filters.classification) {
      params.push(filters.classification);
      conditions.push(`b.classification = $${params.length}`);
    }

    const houseJoinFilter = accessFilter.unrestricted
      ? ''
      : accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? `AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}`
        : 'AND false';

    // Actor-scoped recognition join (BR-10 / BR-11): only ever reads requesting user's rows.
    let recognitionJoin = '';
    let recognitionSelect = 'NULL::text AS recognition_status, false AS is_home,';
    if (filters.actorUserId) {
      params.push(filters.actorUserId);
      const actorParam = `$${params.length}`;
      recognitionJoin = `
        LEFT JOIN house_recognition r
          ON r.workspace_id = h.workspace_id
         AND r.house_id = h.id
         AND r.user_id = ${actorParam}`;
      recognitionSelect = 'r.recognition_status, r.is_home,';
    }

    // Actor-scoped recognition filter (BR-10 / BR-11): only registered residential houses match.
    if (filters.recognition) {
      conditions.push('h.id IS NOT NULL');
      params.push(filters.recognition);
      conditions.push(`COALESCE(r.recognition_status, 'UNKNOWN') = $${params.length}`);
    }

    if (filters.occupancyStatus) {
      conditions.push('h.id IS NOT NULL');
      params.push(filters.occupancyStatus);
      conditions.push(`h.occupancy_status = $${params.length}`);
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
        house_id: string | null;
        recognition_status: RecognitionStatus | null;
        is_home: boolean | null;
        version: number;
      }>
    >(
      `
        SELECT
          b.id,
          ST_AsGeoJSON(b.geometry) AS geometry_geojson,
          b.state,
          b.classification,
          b.mapping_method,
          b.overlap_status,
          h.id AS house_id,
          ${recognitionSelect}
          b.version
        FROM buildings b
        LEFT JOIN houses h
          ON h.workspace_id = b.workspace_id
         AND h.building_id = b.id
         AND h.archived_at IS NULL
         ${houseJoinFilter}
        ${recognitionJoin}
        WHERE ${conditions.join(' AND ')}
        ORDER BY b.updated_at DESC, b.id ASC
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
        await assertAreaInWorkspace(manager, workspaceId, areaId);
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

      // BR-06 invariant: registered RESIDENTIAL building maps to exactly one active house.
      const houseId =
        dto.classification === 'RESIDENTIAL'
          ? await this.housesService.ensureActiveHouseForBuilding(
              manager,
              workspaceId,
              created.id,
              label,
            )
          : null;

      return toDetailDto({ ...created, house_id: houseId });
    });
  }

  async getOne(
    workspaceId: string,
    buildingId: string,
    actorUserId?: string,
    role?: WorkspaceRole,
  ): Promise<BuildingDetailDto> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (!accessFilter.unrestricted) {
      const granted = await this.sharingPolicyService.isRecordGranted(
        workspaceId,
        role,
        'BUILDING_GEOMETRY',
        'BUILDING',
        buildingId,
      );
      if (!granted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }
    }

    const houseJoinFilter = accessFilter.unrestricted
      ? ''
      : accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? `AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}`
        : 'AND false';

    const params: unknown[] = [workspaceId, buildingId];
    let recognitionJoin = '';
    let recognitionSelect = 'NULL::text AS recognition_status, false AS is_home,';
    if (actorUserId) {
      params.push(actorUserId);
      const actorParam = `$${params.length}`;
      recognitionJoin = `
        LEFT JOIN house_recognition r
          ON r.workspace_id = h.workspace_id
         AND r.house_id = h.id
         AND r.user_id = ${actorParam}`;
      recognitionSelect = 'r.recognition_status, r.is_home,';
    }

    const rows = await this.dataSource.query<BuildingRow[]>(
      `
        SELECT
          b.id, b.workspace_id, b.area_id, b.state, b.classification, b.mapping_method,
          ST_AsGeoJSON(b.geometry) AS geometry_geojson,
          b.label, b.overlap_status, h.id AS house_id,
          ${recognitionSelect}
          b.version, b.created_at, b.updated_at
        FROM buildings b
        LEFT JOIN houses h
          ON h.workspace_id = b.workspace_id
         AND h.building_id = b.id
         AND h.archived_at IS NULL
         ${houseJoinFilter}
        ${recognitionJoin}
        WHERE b.workspace_id = $1 AND b.id = $2 AND b.archived_at IS NULL
      `,
      params,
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
        await assertAreaInWorkspace(manager, workspaceId, nextAreaId);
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
      const houseId = await this.housesService.findActiveHouseIdByBuilding(
        manager,
        workspaceId,
        buildingId,
      );
      return toDetailDto({ ...updated, house_id: houseId });
    });
  }

  async classify(
    workspaceId: string,
    buildingId: string,
    expectedVersion: number,
    dto: ClassifyBuildingDto,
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
      if (current.state === 'IGNORED') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-BUILDING-IGNORED', {
          id: 'Pulihkan bangunan yang diabaikan sebelum mengklasifikasikan',
          en: 'Restore ignored building before classifying',
        });
      }

      const activeHouseId = await this.housesService.findActiveHouseIdByBuilding(
        manager,
        workspaceId,
        buildingId,
      );
      if (activeHouseId && dto.classification !== 'RESIDENTIAL') {
        const depRows = await manager.query<
          Array<{
            holdings_count: string;
            photos_count: string;
            notes_count: string;
            recognition_count: string;
          }>
        >(
          `
            SELECT
              (SELECT COUNT(*) FROM house_holdings WHERE workspace_id = $1 AND house_id = $2)::text AS holdings_count,
              (SELECT COUNT(*) FROM house_photos WHERE workspace_id = $1 AND house_id = $2)::text AS photos_count,
              (SELECT COUNT(*) FROM house_notes WHERE workspace_id = $1 AND house_id = $2)::text AS notes_count,
              (SELECT COUNT(*) FROM house_recognition WHERE workspace_id = $1 AND house_id = $2 AND (recognition_status <> 'UNKNOWN' OR is_home = true))::text AS recognition_count
          `,
          [workspaceId, activeHouseId],
        );
        const deps = depRows[0];
        const blocking: string[] = [];
        if (Number(deps?.holdings_count ?? '0') > 0) blocking.push('keluarga/riwayat hunian');
        if (Number(deps?.photos_count ?? '0') > 0) blocking.push('foto rumah');
        if (Number(deps?.notes_count ?? '0') > 0) blocking.push('catatan pribadi');
        if (Number(deps?.recognition_count ?? '0') > 0) blocking.push('status perkenalan/Rumah saya');

        if (blocking.length > 0) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-RECLASSIFY-BLOCKED', {
            id: `Tidak dapat mengubah dari Rumah Tinggal karena masih ada ${blocking.join(', ')}. Selesaikan data tersebut terlebih dahulu.`,
            en: 'Cannot reclassify away from RESIDENTIAL while dependent house records exist',
          });
        }

        if (dto.confirmArchiveEmptyHouse !== true) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-RECLASSIFY-CONFIRM-REQUIRED', {
            id: 'Konfirmasi diperlukan: mengubah dari Rumah Tinggal akan mengarsipkan data rumah kosong ini.',
            en: 'Confirmation required to archive the empty house record when changing classification',
          });
        }

        await manager.query(
          `
            UPDATE houses
            SET archived_at = now(), version = version + 1, updated_at = now()
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          `,
          [workspaceId, activeHouseId],
        );
      }

      const nextLabel =
        dto.label !== undefined ? (dto.label === null ? null : dto.label.trim() || null) : current.label;

      const result = await manager.query<[BuildingRow[], number]>(
        `
          UPDATE buildings
          SET
            state = 'REGISTERED',
            classification = $1,
            label = $2,
            version = version + 1,
            updated_at = now()
          WHERE workspace_id = $3 AND id = $4 AND version = $5 AND archived_at IS NULL
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [dto.classification, nextLabel, workspaceId, buildingId, expectedVersion],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as BuildingRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }

      const houseId =
        dto.classification === 'RESIDENTIAL'
          ? await this.housesService.ensureActiveHouseForBuilding(
              manager,
              workspaceId,
              buildingId,
              nextLabel,
            )
          : null;

      // D42 safety invariant: if building becomes ineligible for public share (e.g. RESIDENTIAL/UNKNOWN),
      // immediately reset any public photo flags back to private.
      if (
        !(PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS as readonly string[]).includes(
          dto.classification,
        )
      ) {
        await manager.query(
          `
            UPDATE house_photos
            SET public_visible = false
            WHERE workspace_id = $1 AND building_id = $2 AND public_visible = true
          `,
          [workspaceId, buildingId],
        );
      }

      return toDetailDto({ ...updated, house_id: houseId });
    });
  }

  async ignore(
    workspaceId: string,
    buildingId: string,
    expectedVersion: number,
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

      const activeHouseId = await this.housesService.findActiveHouseIdByBuilding(
        manager,
        workspaceId,
        buildingId,
      );
      if (current.state !== 'CANDIDATE' || activeHouseId) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-IGNORE-NOT-ALLOWED', {
          id: 'Hanya kandidat tanpa data rumah aktif yang dapat diabaikan',
          en: 'Only CANDIDATE buildings without dependent house records can be ignored',
        });
      }

      const result = await manager.query<[BuildingRow[], number]>(
        `
          UPDATE buildings
          SET state = 'IGNORED', version = version + 1, updated_at = now()
          WHERE workspace_id = $1 AND id = $2 AND version = $3 AND archived_at IS NULL
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [workspaceId, buildingId, expectedVersion],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as BuildingRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }
      return toDetailDto({ ...updated, house_id: null });
    });
  }

  async restore(
    workspaceId: string,
    buildingId: string,
    expectedVersion: number,
  ): Promise<BuildingDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<BuildingRow[]>(
        `
          SELECT
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, archived_at, created_at, updated_at
          FROM buildings
          WHERE workspace_id = $1 AND id = $2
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
      if (current.state !== 'IGNORED' && !current.archived_at) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-RESTORE-NOT-ALLOWED', {
          id: 'Hanya bangunan yang diabaikan atau diarsipkan yang dapat dipulihkan',
          en: 'Only ignored or archived buildings can be restored',
        });
      }

      const nextState: BuildingState = current.state === 'IGNORED' ? 'CANDIDATE' : current.state;
      const result = await manager.query<[BuildingRow[], number]>(
        `
          UPDATE buildings
          SET state = $1, archived_at = NULL, version = version + 1, updated_at = now()
          WHERE workspace_id = $2 AND id = $3 AND version = $4
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [nextState, workspaceId, buildingId, expectedVersion],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as BuildingRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }
      const houseId = await this.housesService.findActiveHouseIdByBuilding(
        manager,
        workspaceId,
        buildingId,
      );
      return toDetailDto({ ...updated, house_id: houseId });
    });
  }

  async getProfile(
    workspaceId: string,
    buildingId: string,
    role?: WorkspaceRole,
  ): Promise<BuildingProfileDto | null> {
    const granted = await this.sharingPolicyService.isRecordGranted(
      workspaceId,
      role,
      'BUILDING_GEOMETRY',
      'BUILDING',
      buildingId,
    );
    if (!granted) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Bangunan tidak ditemukan',
        en: 'Building not found',
      });
    }

    const bRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM buildings WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, buildingId],
    );
    if (!bRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Bangunan tidak ditemukan',
        en: 'Building not found',
      });
    }

    const rows = await this.dataSource.query<
      Array<{
        building_id: string;
        category_subtype: string | null;
        operational_status: OperationalStatus;
        operating_hours: string | null;
        contact_label: string | null;
        short_description: string | null;
        version: number;
        updated_at: Date;
      }>
    >(
      `
        SELECT building_id, category_subtype, operational_status, operating_hours,
               contact_label, short_description, version, updated_at
        FROM building_profiles
        WHERE workspace_id = $1 AND building_id = $2 AND archived_at IS NULL
      `,
      [workspaceId, buildingId],
    );
    const row = rows[0];
    if (!row) return null;

    return {
      buildingId: row.building_id,
      categorySubtype: row.category_subtype,
      operationalStatus: row.operational_status,
      operatingHours: row.operating_hours,
      contactLabel: row.contact_label,
      shortDescription: row.short_description,
      version: row.version,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async upsertProfile(
    workspaceId: string,
    buildingId: string,
    dto: UpsertBuildingProfileDto,
    expectedVersion?: number,
  ): Promise<BuildingProfileDto> {
    const normalizeText = (value: string | null | undefined): string | null => {
      if (value === undefined || value === null) return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    return this.dataSource.transaction(async (manager) => {
      const bRows = await manager.query<Array<{ id: string; state: BuildingState }>>(
        `
          SELECT id, state
          FROM buildings
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, buildingId],
      );
      const building = bRows[0];
      if (!building) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }
      if (building.state !== 'REGISTERED') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-BUILDING-NOT-REGISTERED', {
          id: 'Klasifikasikan bangunan terlebih dahulu sebelum mengisi profil',
          en: 'Register building before saving profile details',
        });
      }

      const existingRows = await manager.query<Array<{ id: string; version: number }>>(
        `
          SELECT id, version
          FROM building_profiles
          WHERE workspace_id = $1 AND building_id = $2
          FOR UPDATE
        `,
        [workspaceId, buildingId],
      );
      const existing = existingRows[0];

      const categorySubtype = normalizeText(dto.categorySubtype);
      const operationalStatus: OperationalStatus = dto.operationalStatus ?? 'UNKNOWN';
      const operatingHours = normalizeText(dto.operatingHours);
      const contactLabel = normalizeText(dto.contactLabel);
      const shortDescription = normalizeText(dto.shortDescription);

      type ProfileRow = {
        building_id: string;
        category_subtype: string | null;
        operational_status: OperationalStatus;
        operating_hours: string | null;
        contact_label: string | null;
        short_description: string | null;
        version: number;
        updated_at: Date;
      };

      let saved: ProfileRow | undefined;
      if (!existing) {
        const inserted = await manager.query<ProfileRow[]>(
          `
            INSERT INTO building_profiles (
              id, workspace_id, building_id, category_subtype, operational_status,
              operating_hours, contact_label, short_description, version
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)
            RETURNING building_id, category_subtype, operational_status, operating_hours,
                      contact_label, short_description, version, updated_at
          `,
          [
            randomUUID(),
            workspaceId,
            buildingId,
            categorySubtype,
            operationalStatus,
            operatingHours,
            contactLabel,
            shortDescription,
          ],
        );
        saved = inserted[0];
      } else {
        if (expectedVersion !== undefined && existing.version !== expectedVersion) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
            id: 'Versi profil bangunan sudah berubah, muat ulang',
            en: 'Building profile version conflict',
          });
        }
        const rawUpdated = await manager.query<[ProfileRow[], number]>(
          `
            UPDATE building_profiles
            SET
              category_subtype = $3,
              operational_status = $4,
              operating_hours = $5,
              contact_label = $6,
              short_description = $7,
              version = version + 1,
              archived_at = NULL,
              updated_at = now()
            WHERE workspace_id = $1 AND building_id = $2
            RETURNING building_id, category_subtype, operational_status, operating_hours,
                      contact_label, short_description, version, updated_at
          `,
          [
            workspaceId,
            buildingId,
            categorySubtype,
            operationalStatus,
            operatingHours,
            contactLabel,
            shortDescription,
          ],
        );
        const rows = Array.isArray(rawUpdated[0])
          ? rawUpdated[0]
          : (rawUpdated as unknown as ProfileRow[]);
        saved = rows[0];
      }

      if (!saved) {
        throw new Error('Building profile upsert returned no row');
      }
      return {
        buildingId: saved.building_id,
        categorySubtype: saved.category_subtype,
        operationalStatus: saved.operational_status,
        operatingHours: saved.operating_hours,
        contactLabel: saved.contact_label,
        shortDescription: saved.short_description,
        version: saved.version,
        updatedAt: new Date(saved.updated_at).toISOString(),
      };
    });
  }

  async archive(
    workspaceId: string,
    buildingId: string,
    expectedVersion: number,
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

      const activeHouseId = await this.housesService.findActiveHouseIdByBuilding(
        manager,
        workspaceId,
        buildingId,
      );
      if (activeHouseId) {
        const activeHoldings = await manager.query<Array<{ id: string }>>(
          `
            SELECT id FROM house_holdings
            WHERE workspace_id = $1 AND house_id = $2 AND end_on IS NULL
            LIMIT 1
          `,
          [workspaceId, activeHouseId],
        );
        if (activeHoldings[0]) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-ACTIVE-OCCUPANCY-EXISTS', {
            id: 'Arsipkan atau akhiri hunian keluarga aktif sebelum mengarsipkan bangunan ini',
            en: 'End active household occupancy before archiving this building',
          });
        }
      }

      await this.housesService.archiveByBuilding(manager, workspaceId, buildingId);

      const result = await manager.query<[BuildingRow[], number]>(
        `
          UPDATE buildings
          SET archived_at = now(), version = version + 1, updated_at = now()
          WHERE workspace_id = $1 AND id = $2 AND version = $3 AND archived_at IS NULL
          RETURNING
            id, workspace_id, area_id, state, classification, mapping_method,
            ST_AsGeoJSON(geometry) AS geometry_geojson,
            label, overlap_status, version, created_at, updated_at
        `,
        [workspaceId, buildingId, expectedVersion],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as BuildingRow[]);
      const updated = rows[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi bangunan sudah berubah, muat ulang',
          en: 'Building version conflict, please refresh',
        });
      }
      return toDetailDto({ ...updated, house_id: null });
    });
  }
}
