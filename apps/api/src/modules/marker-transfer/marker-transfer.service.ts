import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type BuildingClassification,
  type BuildingGeometry,
  type GeoJsonPosition,
  MARKER_DUPLICATE_DISTANCE_METERS,
  MARKER_TRANSFER_FORMAT,
  MARKER_TRANSFER_MAX_ITEMS,
  type MappingMethod,
  type MarkerDuplicateStrategy,
  type MarkerExportCollectionDto,
  type MarkerExportFeatureDto,
  type MarkerExportProfileDto,
  type MarkerImportErrorDto,
  type MarkerImportResultDto,
  type OperationalStatus,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import { assertAreaInWorkspace } from '../../common/tenant/tenant-lookups';
import {
  stripBuildingGeometryTo2D,
  validateBuildingGeometryForMethod,
} from '../../common/validation/geojson';
import { BUILDING_CLASSIFICATIONS, OPERATIONAL_STATUSES } from '../buildings/buildings.dto';
import { HousesService } from '../houses/houses.service';
import type { CopyMarkersDto, ImportMarkersDto } from './marker-transfer.dto';

const MAX_ERRORS_RETURNED = 20;
const EARTH_RADIUS_METERS = 6_371_000;

export interface ExportMarkersOptions {
  areaId?: string;
  classification?: BuildingClassification;
  includeResidentialLabels: boolean;
  includeNonResidentialLabels: boolean;
  includeProfiles: boolean;
}

interface ExportBuildingRow {
  classification: BuildingClassification;
  mapping_method: MappingMethod;
  geometry_geojson: string;
  label: string | null;
  area_name: string | null;
  category_subtype: string | null;
  operational_status: OperationalStatus | null;
  operating_hours: string | null;
  short_description: string | null;
}

export interface NormalizedImportCandidate {
  classification: BuildingClassification;
  mappingMethod: 'MANUAL_MARKER' | 'MANUAL_POLYGON';
  geometry: BuildingGeometry;
  geometryJson: string;
  centroid: GeoJsonPosition;
  label: string | null;
  profile: MarkerExportProfileDto | null;
}

export function sanitizeFilenameSlug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'workspace';
}

export function computeGeometryCentroid(geometry: BuildingGeometry): GeoJsonPosition {
  if (geometry.type === 'Point') {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }
  const ring =
    geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates[0]?.[0];
  if (!ring || ring.length === 0) {
    return [0, 0];
  }
  // Exclude closing duplicate vertex when present for an unbiased average.
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  const count =
    ring.length > 1 && first[0] === last[0] && first[1] === last[1]
      ? ring.length - 1
      : ring.length;
  let sumLon = 0;
  let sumLat = 0;
  for (let i = 0; i < count; i += 1) {
    sumLon += ring[i]![0];
    sumLat += ring[i]![1];
  }
  return [sumLon / count, sumLat / count];
}

export function haversineMeters(a: GeoJsonPosition, b: GeoJsonPosition): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

function cleanOptionalText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Normalizes and validates one GeoJSON Feature for safe import.
 * Strictly ignores any external IDs, notes, recognition, households, photos, or contactLabel.
 */
export function normalizeImportFeature(
  raw: unknown,
): { ok: true; candidate: NormalizedImportCandidate } | { ok: false; reason: string } {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, reason: 'Feature must be a JSON object' };
  }
  const feature = raw as { type?: unknown; geometry?: unknown; properties?: unknown };
  if (feature.type !== 'Feature') {
    return { ok: false, reason: 'Item type must be GeoJSON "Feature"' };
  }
  if (typeof feature.geometry !== 'object' || feature.geometry === null) {
    return { ok: false, reason: 'Missing GeoJSON geometry object' };
  }

  const geomType = (feature.geometry as { type?: unknown }).type;
  let mappingMethod: 'MANUAL_MARKER' | 'MANUAL_POLYGON';
  if (geomType === 'Point') {
    mappingMethod = 'MANUAL_MARKER';
  } else if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
    // Always re-anchor imported polygons as MANUAL_POLYGON so provider provenance cannot be spoofed.
    mappingMethod = 'MANUAL_POLYGON';
  } else {
    return { ok: false, reason: 'Geometry type must be Point, Polygon, or MultiPolygon' };
  }

  const geomCheck = validateBuildingGeometryForMethod(mappingMethod, feature.geometry);
  if (!geomCheck.valid) {
    return { ok: false, reason: geomCheck.error ?? 'Invalid geometry' };
  }

  const props =
    typeof feature.properties === 'object' && feature.properties !== null
      ? (feature.properties as Record<string, unknown>)
      : {};

  const rawClassification =
    props.classification === undefined || props.classification === null
      ? 'UNKNOWN'
      : props.classification;
  if (
    typeof rawClassification !== 'string' ||
    !BUILDING_CLASSIFICATIONS.includes(rawClassification as BuildingClassification)
  ) {
    return { ok: false, reason: 'Invalid building classification' };
  }
  const classification = rawClassification as BuildingClassification;

  const cleanGeom = stripBuildingGeometryTo2D(feature.geometry as BuildingGeometry);
  const label = cleanOptionalText(props.label, 160);

  let profile: MarkerExportProfileDto | null = null;
  if (
    classification !== 'RESIDENTIAL' &&
    classification !== 'UNKNOWN' &&
    typeof props.profile === 'object' &&
    props.profile !== null
  ) {
    const rawProfile = props.profile as Record<string, unknown>;
    const rawStatus =
      typeof rawProfile.operationalStatus === 'string' &&
      OPERATIONAL_STATUSES.includes(rawProfile.operationalStatus as OperationalStatus)
        ? (rawProfile.operationalStatus as OperationalStatus)
        : 'UNKNOWN';
    const categorySubtype = cleanOptionalText(rawProfile.categorySubtype, 80);
    const operatingHours = cleanOptionalText(rawProfile.operatingHours, 120);
    const shortDescription = cleanOptionalText(rawProfile.shortDescription, 300);
    if (categorySubtype || operatingHours || shortDescription || rawStatus !== 'UNKNOWN') {
      profile = {
        categorySubtype,
        operationalStatus: rawStatus,
        operatingHours,
        shortDescription,
      };
    }
  }

  return {
    ok: true,
    candidate: {
      classification,
      mappingMethod,
      geometry: cleanGeom,
      geometryJson: JSON.stringify(cleanGeom),
      centroid: computeGeometryCentroid(cleanGeom),
      label,
      profile,
    },
  };
}

@Injectable()
export class MarkerTransferService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly housesService: HousesService,
  ) {}

  private async recordAudit(
    manager: EntityManager,
    input: {
      workspaceId: string;
      actorUserId: string;
      action: string;
      objectId: string | null;
      traceId: string;
    },
  ): Promise<void> {
    await manager.query(
      `
        INSERT INTO audit_events (id, workspace_id, actor_user_id, action, object_id, trace_id, outcome)
        VALUES ($1, $2, $3, $4, $5, $6, 'ok')
      `,
      [
        randomUUID(),
        input.workspaceId,
        input.actorUserId,
        input.action,
        input.objectId,
        input.traceId,
      ],
    );
  }

  async exportMarkers(
    workspaceId: string,
    actorUserId: string,
    options: ExportMarkersOptions,
    traceId: string,
    optionsMeta?: { skipAudit?: boolean },
  ): Promise<MarkerExportCollectionDto> {
    return this.dataSource.transaction(async (manager) => {
      if (options.areaId) {
        await assertAreaInWorkspace(manager, workspaceId, options.areaId);
      }

      const conditions = [
        'b.workspace_id = $1',
        'b.archived_at IS NULL',
        "b.state = 'REGISTERED'",
      ];
      const params: unknown[] = [workspaceId];

      if (options.areaId) {
        params.push(options.areaId);
        conditions.push(`b.area_id = $${params.length}`);
      }
      if (options.classification) {
        params.push(options.classification);
        conditions.push(`b.classification = $${params.length}`);
      }

      params.push(MARKER_TRANSFER_MAX_ITEMS + 1);
      const limitParam = `$${params.length}`;

      // Explicitly select only non-PII spatial/classification/profile columns (no notes,
      // recognition, households, photos, contact_label, or internal IDs).
      const rows = await manager.query<ExportBuildingRow[]>(
        `
          SELECT
            b.classification,
            b.mapping_method,
            ST_AsGeoJSON(b.geometry) AS geometry_geojson,
            b.label,
            a.name AS area_name,
            bp.category_subtype,
            bp.operational_status,
            bp.operating_hours,
            bp.short_description
          FROM buildings b
          LEFT JOIN areas a
            ON a.workspace_id = b.workspace_id
           AND a.id = b.area_id
          LEFT JOIN building_profiles bp
            ON bp.workspace_id = b.workspace_id
           AND bp.building_id = b.id
           AND bp.archived_at IS NULL
          WHERE ${conditions.join(' AND ')}
          ORDER BY b.created_at ASC, b.id ASC
          LIMIT ${limitParam}
        `,
        params,
      );

      const truncated = rows.length > MARKER_TRANSFER_MAX_ITEMS;
      const sliced = truncated ? rows.slice(0, MARKER_TRANSFER_MAX_ITEMS) : rows;

      const features: MarkerExportFeatureDto[] = sliced.map((row) => {
        const isResidential = row.classification === 'RESIDENTIAL';
        const includeLabel = isResidential
          ? options.includeResidentialLabels
          : options.includeNonResidentialLabels;

        const hasProfileData =
          options.includeProfiles &&
          !isResidential &&
          row.classification !== 'UNKNOWN' &&
          row.operational_status !== null &&
          (row.category_subtype !== null ||
            row.operating_hours !== null ||
            row.short_description !== null ||
            row.operational_status !== 'UNKNOWN');

        return {
          type: 'Feature',
          geometry: JSON.parse(row.geometry_geojson) as BuildingGeometry,
          properties: {
            classification: row.classification,
            mappingMethod: row.mapping_method,
            label: includeLabel ? row.label : null,
            areaName: row.area_name,
            profile: hasProfileData
              ? {
                  categorySubtype: row.category_subtype,
                  operationalStatus: row.operational_status!,
                  operatingHours: row.operating_hours,
                  shortDescription: row.short_description,
                }
              : null,
          },
        };
      });

      if (!optionsMeta?.skipAudit) {
        await this.recordAudit(manager, {
          workspaceId,
          actorUserId,
          action: 'markers.exported',
          objectId: options.areaId ?? null,
          traceId,
        });
      }

      return {
        type: 'FeatureCollection',
        petawargaFormat: MARKER_TRANSFER_FORMAT,
        exportedAt: new Date().toISOString(),
        truncated,
        features,
      };
    });
  }

  private async runImportInTransaction(
    manager: EntityManager,
    workspaceId: string,
    actorUserId: string,
    dto: ImportMarkersDto,
    traceId: string,
    auditAction: 'markers.imported' | 'markers.copied',
  ): Promise<MarkerImportResultDto> {
    if (!Array.isArray(dto.features) || dto.features.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-IMPORT-EMPTY', {
        id: 'File tidak berisi marker untuk diimpor',
        en: 'No markers found to import',
      });
    }
    if (dto.features.length > MARKER_TRANSFER_MAX_ITEMS) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-IMPORT-LIMIT-EXCEEDED', {
        id: `Maksimal ${MARKER_TRANSFER_MAX_ITEMS} marker per proses impor`,
        en: `Maximum ${MARKER_TRANSFER_MAX_ITEMS} markers per import`,
      });
    }

    const targetAreaId = dto.targetAreaId ?? null;
    if (targetAreaId !== null) {
      await assertAreaInWorkspace(manager, workspaceId, targetAreaId);
    }

    const strategy: MarkerDuplicateStrategy = dto.duplicateStrategy ?? 'SKIP_NEARBY';
    const dryRun = Boolean(dto.dryRun);
    const errors: MarkerImportErrorDto[] = [];
    const seenCentroids: GeoJsonPosition[] = [];
    let importedCount = 0;
    let skippedDuplicates = 0;
    let invalidCount = 0;

    const pushError = (index: number, reason: string) => {
      invalidCount += 1;
      if (errors.length < MAX_ERRORS_RETURNED) {
        errors.push({ index, reason });
      }
    };

    for (let i = 0; i < dto.features.length; i += 1) {
      const normalized = normalizeImportFeature(dto.features[i]);
      if (!normalized.ok) {
        pushError(i, normalized.reason);
        continue;
      }
      const item = normalized.candidate;

      let geomCheckRows: Array<{
        is_valid: boolean;
        is_empty: boolean;
        geom_type: string;
        out_json: string;
      }>;
      try {
        geomCheckRows = await manager.query(
          `
            WITH parsed AS (
              SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::text), 4326) AS geom
            )
            SELECT
              ST_IsValid(geom) AS is_valid,
              ST_IsEmpty(geom) AS is_empty,
              GeometryType(geom) AS geom_type,
              ST_AsGeoJSON(geom) AS out_json
            FROM parsed
          `,
          [item.geometryJson],
        );
      } catch {
        pushError(i, 'Geometry could not be parsed by PostGIS');
        continue;
      }

      const check = geomCheckRows[0];
      if (!check || !check.is_valid || check.is_empty) {
        pushError(i, 'Geometry is topologically invalid or empty');
        continue;
      }

      if (strategy === 'SKIP_NEARBY') {
        const intraBatchDuplicate = seenCentroids.some(
          (prev) => haversineMeters(prev, item.centroid) <= MARKER_DUPLICATE_DISTANCE_METERS,
        );
        if (intraBatchDuplicate) {
          skippedDuplicates += 1;
          continue;
        }

        const existingRows = await manager.query<Array<{ exists: boolean }>>(
          `
            SELECT EXISTS (
              SELECT 1 FROM buildings b
              WHERE b.workspace_id = $1
                AND b.archived_at IS NULL
                AND b.state = 'REGISTERED'
                AND b.geometry && ST_Expand(ST_SetSRID(ST_GeomFromGeoJSON($2::text), 4326), 0.0001)
                AND ST_DWithin(
                  ST_Centroid(b.geometry)::geography,
                  ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON($2::text), 4326))::geography,
                  $3
                )
            ) AS exists
          `,
          [workspaceId, check.out_json, MARKER_DUPLICATE_DISTANCE_METERS],
        );
        if (existingRows[0]?.exists) {
          skippedDuplicates += 1;
          continue;
        }
      }

      seenCentroids.push(item.centroid);
      importedCount += 1;

      if (dryRun) {
        continue;
      }

      const buildingId = randomUUID();
      await manager.query(
        `
          INSERT INTO buildings (
            id, workspace_id, area_id, state, classification, mapping_method, geometry, label, version
          )
          VALUES (
            $1, $2, $3, 'REGISTERED', $4, $5, ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326), $7, 1
          )
        `,
        [
          buildingId,
          workspaceId,
          targetAreaId,
          item.classification,
          item.mappingMethod,
          check.out_json,
          item.label,
        ],
      );

      // BR-06 invariant: registered RESIDENTIAL building maps to exactly one active house.
      if (item.classification === 'RESIDENTIAL') {
        await this.housesService.ensureActiveHouseForBuilding(
          manager,
          workspaceId,
          buildingId,
          item.label,
        );
      } else if (item.profile) {
        await manager.query(
          `
            INSERT INTO building_profiles (
              id, workspace_id, building_id, category_subtype, operational_status,
              operating_hours, contact_label, short_description, version
            )
            VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, 1)
          `,
          [
            randomUUID(),
            workspaceId,
            buildingId,
            item.profile.categorySubtype,
            item.profile.operationalStatus,
            item.profile.operatingHours,
            item.profile.shortDescription,
          ],
        );
      }
    }

    if (!dryRun && importedCount > 0) {
      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: auditAction,
        objectId: targetAreaId,
        traceId,
      });
    }

    return {
      dryRun,
      totalReceived: dto.features.length,
      importedCount,
      skippedDuplicates,
      invalidCount,
      errors,
    };
  }

  async importMarkers(
    workspaceId: string,
    actorUserId: string,
    dto: ImportMarkersDto,
    traceId: string,
  ): Promise<MarkerImportResultDto> {
    return this.dataSource.transaction(async (manager) =>
      this.runImportInTransaction(
        manager,
        workspaceId,
        actorUserId,
        dto,
        traceId,
        'markers.imported',
      ),
    );
  }

  async copyToWorkspace(
    sourceWorkspaceId: string,
    actorUserId: string,
    dto: CopyMarkersDto,
    traceId: string,
  ): Promise<MarkerImportResultDto> {
    if (dto.targetWorkspaceId === sourceWorkspaceId) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-SAME-WORKSPACE', {
        id: 'Workspace tujuan harus berbeda dari workspace asal',
        en: 'Target workspace must differ from source workspace',
      });
    }

    // Verify actor holds active OWNER/ADMIN/EDITOR membership in the target workspace (BR-02).
    const targetAccess = await this.dataSource.query<Array<{ id: string }>>(
      `
        SELECT w.id
        FROM workspaces w
        INNER JOIN workspace_members wm
          ON wm.workspace_id = w.id
        WHERE w.id = $1
          AND w.archived_at IS NULL
          AND wm.user_id = $2
          AND wm.status = 'ACTIVE'
          AND wm.role IN ('OWNER', 'ADMIN', 'EDITOR')
      `,
      [dto.targetWorkspaceId, actorUserId],
    );
    if (targetAccess.length === 0) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Workspace tujuan tidak ditemukan atau Anda tidak memiliki akses edit',
        en: 'Target workspace not found or edit access denied',
      });
    }

    const exported = await this.exportMarkers(
      sourceWorkspaceId,
      actorUserId,
      {
        areaId: dto.sourceAreaId ?? undefined,
        classification: dto.classification,
        includeResidentialLabels: Boolean(dto.includeResidentialLabels),
        includeNonResidentialLabels: dto.includeNonResidentialLabels ?? true,
        includeProfiles: dto.includeProfiles ?? true,
      },
      traceId,
      { skipAudit: Boolean(dto.dryRun) },
    );

    if (exported.features.length === 0) {
      return {
        dryRun: Boolean(dto.dryRun),
        totalReceived: 0,
        importedCount: 0,
        skippedDuplicates: 0,
        invalidCount: 0,
        errors: [],
      };
    }

    return this.dataSource.transaction(async (manager) =>
      this.runImportInTransaction(
        manager,
        dto.targetWorkspaceId,
        actorUserId,
        {
          targetAreaId: dto.targetAreaId ?? null,
          duplicateStrategy: dto.duplicateStrategy ?? 'SKIP_NEARBY',
          dryRun: dto.dryRun,
          features: exported.features,
        },
        traceId,
        'markers.copied',
      ),
    );
  }
}
