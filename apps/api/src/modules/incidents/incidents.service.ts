import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  INCIDENT_DEFAULT_TTL_HOURS,
  INCIDENT_MAX_PHOTOS,
  type CreateIncidentShareResponseDto,
  type IncidentCategory,
  type IncidentGeometry,
  type IncidentPhotoDto,
  type IncidentReportDto,
  type IncidentSeverity,
  type IncidentShareLinkDto,
  type IncidentShareTtlHours,
  type IncidentStatus,
  type PhotoContentType,
  type PublicIncidentItemDto,
  type PublicIncidentMapDto,
  type PublicIncidentSubmissionResponseDto,
  type WorkspaceRole,
} from '@petawarga/contracts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { extractReturningRows } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import { assertAreaInWorkspace } from '../../common/tenant/tenant-lookups';
import {
  stripIncidentGeometryTo2D,
  validateIncidentGeometry,
} from '../../common/validation/geojson';
import { assertUuid } from '../../common/validation/uuid';
import { ImageSanitizationError, sanitizeAndStripImage } from '../photos/image-sanitizer';
import { OBJECT_STORAGE_PROVIDER, type ObjectStorageProvider } from '../photos/object-storage.port';
import { IncidentNotifierService } from './incident-notifier.service';
import type { CreateIncidentDto, SubmitPublicIncidentDto, UpdateIncidentDto } from './incidents.dto';

const DEFAULT_SHARE_TTL_HOURS: IncidentShareTtlHours = 168;
const MAX_ACTIVE_SHARES_PER_WORKSPACE = 10;
export const MAX_PENDING_INCIDENTS_PER_WORKSPACE = 20;
const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

interface IncidentRow {
  id: string;
  workspace_id: string;
  area_id: string | null;
  area_name: string | null;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string | null;
  water_depth_cm: number | null;
  geometry: IncidentGeometry;
  center_lon: number;
  center_lat: number;
  reported_by_user_id: string | null;
  submitted_via_share_id: string | null;
  reporter_label: string | null;
  verified_by_user_id: string | null;
  verified_at: Date | null;
  expires_at: Date;
  resolved_at: Date | null;
  is_expired: boolean;
  version: number;
  created_at: Date;
  updated_at: Date;
}

interface IncidentPhotoRow {
  id: string;
  incident_id: string;
  object_key: string;
  content_type: PhotoContentType;
  byte_size: number;
  width: number;
  height: number;
  public_visible: boolean;
  created_at: Date;
}

interface IncidentShareRow {
  id: string;
  area_id: string | null;
  area_name: string | null;
  ttl_hours: number;
  allow_public_submissions: boolean;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

interface PublicShareMetaRow {
  share_id: string;
  workspace_id: string;
  workspace_name: string;
  area_id: string | null;
  area_name: string | null;
  allow_public_submissions: boolean;
  area_center_lon: number | null;
  area_center_lat: number | null;
  expires_at: Date;
}

interface PublicIncidentRow {
  id: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: 'VERIFIED' | 'IN_PROGRESS';
  title: string;
  description: string | null;
  water_depth_cm: number | null;
  geometry: IncidentGeometry;
  center_lon: number;
  center_lat: number;
  verified_at: Date | null;
  expires_at: Date;
}

export function generateIncidentShareToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashIncidentShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function extensionForContentType(contentType: PhotoContentType): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  return 'jpg';
}

function toIncidentDto(row: IncidentRow): IncidentReportDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    areaId: row.area_id,
    areaName: row.area_name,
    category: row.category,
    severity: row.severity,
    status: row.status,
    title: row.title,
    description: row.description,
    waterDepthCm: row.water_depth_cm,
    geometry: row.geometry,
    center: [Number(row.center_lon), Number(row.center_lat)],
    reportedByUserId: row.reported_by_user_id,
    submittedViaPublicLink: row.submitted_via_share_id !== null,
    reporterLabel: row.reporter_label,
    verifiedByUserId: row.verified_by_user_id,
    verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
    expiresAt: new Date(row.expires_at).toISOString(),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    isExpired: Boolean(row.is_expired),
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toIncidentPhotoDto(row: Omit<IncidentPhotoRow, 'object_key'>): IncidentPhotoDto {
  return {
    id: row.id,
    incidentId: row.incident_id,
    contentType: row.content_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    publicVisible: Boolean(row.public_visible),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toIncidentShareDto(row: IncidentShareRow): IncidentShareLinkDto {
  return {
    id: row.id,
    areaId: row.area_id,
    areaName: row.area_name,
    ttlHours: row.ttl_hours,
    allowPublicSubmissions: Boolean(row.allow_public_submissions),
    expiresAt: new Date(row.expires_at).toISOString(),
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

const INCIDENT_SELECT_COLUMNS = `
  i.id,
  i.workspace_id,
  i.area_id,
  a.name AS area_name,
  i.category,
  i.severity,
  i.status,
  i.title,
  i.description,
  i.water_depth_cm,
  ST_AsGeoJSON(i.geometry)::json AS geometry,
  ST_X(ST_PointOnSurface(i.geometry)) AS center_lon,
  ST_Y(ST_PointOnSurface(i.geometry)) AS center_lat,
  i.reported_by_user_id,
  i.submitted_via_share_id,
  i.reporter_label,
  i.verified_by_user_id,
  i.verified_at,
  i.expires_at,
  i.resolved_at,
  (i.expires_at <= now()) AS is_expired,
  i.version,
  i.created_at,
  i.updated_at
`;

@Injectable()
export class IncidentsService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(OBJECT_STORAGE_PROVIDER)
    private readonly storage: ObjectStorageProvider,
    private readonly notifier: IncidentNotifierService,
  ) {}

  private async recordAudit(
    manager: EntityManager,
    input: {
      workspaceId: string;
      actorUserId: string | null;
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

  private async validateGeometryPostgis(
    manager: EntityManager,
    geometry: IncidentGeometry,
  ): Promise<string> {
    const check = validateIncidentGeometry(geometry);
    if (!check.valid) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri kejadian tidak valid (gunakan Point, Polygon, atau LineString WGS84)',
        en: check.error ?? 'Incident geometry must be a valid GeoJSON Point, Polygon, or LineString',
      });
    }
    const cleaned = stripIncidentGeometryTo2D(geometry);
    const geoJsonStr = JSON.stringify(cleaned);

    const rows = await manager.query<Array<{ ok: boolean; gtype: string | null }>>(
      `
        SELECT
          (
            ST_IsValid(g)
            AND NOT ST_IsEmpty(g)
            AND GeometryType(g) IN ('POINT', 'POLYGON', 'LINESTRING')
          ) AS ok,
          GeometryType(g) AS gtype
        FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS g) sub
      `,
      [geoJsonStr],
    );
    if (!rows[0]?.ok) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Geometri kejadian tidak valid atau berpotongan sendiri',
        en: 'Incident geometry is topologically invalid or empty',
      });
    }
    return geoJsonStr;
  }

  private async loadIncidentRow(
    manager: EntityManager,
    workspaceId: string,
    incidentId: string,
  ): Promise<IncidentRow | undefined> {
    const rows = await manager.query<IncidentRow[]>(
      `
        SELECT ${INCIDENT_SELECT_COLUMNS}
        FROM incident_reports i
        LEFT JOIN areas a
          ON a.workspace_id = i.workspace_id
         AND a.id = i.area_id
         AND a.archived_at IS NULL
        WHERE i.workspace_id = $1
          AND i.id = $2
          AND i.archived_at IS NULL
      `,
      [workspaceId, incidentId],
    );
    return rows[0];
  }

  async listIncidents(
    workspaceId: string,
    filters: {
      scope: 'active' | 'history' | 'all';
      areaId?: string;
      category?: IncidentCategory;
      status?: IncidentStatus;
    },
  ): Promise<IncidentReportDto[]> {
    const params: unknown[] = [workspaceId];
    const clauses: string[] = ['i.workspace_id = $1', 'i.archived_at IS NULL'];

    if (filters.scope === 'active') {
      clauses.push(`i.status IN ('REPORTED', 'VERIFIED', 'IN_PROGRESS')`);
      clauses.push(`i.expires_at > now()`);
    } else if (filters.scope === 'history') {
      clauses.push(`(i.status IN ('RESOLVED', 'REJECTED') OR i.expires_at <= now())`);
    }

    if (filters.areaId) {
      params.push(filters.areaId);
      clauses.push(`i.area_id = $${params.length}`);
    }
    if (filters.category) {
      params.push(filters.category);
      clauses.push(`i.category = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      clauses.push(`i.status = $${params.length}`);
    }

    const rows = await this.dataSource.query<IncidentRow[]>(
      `
        SELECT ${INCIDENT_SELECT_COLUMNS}
        FROM incident_reports i
        LEFT JOIN areas a
          ON a.workspace_id = i.workspace_id
         AND a.id = i.area_id
         AND a.archived_at IS NULL
        WHERE ${clauses.join(' AND ')}
        ORDER BY i.created_at DESC, i.id ASC
        LIMIT 200
      `,
      params,
    );
    return rows.map(toIncidentDto);
  }

  async getIncident(workspaceId: string, incidentId: string): Promise<IncidentReportDto> {
    const row = await this.loadIncidentRow(this.dataSource.manager, workspaceId, incidentId);
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-NOT-FOUND', {
        id: 'Laporan kejadian tidak ditemukan',
        en: 'Incident report not found',
      });
    }
    return toIncidentDto(row);
  }

  async createIncident(
    workspaceId: string,
    actorUserId: string,
    role: WorkspaceRole,
    dto: CreateIncidentDto,
    traceId: string,
  ): Promise<IncidentReportDto> {
    const trimmedTitle = dto.title.trim();
    if (trimmedTitle.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-TITLE', {
        id: 'Judul kejadian wajib diisi',
        en: 'Incident title is required',
      });
    }

    const description =
      dto.description === undefined || dto.description === null
        ? null
        : dto.description.trim() || null;

    const areaId = dto.areaId && dto.areaId.trim() !== '' ? dto.areaId.trim() : null;
    if (areaId) {
      assertUuid(areaId, 'PW-INVALID-AREA-ID');
    }

    const severity: IncidentSeverity = dto.severity ?? 'MEDIUM';
    const ttlHours = dto.ttlHours ?? INCIDENT_DEFAULT_TTL_HOURS[dto.category];
    const autoVerify = role === 'OWNER' || role === 'ADMIN';
    const status: IncidentStatus = autoVerify ? 'VERIFIED' : 'REPORTED';
    const waterDepthCm =
      dto.category === 'FLOOD' && dto.waterDepthCm !== undefined ? dto.waterDepthCm : null;
    const incidentId = randomUUID();

    const row = await this.dataSource.transaction(async (manager) => {
      if (areaId) {
        await assertAreaInWorkspace(manager, workspaceId, areaId);
      }

      const geoJsonStr = await this.validateGeometryPostgis(manager, dto.geometry);

      await manager.query(
        `
          INSERT INTO incident_reports (
            id, workspace_id, area_id, category, severity, status,
            title, description, water_depth_cm, geometry,
            reported_by_user_id, verified_by_user_id, verified_at, expires_at
          )
          VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, ST_SetSRID(ST_GeomFromGeoJSON($10), 4326),
            $11, $12, CASE WHEN $12::uuid IS NOT NULL THEN now() ELSE NULL END,
            now() + make_interval(hours => $13::int)
          )
        `,
        [
          incidentId,
          workspaceId,
          areaId,
          dto.category,
          severity,
          status,
          trimmedTitle,
          description,
          waterDepthCm,
          geoJsonStr,
          actorUserId,
          autoVerify ? actorUserId : null,
          ttlHours,
        ],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: autoVerify ? 'incident.created_verified' : 'incident.created_reported',
        objectId: incidentId,
        traceId,
      });

      const created = await this.loadIncidentRow(manager, workspaceId, incidentId);
      if (!created) {
        throw new Error('Created incident could not be loaded');
      }
      return created;
    });

    if (!autoVerify) {
      await this.notifier.notifyModeratorsOnPendingIncident({
        workspaceId,
        category: dto.category,
        severity,
        title: trimmedTitle,
        waterDepthCm,
        reporterLabel: null,
        viaPublicLink: false,
      });
    }

    return toIncidentDto(row);
  }

  async updateIncident(
    workspaceId: string,
    incidentId: string,
    expectedVersion: number,
    actorUserId: string,
    role: WorkspaceRole,
    dto: UpdateIncidentDto,
    traceId: string,
  ): Promise<IncidentReportDto> {
    const isModerator = role === 'OWNER' || role === 'ADMIN';
    if (!isModerator && (dto.status !== undefined || dto.extendHours !== undefined)) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-FORBIDDEN', {
        id: 'Hanya Pemilik atau Admin yang dapat mengubah status atau memperpanjang masa tayang kejadian',
        en: 'Only Owners or Admins can change incident status or extend TTL',
      });
    }

    const row = await this.dataSource.transaction(async (manager) => {
      const existingRows = await manager.query<
        Array<{
          id: string;
          version: number;
          status: IncidentStatus;
          category: IncidentCategory;
          reported_by_user_id: string | null;
        }>
      >(
        `
          SELECT id, version, status, category, reported_by_user_id
          FROM incident_reports
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, incidentId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-NOT-FOUND', {
          id: 'Laporan kejadian tidak ditemukan',
          en: 'Incident report not found',
        });
      }
      if (!isModerator && existing.reported_by_user_id !== actorUserId) {
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-FORBIDDEN', {
          id: 'Anda hanya dapat mengubah laporan yang Anda buat sendiri',
          en: 'You can only edit incidents you reported',
        });
      }
      if (existing.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Laporan telah diperbarui pengguna lain. Muat ulang lalu coba lagi.',
          en: 'Incident was updated by another user. Refresh and try again.',
        });
      }

      const sets: string[] = ['version = version + 1', 'updated_at = now()'];
      const params: unknown[] = [workspaceId, incidentId];

      if (dto.areaId !== undefined) {
        const nextAreaId = dto.areaId && dto.areaId.trim() !== '' ? dto.areaId.trim() : null;
        if (nextAreaId) {
          assertUuid(nextAreaId, 'PW-INVALID-AREA-ID');
          await assertAreaInWorkspace(manager, workspaceId, nextAreaId);
        }
        params.push(nextAreaId);
        sets.push(`area_id = $${params.length}`);
      }

      const nextCategory = dto.category ?? existing.category;
      if (dto.category !== undefined) {
        params.push(dto.category);
        sets.push(`category = $${params.length}`);
        if (dto.category !== 'FLOOD' && dto.waterDepthCm === undefined) {
          sets.push(`water_depth_cm = NULL`);
        }
      }

      if (dto.severity !== undefined) {
        params.push(dto.severity);
        sets.push(`severity = $${params.length}`);
      }

      if (dto.status !== undefined) {
        params.push(dto.status);
        sets.push(`status = $${params.length}`);
        if (dto.status === 'VERIFIED' || dto.status === 'IN_PROGRESS') {
          params.push(actorUserId);
          sets.push(`verified_by_user_id = COALESCE(verified_by_user_id, $${params.length})`);
          sets.push(`verified_at = COALESCE(verified_at, now())`);
          sets.push(`resolved_at = NULL`);
        }
      }

      if (dto.title !== undefined) {
        const trimmed = dto.title.trim();
        if (trimmed.length === 0) {
          throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-TITLE', {
            id: 'Judul kejadian tidak boleh kosong',
            en: 'Incident title cannot be empty',
          });
        }
        params.push(trimmed);
        sets.push(`title = $${params.length}`);
      }

      if (dto.description !== undefined) {
        const cleaned = dto.description === null ? null : dto.description.trim() || null;
        params.push(cleaned);
        sets.push(`description = $${params.length}`);
      }

      if (dto.waterDepthCm !== undefined) {
        const nextDepth = nextCategory === 'FLOOD' ? dto.waterDepthCm : null;
        params.push(nextDepth);
        sets.push(`water_depth_cm = $${params.length}`);
      }

      if (dto.extendHours !== undefined) {
        params.push(dto.extendHours);
        sets.push(
          `expires_at = GREATEST(expires_at, now()) + make_interval(hours => $${params.length}::int)`,
        );
      }

      if (dto.geometry !== undefined) {
        const geoJsonStr = await this.validateGeometryPostgis(manager, dto.geometry);
        params.push(geoJsonStr);
        sets.push(`geometry = ST_SetSRID(ST_GeomFromGeoJSON($${params.length}), 4326)`);
      }

      await manager.query(
        `
          UPDATE incident_reports
          SET ${sets.join(', ')}
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
        `,
        params,
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: dto.extendHours ? 'incident.extended' : 'incident.updated',
        objectId: incidentId,
        traceId,
      });

      const updated = await this.loadIncidentRow(manager, workspaceId, incidentId);
      if (!updated) {
        throw new Error('Updated incident could not be loaded');
      }
      return updated;
    });

    return toIncidentDto(row);
  }

  private async transitionStatus(
    workspaceId: string,
    incidentId: string,
    expectedVersion: number,
    actorUserId: string,
    target: 'VERIFIED' | 'REJECTED' | 'RESOLVED',
    traceId: string,
  ): Promise<IncidentReportDto> {
    const row = await this.dataSource.transaction(async (manager) => {
      const existingRows = await manager.query<Array<{ id: string; version: number }>>(
        `
          SELECT id, version
          FROM incident_reports
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          FOR UPDATE
        `,
        [workspaceId, incidentId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-NOT-FOUND', {
          id: 'Laporan kejadian tidak ditemukan',
          en: 'Incident report not found',
        });
      }
      if (existing.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Laporan telah diperbarui pengguna lain. Muat ulang lalu coba lagi.',
          en: 'Incident was updated by another user. Refresh and try again.',
        });
      }

      if (target === 'VERIFIED') {
        await manager.query(
          `
            UPDATE incident_reports
            SET status = 'VERIFIED',
                verified_by_user_id = $3,
                verified_at = now(),
                resolved_at = NULL,
                version = version + 1,
                updated_at = now()
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          `,
          [workspaceId, incidentId, actorUserId],
        );
      } else if (target === 'REJECTED') {
        await manager.query(
          `
            UPDATE incident_reports
            SET status = 'REJECTED',
                resolved_at = NULL,
                version = version + 1,
                updated_at = now()
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          `,
          [workspaceId, incidentId],
        );
      } else {
        await manager.query(
          `
            UPDATE incident_reports
            SET status = 'RESOLVED',
                resolved_at = now(),
                version = version + 1,
                updated_at = now()
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          `,
          [workspaceId, incidentId],
        );
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action:
          target === 'VERIFIED'
            ? 'incident.verified'
            : target === 'REJECTED'
              ? 'incident.rejected'
              : 'incident.resolved',
        objectId: incidentId,
        traceId,
      });

      const updated = await this.loadIncidentRow(manager, workspaceId, incidentId);
      if (!updated) {
        throw new Error('Transitioned incident could not be loaded');
      }
      return updated;
    });

    return toIncidentDto(row);
  }

  verifyIncident(
    workspaceId: string,
    incidentId: string,
    expectedVersion: number,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentReportDto> {
    return this.transitionStatus(
      workspaceId,
      incidentId,
      expectedVersion,
      actorUserId,
      'VERIFIED',
      traceId,
    );
  }

  rejectIncident(
    workspaceId: string,
    incidentId: string,
    expectedVersion: number,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentReportDto> {
    return this.transitionStatus(
      workspaceId,
      incidentId,
      expectedVersion,
      actorUserId,
      'REJECTED',
      traceId,
    );
  }

  resolveIncident(
    workspaceId: string,
    incidentId: string,
    expectedVersion: number,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentReportDto> {
    return this.transitionStatus(
      workspaceId,
      incidentId,
      expectedVersion,
      actorUserId,
      'RESOLVED',
      traceId,
    );
  }

  // -------------------- Incident Photos (PW-19 / BR-21) --------------------

  async uploadPhoto(
    workspaceId: string,
    actorUserId: string,
    incidentId: string,
    rawBuffer: Buffer,
    traceId: string,
  ): Promise<IncidentPhotoDto> {
    const incidentRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM incident_reports WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, incidentId],
    );
    if (!incidentRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-NOT-FOUND', {
        id: 'Laporan kejadian tidak ditemukan',
        en: 'Incident report not found',
      });
    }

    const countRows = await this.dataSource.query<Array<{ cnt: string }>>(
      `SELECT COUNT(*)::text AS cnt FROM incident_photos WHERE workspace_id = $1 AND incident_id = $2`,
      [workspaceId, incidentId],
    );
    if (Number(countRows[0]?.cnt ?? '0') >= INCIDENT_MAX_PHOTOS) {
      throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INCIDENT-PHOTO-LIMIT', {
        id: `Maksimal ${INCIDENT_MAX_PHOTOS} foto bukti per kejadian`,
        en: `Maximum ${INCIDENT_MAX_PHOTOS} evidence photos per incident`,
      });
    }

    let sanitized;
    try {
      sanitized = await sanitizeAndStripImage(rawBuffer);
    } catch (err) {
      if (err instanceof ImageSanitizationError) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, err.code, {
          id: 'File gambar tidak valid atau melebihi batas 4 MB (hanya JPEG/PNG/WebP)',
          en: err.message,
        });
      }
      throw err;
    }

    const photoId = randomUUID();
    const objectKey = `workspaces/${workspaceId}/incidents/${incidentId}/${photoId}.${sanitized.extension}`;
    await this.storage.putObject(objectKey, sanitized.buffer, sanitized.contentType);

    try {
      const created = await this.dataSource.transaction(async (manager) => {
        const inserted = await manager.query<Array<Omit<IncidentPhotoRow, 'object_key'>>>(
          `
            INSERT INTO incident_photos (
              id, workspace_id, incident_id, object_key, content_type,
              byte_size, width, height, public_visible, uploaded_by_user_id
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9)
            RETURNING id, incident_id, content_type, byte_size, width, height, public_visible, created_at
          `,
          [
            photoId,
            workspaceId,
            incidentId,
            objectKey,
            sanitized.contentType,
            sanitized.byteSize,
            sanitized.width,
            sanitized.height,
            actorUserId,
          ],
        );
        const row = extractReturningRows<Omit<IncidentPhotoRow, 'object_key'>>(inserted)[0];
        if (!row) {
          throw new Error('Incident photo insert returned no row');
        }
        await this.recordAudit(manager, {
          workspaceId,
          actorUserId,
          action: 'incident_photo.uploaded',
          objectId: photoId,
          traceId,
        });
        return row;
      });
      return toIncidentPhotoDto(created);
    } catch (err) {
      await this.storage.deleteObject(objectKey).catch(() => undefined);
      throw err;
    }
  }

  async listPhotos(workspaceId: string, incidentId: string): Promise<IncidentPhotoDto[]> {
    const incidentRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM incident_reports WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, incidentId],
    );
    if (!incidentRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-NOT-FOUND', {
        id: 'Laporan kejadian tidak ditemukan',
        en: 'Incident report not found',
      });
    }

    const rows = await this.dataSource.query<Array<Omit<IncidentPhotoRow, 'object_key'>>>(
      `
        SELECT id, incident_id, content_type, byte_size, width, height, public_visible, created_at
        FROM incident_photos
        WHERE workspace_id = $1 AND incident_id = $2
        ORDER BY created_at DESC, id ASC
      `,
      [workspaceId, incidentId],
    );
    return rows.map(toIncidentPhotoDto);
  }

  async getPhotoContent(
    workspaceId: string,
    photoId: string,
  ): Promise<{ buffer: Buffer; contentType: PhotoContentType; filename: string }> {
    const rows = await this.dataSource.query<
      Array<{ id: string; object_key: string; content_type: PhotoContentType }>
    >(
      `
        SELECT id, object_key, content_type
        FROM incident_photos
        WHERE workspace_id = $1 AND id = $2
      `,
      [workspaceId, photoId],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto kejadian tidak ditemukan',
        en: 'Incident photo not found',
      });
    }

    const buffer = await this.storage.getObject(row.object_key);
    if (!buffer) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto kejadian tidak ditemukan',
        en: 'Incident photo not found',
      });
    }

    return {
      buffer,
      contentType: row.content_type,
      filename: `${row.id}.${extensionForContentType(row.content_type)}`,
    };
  }

  async setPhotoVisibility(
    workspaceId: string,
    photoId: string,
    publicVisible: boolean,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentPhotoDto> {
    const row = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.query<Array<Omit<IncidentPhotoRow, 'object_key'>>>(
        `
          UPDATE incident_photos
          SET public_visible = $3
          WHERE workspace_id = $1 AND id = $2
          RETURNING id, incident_id, content_type, byte_size, width, height, public_visible, created_at
        `,
        [workspaceId, photoId, publicVisible],
      );
      const found = extractReturningRows<Omit<IncidentPhotoRow, 'object_key'>>(updated)[0];
      if (!found) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
          id: 'Foto kejadian tidak ditemukan',
          en: 'Incident photo not found',
        });
      }
      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: publicVisible
          ? 'incident_photo.public_enabled'
          : 'incident_photo.public_disabled',
        objectId: photoId,
        traceId,
      });
      return found;
    });
    return toIncidentPhotoDto(row);
  }

  async deletePhoto(
    workspaceId: string,
    photoId: string,
    actorUserId: string,
    traceId: string,
  ): Promise<void> {
    const objectKey = await this.dataSource.transaction(async (manager) => {
      const rawDeleted = await manager.query(
        `
          DELETE FROM incident_photos
          WHERE workspace_id = $1 AND id = $2
          RETURNING object_key
        `,
        [workspaceId, photoId],
      );
      const deleted = extractReturningRows<{ object_key: string }>(rawDeleted)[0];
      if (!deleted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
          id: 'Foto kejadian tidak ditemukan',
          en: 'Incident photo not found',
        });
      }
      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'incident_photo.deleted',
        objectId: photoId,
        traceId,
      });
      return deleted.object_key;
    });
    await this.storage.deleteObject(objectKey).catch(() => undefined);
  }

  // -------------------- Incident Share Links (PW-19 / D36) --------------------

  async createShare(
    workspaceId: string,
    actorUserId: string,
    areaIdInput: string | null | undefined,
    ttlHoursInput: IncidentShareTtlHours | undefined,
    allowPublicSubmissionsInput: boolean | undefined,
    traceId: string,
  ): Promise<CreateIncidentShareResponseDto> {
    const ttlHours: IncidentShareTtlHours = ttlHoursInput ?? DEFAULT_SHARE_TTL_HOURS;
    const allowPublicSubmissions = Boolean(allowPublicSubmissionsInput);
    const areaId = areaIdInput && areaIdInput.trim() !== '' ? areaIdInput.trim() : null;
    if (areaId) {
      assertUuid(areaId, 'PW-INVALID-AREA-ID');
    }

    const shareToken = generateIncidentShareToken();
    const tokenHash = hashIncidentShareToken(shareToken);
    const shareId = randomUUID();

    const row = await this.dataSource.transaction(async (manager) => {
      if (areaId) {
        await assertAreaInWorkspace(manager, workspaceId, areaId);
      }

      const countRows = await manager.query<Array<{ cnt: string }>>(
        `
          SELECT COUNT(*)::text AS cnt
          FROM incident_share_links
          WHERE workspace_id = $1
            AND revoked_at IS NULL
            AND expires_at > now()
        `,
        [workspaceId],
      );
      if (Number(countRows[0]?.cnt ?? '0') >= MAX_ACTIVE_SHARES_PER_WORKSPACE) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INCIDENT-SHARE-LIMIT', {
          id: `Maksimal ${MAX_ACTIVE_SHARES_PER_WORKSPACE} tautan peta kejadian aktif per workspace. Cabut tautan lama terlebih dahulu.`,
          en: `Maximum ${MAX_ACTIVE_SHARES_PER_WORKSPACE} active incident map links per workspace. Revoke an old link first.`,
        });
      }

      await manager.query(
        `
          INSERT INTO incident_share_links (
            id, workspace_id, area_id, token_hash, ttl_hours, allow_public_submissions, expires_at, created_by_user_id
          )
          VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(hours => $5::int), $7)
        `,
        [
          shareId,
          workspaceId,
          areaId,
          tokenHash,
          ttlHours,
          allowPublicSubmissions,
          actorUserId,
        ],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: allowPublicSubmissions
          ? 'incident_share.created_with_submissions'
          : 'incident_share.created',
        objectId: shareId,
        traceId,
      });

      const rows = await manager.query<IncidentShareRow[]>(
        `
          SELECT s.id, s.area_id, a.name AS area_name, s.ttl_hours, s.allow_public_submissions, s.expires_at, s.revoked_at, s.created_at
          FROM incident_share_links s
          LEFT JOIN areas a
            ON a.workspace_id = s.workspace_id
           AND a.id = s.area_id
           AND a.archived_at IS NULL
          WHERE s.workspace_id = $1 AND s.id = $2
        `,
        [workspaceId, shareId],
      );
      const created = rows[0];
      if (!created) {
        throw new Error('Created incident share link could not be loaded');
      }
      return created;
    });

    return {
      share: toIncidentShareDto(row),
      shareToken,
    };
  }

  async listShares(workspaceId: string): Promise<IncidentShareLinkDto[]> {
    const rows = await this.dataSource.query<IncidentShareRow[]>(
      `
        SELECT s.id, s.area_id, a.name AS area_name, s.ttl_hours, s.allow_public_submissions, s.expires_at, s.revoked_at, s.created_at
        FROM incident_share_links s
        LEFT JOIN areas a
          ON a.workspace_id = s.workspace_id
         AND a.id = s.area_id
         AND a.archived_at IS NULL
        WHERE s.workspace_id = $1
        ORDER BY s.created_at DESC
        LIMIT 25
      `,
      [workspaceId],
    );
    return rows.map(toIncidentShareDto);
  }

  async updateShare(
    workspaceId: string,
    shareId: string,
    allowPublicSubmissions: boolean,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentShareLinkDto> {
    const row = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.query<Array<{ id: string }>>(
        `
          UPDATE incident_share_links
          SET allow_public_submissions = $3
          WHERE workspace_id = $1
            AND id = $2
            AND revoked_at IS NULL
            AND expires_at > now()
          RETURNING id
        `,
        [workspaceId, shareId, allowPublicSubmissions],
      );
      const found = extractReturningRows<{ id: string }>(updated)[0];
      if (!found) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
          id: 'Tautan peta kejadian aktif tidak ditemukan',
          en: 'Active incident map share link not found',
        });
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: allowPublicSubmissions
          ? 'incident_share.submissions_enabled'
          : 'incident_share.submissions_disabled',
        objectId: shareId,
        traceId,
      });

      const rows = await manager.query<IncidentShareRow[]>(
        `
          SELECT s.id, s.area_id, a.name AS area_name, s.ttl_hours, s.allow_public_submissions, s.expires_at, s.revoked_at, s.created_at
          FROM incident_share_links s
          LEFT JOIN areas a
            ON a.workspace_id = s.workspace_id
           AND a.id = s.area_id
           AND a.archived_at IS NULL
          WHERE s.workspace_id = $1 AND s.id = $2
        `,
        [workspaceId, shareId],
      );
      const refreshed = rows[0];
      if (!refreshed) {
        throw new Error('Updated share link could not be loaded');
      }
      return refreshed;
    });

    return toIncidentShareDto(row);
  }

  async revokeShare(
    workspaceId: string,
    shareId: string,
    actorUserId: string,
    traceId: string,
  ): Promise<IncidentShareLinkDto> {
    const row = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.query<Array<{ id: string }>>(
        `
          UPDATE incident_share_links
          SET revoked_at = now()
          WHERE workspace_id = $1
            AND id = $2
            AND revoked_at IS NULL
          RETURNING id
        `,
        [workspaceId, shareId],
      );
      const found = extractReturningRows<{ id: string }>(updated)[0];
      if (!found) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
          id: 'Tautan peta kejadian tidak ditemukan atau sudah dicabut',
          en: 'Incident map share link not found or already revoked',
        });
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'incident_share.revoked',
        objectId: shareId,
        traceId,
      });

      const rows = await manager.query<IncidentShareRow[]>(
        `
          SELECT s.id, s.area_id, a.name AS area_name, s.ttl_hours, s.allow_public_submissions, s.expires_at, s.revoked_at, s.created_at
          FROM incident_share_links s
          LEFT JOIN areas a
            ON a.workspace_id = s.workspace_id
           AND a.id = s.area_id
           AND a.archived_at IS NULL
          WHERE s.workspace_id = $1 AND s.id = $2
        `,
        [workspaceId, shareId],
      );
      const refreshed = rows[0];
      if (!refreshed) {
        throw new Error('Revoked share link could not be loaded');
      }
      return refreshed;
    });

    return toIncidentShareDto(row);
  }

  // -------------------- Anonymous Public Read (BR-18..BR-21) --------------------

  /**
   * Strictly anonymous public incident map read.
   * NEVER joins users, houses, households, family_members, house_notes, or house_recognition.
   * NEVER returns workspaceId, incidentId, or reporter/approver identity.
   */
  async resolvePublicIncidents(rawToken: string): Promise<PublicIncidentMapDto> {
    if (!OPAQUE_TOKEN_PATTERN.test(rawToken)) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
        id: 'Tautan peta kejadian tidak ditemukan atau sudah kedaluwarsa',
        en: 'Incident map share link not found or expired',
      });
    }

    const tokenHash = hashIncidentShareToken(rawToken);
    const metaRows = await this.dataSource.query<PublicShareMetaRow[]>(
      `
        SELECT
          s.id AS share_id,
          s.workspace_id,
          w.name AS workspace_name,
          s.area_id,
          a.name AS area_name,
          s.allow_public_submissions,
          CASE WHEN a.boundary IS NOT NULL THEN ST_X(ST_PointOnSurface(a.boundary)) ELSE NULL END AS area_center_lon,
          CASE WHEN a.boundary IS NOT NULL THEN ST_Y(ST_PointOnSurface(a.boundary)) ELSE NULL END AS area_center_lat,
          s.expires_at
        FROM incident_share_links s
        INNER JOIN workspaces w
          ON w.id = s.workspace_id
         AND w.archived_at IS NULL
        LEFT JOIN areas a
          ON a.workspace_id = s.workspace_id
         AND a.id = s.area_id
         AND a.archived_at IS NULL
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
      `,
      [tokenHash],
    );
    const meta = metaRows[0];
    if (!meta) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
        id: 'Tautan peta kejadian tidak ditemukan atau sudah kedaluwarsa',
        en: 'Incident map share link not found or expired',
      });
    }

    const incidentParams: unknown[] = [meta.workspace_id];
    const areaClause = meta.area_id
      ? (() => {
          incidentParams.push(meta.area_id);
          return `AND i.area_id = $${incidentParams.length}`;
        })()
      : '';

    const incidentRows = await this.dataSource.query<PublicIncidentRow[]>(
      `
        SELECT
          i.id,
          i.category,
          i.severity,
          i.status,
          i.title,
          i.description,
          i.water_depth_cm,
          ST_AsGeoJSON(i.geometry)::json AS geometry,
          ST_X(ST_PointOnSurface(i.geometry)) AS center_lon,
          ST_Y(ST_PointOnSurface(i.geometry)) AS center_lat,
          i.verified_at,
          i.expires_at
        FROM incident_reports i
        WHERE i.workspace_id = $1
          AND i.archived_at IS NULL
          AND i.status IN ('VERIFIED', 'IN_PROGRESS')
          AND i.expires_at > now()
          ${areaClause}
        ORDER BY
          CASE i.severity
            WHEN 'CRITICAL' THEN 1
            WHEN 'HIGH' THEN 2
            WHEN 'MEDIUM' THEN 3
            ELSE 4
          END ASC,
          i.verified_at DESC NULLS LAST,
          i.created_at DESC
        LIMIT 200
      `,
      incidentParams,
    );

    const photosByIncident = new Map<string, string[]>();
    if (incidentRows.length > 0) {
      const incidentIds = incidentRows.map((row) => row.id);
      const photoRows = await this.dataSource.query<Array<{ id: string; incident_id: string }>>(
        `
          SELECT id, incident_id
          FROM incident_photos
          WHERE workspace_id = $1
            AND incident_id = ANY($2::uuid[])
            AND public_visible = true
          ORDER BY created_at ASC, id ASC
        `,
        [meta.workspace_id, incidentIds],
      );
      for (const p of photoRows) {
        const list = photosByIncident.get(p.incident_id) ?? [];
        list.push(`/api/v1/public/incidents/${encodeURIComponent(rawToken)}/photos/${p.id}`);
        photosByIncident.set(p.incident_id, list);
      }
    }

    const items: PublicIncidentItemDto[] = incidentRows.map((row) => ({
      category: row.category,
      severity: row.severity,
      status: row.status,
      title: row.title,
      description: row.description,
      waterDepthCm: row.water_depth_cm,
      geometry: row.geometry,
      center: [Number(row.center_lon), Number(row.center_lat)],
      verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
      expiresAt: new Date(row.expires_at).toISOString(),
      photoUrls: photosByIncident.get(row.id) ?? [],
    }));

    const defaultCenter: [number, number] | null =
      meta.area_center_lon !== null && meta.area_center_lat !== null
        ? [Number(meta.area_center_lon), Number(meta.area_center_lat)]
        : (items[0]?.center ?? null);

    return {
      workspaceName: meta.workspace_name,
      areaName: meta.area_name,
      allowPublicSubmissions: Boolean(meta.allow_public_submissions),
      defaultCenter,
      expiresAt: new Date(meta.expires_at).toISOString(),
      generatedAt: new Date().toISOString(),
      items,
    };
  }

  /**
   * Accepts an opt-in anonymous citizen report via an active public incident share link (D39).
   * Always enters REPORTED moderation queue (never auto-verified); optional photo is EXIF-stripped
   * to WebP and kept private (public_visible=false) until OWNER/ADMIN explicitly opts in.
   */
  async submitPublicIncident(
    rawToken: string,
    dto: SubmitPublicIncidentDto,
    rawPhotoBuffer: Buffer | undefined,
    traceId: string,
  ): Promise<PublicIncidentSubmissionResponseDto> {
    if (dto.website && dto.website.trim().length > 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-SUBMISSION-REJECTED', {
        id: 'Laporan tidak dapat diproses',
        en: 'Submission rejected',
      });
    }

    if (!OPAQUE_TOKEN_PATTERN.test(rawToken)) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
        id: 'Tautan peta kejadian tidak ditemukan atau sudah kedaluwarsa',
        en: 'Incident map share link not found or expired',
      });
    }

    const trimmedTitle = dto.title.trim();
    if (trimmedTitle.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-TITLE', {
        id: 'Judul kejadian wajib diisi',
        en: 'Incident title is required',
      });
    }

    const lon = Number(dto.lon);
    const lat = Number(dto.lat);
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
        id: 'Koordinat lokasi tidak valid',
        en: 'Invalid location coordinates',
      });
    }

    let waterDepthCm: number | null = null;
    if (dto.category === 'FLOOD' && dto.waterDepthCm && dto.waterDepthCm.trim() !== '') {
      const parsed = Number(dto.waterDepthCm.trim());
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1000) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-WATER-DEPTH', {
          id: 'Tinggi air harus antara 1 sampai 1000 cm',
          en: 'Water depth must be between 1 and 1000 cm',
        });
      }
      waterDepthCm = parsed;
    }

    const description = dto.description ? dto.description.trim() || null : null;
    const reporterLabel = dto.reporterLabel ? dto.reporterLabel.trim() || null : null;
    const severity: IncidentSeverity = dto.severity ?? 'MEDIUM';
    const ttlHours = INCIDENT_DEFAULT_TTL_HOURS[dto.category];

    const tokenHash = hashIncidentShareToken(rawToken);
    const shareRows = await this.dataSource.query<
      Array<{
        share_id: string;
        workspace_id: string;
        area_id: string | null;
        allow_public_submissions: boolean;
      }>
    >(
      `
        SELECT s.id AS share_id, s.workspace_id, s.area_id, s.allow_public_submissions
        FROM incident_share_links s
        INNER JOIN workspaces w
          ON w.id = s.workspace_id
         AND w.archived_at IS NULL
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
      `,
      [tokenHash],
    );
    const share = shareRows[0];
    if (!share) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INCIDENT-SHARE-NOT-FOUND', {
        id: 'Tautan peta kejadian tidak ditemukan atau sudah kedaluwarsa',
        en: 'Incident map share link not found or expired',
      });
    }
    if (!share.allow_public_submissions) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-PUBLIC-SUBMISSION-DISABLED', {
        id: 'Pengiriman laporan warga belum diaktifkan pada tautan ini',
        en: 'Citizen submissions are disabled for this share link',
      });
    }

    const pendingRows = await this.dataSource.query<Array<{ cnt: string }>>(
      `
        SELECT COUNT(*)::text AS cnt
        FROM incident_reports
        WHERE workspace_id = $1
          AND status = 'REPORTED'
          AND archived_at IS NULL
          AND expires_at > now()
      `,
      [share.workspace_id],
    );
    if (Number(pendingRows[0]?.cnt ?? '0') >= MAX_PENDING_INCIDENTS_PER_WORKSPACE) {
      throw new ApiHttpException(HttpStatus.TOO_MANY_REQUESTS, 'PW-PENDING-QUEUE-FULL', {
        id: 'Antrean verifikasi pengurus sedang penuh. Coba lagi setelah laporan sebelumnya dicek.',
        en: 'Admin verification queue is full. Please try again later.',
      });
    }

    let sanitizedPhoto: Awaited<ReturnType<typeof sanitizeAndStripImage>> | null = null;
    if (rawPhotoBuffer && rawPhotoBuffer.length > 0) {
      try {
        sanitizedPhoto = await sanitizeAndStripImage(rawPhotoBuffer);
      } catch (err) {
        if (err instanceof ImageSanitizationError) {
          throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, err.code, {
            id: 'File gambar tidak valid atau melebihi batas 4 MB (hanya JPEG/PNG/WebP)',
            en: err.message,
          });
        }
        throw err;
      }
    }

    const incidentId = randomUUID();
    const photoId = sanitizedPhoto ? randomUUID() : null;
    const objectKey =
      sanitizedPhoto && photoId
        ? `workspaces/${share.workspace_id}/incidents/${incidentId}/${photoId}.${sanitizedPhoto.extension}`
        : null;

    if (sanitizedPhoto && objectKey) {
      await this.storage.putObject(objectKey, sanitizedPhoto.buffer, sanitizedPhoto.contentType);
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const geoJsonStr = await this.validateGeometryPostgis(manager, {
          type: 'Point',
          coordinates: [lon, lat],
        });

        await manager.query(
          `
            INSERT INTO incident_reports (
              id, workspace_id, area_id, category, severity, status,
              title, description, water_depth_cm, geometry,
              reported_by_user_id, submitted_via_share_id, reporter_label,
              verified_by_user_id, verified_at, expires_at
            )
            VALUES (
              $1, $2, $3, $4, $5, 'REPORTED',
              $6, $7, $8, ST_SetSRID(ST_GeomFromGeoJSON($9), 4326),
              NULL, $10, $11,
              NULL, NULL, now() + make_interval(hours => $12::int)
            )
          `,
          [
            incidentId,
            share.workspace_id,
            share.area_id,
            dto.category,
            severity,
            trimmedTitle,
            description,
            waterDepthCm,
            geoJsonStr,
            share.share_id,
            reporterLabel,
            ttlHours,
          ],
        );

        if (sanitizedPhoto && photoId && objectKey) {
          await manager.query(
            `
              INSERT INTO incident_photos (
                id, workspace_id, incident_id, object_key, content_type,
                byte_size, width, height, public_visible, uploaded_by_user_id
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, NULL)
            `,
            [
              photoId,
              share.workspace_id,
              incidentId,
              objectKey,
              sanitizedPhoto.contentType,
              sanitizedPhoto.byteSize,
              sanitizedPhoto.width,
              sanitizedPhoto.height,
            ],
          );
        }

        await this.recordAudit(manager, {
          workspaceId: share.workspace_id,
          actorUserId: null,
          action: 'incident.public_submitted',
          objectId: incidentId,
          traceId,
        });
      });
    } catch (err) {
      if (objectKey) {
        await this.storage.deleteObject(objectKey).catch(() => undefined);
      }
      throw err;
    }

    await this.notifier.notifyModeratorsOnPendingIncident({
      workspaceId: share.workspace_id,
      category: dto.category,
      severity,
      title: trimmedTitle,
      waterDepthCm,
      reporterLabel,
      viaPublicLink: true,
    });

    return {
      accepted: true,
      status: 'REPORTED',
      photoAttached: Boolean(sanitizedPhoto),
    };
  }

  async resolvePublicPhoto(
    rawToken: string,
    photoId: string,
  ): Promise<{ buffer: Buffer; contentType: PhotoContentType; filename: string }> {
    if (!OPAQUE_TOKEN_PATTERN.test(rawToken)) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }
    assertUuid(photoId, 'PW-INVALID-PHOTO-ID');

    const tokenHash = hashIncidentShareToken(rawToken);
    const rows = await this.dataSource.query<
      Array<{ id: string; object_key: string; content_type: PhotoContentType }>
    >(
      `
        SELECT p.id, p.object_key, p.content_type
        FROM incident_share_links s
        INNER JOIN workspaces w
          ON w.id = s.workspace_id
         AND w.archived_at IS NULL
        INNER JOIN incident_reports i
          ON i.workspace_id = s.workspace_id
         AND i.archived_at IS NULL
         AND i.status IN ('VERIFIED', 'IN_PROGRESS')
         AND i.expires_at > now()
         AND (s.area_id IS NULL OR i.area_id = s.area_id)
        INNER JOIN incident_photos p
          ON p.workspace_id = i.workspace_id
         AND p.incident_id = i.id
         AND p.public_visible = true
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
          AND p.id = $2
      `,
      [tokenHash, photoId],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    const buffer = await this.storage.getObject(row.object_key);
    if (!buffer) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    return {
      buffer,
      contentType: row.content_type,
      filename: `${row.id}.${extensionForContentType(row.content_type)}`,
    };
  }
}
