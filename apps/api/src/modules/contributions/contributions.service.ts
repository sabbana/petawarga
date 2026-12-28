import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  BuildingClassification,
  BuildingGeometry,
  ContributionProposalDto,
  ContributionProposalPatchDto,
  ContributionProposalStatus,
  MarkerExportProfileDto,
  OperationalStatus,
  WorkspaceRole,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  stripBuildingGeometryTo2D,
  validateBuildingGeometryForMethod,
} from '../../common/validation/geojson';
import { BUILDING_CLASSIFICATIONS, OPERATIONAL_STATUSES } from '../buildings/buildings.dto';
import { HousesService } from '../houses/houses.service';
import { SharingPolicyService } from '../sharing-policy/sharing-policy.service';
import type { RejectProposalDto, SubmitProposalDto } from './contributions.dto';

interface ProposalRow {
  id: string;
  workspace_id: string;
  building_id: string;
  base_version: number;
  author_user_id: string;
  author_display_name: string;
  patch_json: ContributionProposalPatchDto;
  summary: string | null;
  status: ContributionProposalStatus;
  moderation_reason: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toProposalDto(row: ProposalRow): ContributionProposalDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    buildingId: row.building_id,
    baseVersion: row.base_version,
    authorUserId: row.author_user_id,
    authorDisplayName: row.author_display_name,
    patch: row.patch_json,
    summary: row.summary,
    status: row.status,
    moderationReason: row.moderation_reason,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function cleanOptionalText(raw: unknown, maxLen: number): string | null {
  if (raw === null) return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

/**
 * Sanitizes and strictly allowlists contribution patch fields (BR-15).
 * Never accepts notes, recognition, isHome, households, photos, or contactLabel PII.
 */
export function sanitizeProposalPatch(
  raw: Record<string, unknown>,
): { ok: true; patch: ContributionProposalPatchDto } | { ok: false; error: string } {
  const allowedKeys = new Set(['label', 'classification', 'geometry', 'profile']);
  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, error: `Unsupported proposal field: ${key}` };
    }
  }

  const patch: ContributionProposalPatchDto = {};

  if ('label' in raw) {
    if (raw.label !== null && typeof raw.label !== 'string') {
      return { ok: false, error: 'label must be a string or null' };
    }
    patch.label = raw.label === null ? null : cleanOptionalText(raw.label, 160);
  }

  if ('classification' in raw) {
    if (
      typeof raw.classification !== 'string' ||
      !BUILDING_CLASSIFICATIONS.includes(raw.classification as BuildingClassification)
    ) {
      return { ok: false, error: 'Invalid building classification' };
    }
    patch.classification = raw.classification as BuildingClassification;
  }

  if ('geometry' in raw) {
    if (typeof raw.geometry !== 'object' || raw.geometry === null) {
      return { ok: false, error: 'geometry must be a GeoJSON object' };
    }
    const gType = (raw.geometry as { type?: unknown }).type;
    const method = gType === 'Point' ? 'MANUAL_MARKER' : 'MANUAL_POLYGON';
    if (gType !== 'Point' && gType !== 'Polygon' && gType !== 'MultiPolygon') {
      return { ok: false, error: 'geometry must be Point, Polygon, or MultiPolygon' };
    }
    const check = validateBuildingGeometryForMethod(method, raw.geometry);
    if (!check.valid) {
      return { ok: false, error: check.error ?? 'Invalid geometry' };
    }
    patch.geometry = stripBuildingGeometryTo2D(raw.geometry as BuildingGeometry);
  }

  if ('profile' in raw) {
    if (raw.profile === null) {
      patch.profile = null;
    } else if (typeof raw.profile === 'object') {
      const rp = raw.profile as Record<string, unknown>;
      const status =
        typeof rp.operationalStatus === 'string' &&
        OPERATIONAL_STATUSES.includes(rp.operationalStatus as OperationalStatus)
          ? (rp.operationalStatus as OperationalStatus)
          : 'UNKNOWN';
      const cleaned: MarkerExportProfileDto = {
        categorySubtype: cleanOptionalText(rp.categorySubtype, 80),
        operationalStatus: status,
        operatingHours: cleanOptionalText(rp.operatingHours, 120),
        shortDescription: cleanOptionalText(rp.shortDescription, 300),
      };
      patch.profile = cleaned;
    } else {
      return { ok: false, error: 'profile must be an object or null' };
    }
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'Proposal patch must contain at least one change' };
  }

  return { ok: true, patch };
}

@Injectable()
export class ContributionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly housesService: HousesService,
    private readonly sharingPolicyService: SharingPolicyService,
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

  async submitProposal(
    workspaceId: string,
    buildingId: string,
    authorUserId: string,
    role: WorkspaceRole,
    dto: SubmitProposalDto,
    traceId: string,
  ): Promise<ContributionProposalDto> {
    const canSeeBuilding = await this.sharingPolicyService.isRecordGranted(
      workspaceId,
      role,
      'BUILDING_GEOMETRY',
      'BUILDING',
      buildingId,
    );
    if (!canSeeBuilding) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Bangunan tidak ditemukan',
        en: 'Building not found',
      });
    }

    const sanitized = sanitizeProposalPatch(dto.patch);
    if (!sanitized.ok) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-PROPOSAL-INVALID', {
        id: 'Usulan perubahan tidak valid',
        en: sanitized.error,
      });
    }

    const summary = dto.summary !== undefined ? dto.summary?.trim() || null : null;

    return this.dataSource.transaction(async (manager) => {
      const buildingRows = await manager.query<Array<{ id: string; version: number }>>(
        `
          SELECT id, version
          FROM buildings
          WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
        `,
        [workspaceId, buildingId],
      );
      const building = buildingRows[0];
      if (!building) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }
      if (building.version !== dto.baseVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-PROPOSAL-STALE', {
          id: 'Versi bangunan sudah berubah. Muat ulang sebelum mengirim usulan.',
          en: 'Building version changed. Refresh before submitting your proposal.',
        });
      }

      const proposalId = randomUUID();
      await manager.query(
        `
          INSERT INTO contribution_proposals (
            id, workspace_id, building_id, base_version, author_user_id,
            patch_json, summary, status
          )
          VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, 'PENDING')
        `,
        [
          proposalId,
          workspaceId,
          buildingId,
          dto.baseVersion,
          authorUserId,
          JSON.stringify(sanitized.patch),
          summary,
        ],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId: authorUserId,
        action: 'proposal.submitted',
        objectId: proposalId,
        traceId,
      });

      const outRows = await manager.query<ProposalRow[]>(
        `
          SELECT p.*, u.display_name AS author_display_name
          FROM contribution_proposals p
          INNER JOIN users u ON u.id = p.author_user_id
          WHERE p.id = $1
        `,
        [proposalId],
      );
      return toProposalDto(outRows[0]!);
    });
  }

  async listProposals(
    workspaceId: string,
    actorUserId: string,
    role: WorkspaceRole,
    statusFilter?: ContributionProposalStatus,
  ): Promise<ContributionProposalDto[]> {
    const isModerator = role === 'OWNER' || role === 'ADMIN';
    const params: unknown[] = [workspaceId];
    const conditions = ['p.workspace_id = $1'];

    if (!isModerator) {
      params.push(actorUserId);
      conditions.push(`p.author_user_id = $${params.length}`);
    }
    if (statusFilter) {
      params.push(statusFilter);
      conditions.push(`p.status = $${params.length}`);
    }

    const rows = await this.dataSource.query<ProposalRow[]>(
      `
        SELECT p.*, u.display_name AS author_display_name
        FROM contribution_proposals p
        INNER JOIN users u ON u.id = p.author_user_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY
          CASE WHEN p.status = 'PENDING' THEN 0 ELSE 1 END,
          p.created_at DESC
        LIMIT 100
      `,
      params,
    );
    return rows.map(toProposalDto);
  }

  /**
   * BR-15: Atomic, idempotent approval with optimistic concurrency check against base_version.
   * Commits STALE status cleanly when building version has moved ahead.
   */
  async approveProposal(
    workspaceId: string,
    proposalId: string,
    reviewerUserId: string,
    traceId: string,
  ): Promise<ContributionProposalDto> {
    const outcome = await this.dataSource.transaction(
      async (manager): Promise<{ stale: boolean; dto?: ContributionProposalDto }> => {
        const lockedProposals = await manager.query<
          Array<{
            id: string;
            building_id: string;
            base_version: number;
            patch_json: ContributionProposalPatchDto;
            status: ContributionProposalStatus;
          }>
        >(
          `
            SELECT id, building_id, base_version, patch_json, status
            FROM contribution_proposals
            WHERE workspace_id = $1 AND id = $2
            FOR UPDATE
          `,
          [workspaceId, proposalId],
        );
        const proposal = lockedProposals[0];
        if (!proposal) {
          throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
            id: 'Usulan perubahan tidak ditemukan',
            en: 'Proposal not found',
          });
        }
        if (proposal.status !== 'PENDING') {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-PROPOSAL-ALREADY-PROCESSED', {
            id: 'Usulan sudah diproses sebelumnya',
            en: 'Proposal was already processed',
          });
        }

        const buildingRows = await manager.query<
          Array<{
            id: string;
            version: number;
            label: string | null;
            classification: BuildingClassification;
            mapping_method: 'PROVIDER' | 'MANUAL_POLYGON' | 'MANUAL_MARKER';
            geometry_geojson: string;
          }>
        >(
          `
            SELECT id, version, label, classification, mapping_method,
                   ST_AsGeoJSON(geometry) AS geometry_geojson
            FROM buildings
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
            FOR UPDATE
          `,
          [workspaceId, proposal.building_id],
        );
        const building = buildingRows[0];
        if (!building) {
          throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
            id: 'Bangunan target sudah tidak aktif',
            en: 'Target building is no longer active',
          });
        }

        if (building.version !== proposal.base_version) {
          await manager.query(
            `
              UPDATE contribution_proposals
              SET status = 'STALE', reviewed_by_user_id = $1, reviewed_at = now(), updated_at = now()
              WHERE id = $2
            `,
            [reviewerUserId, proposalId],
          );
          return { stale: true };
        }

        const patch = proposal.patch_json;
        const nextLabel = 'label' in patch ? (patch.label ?? null) : building.label;
        const nextClassification = patch.classification ?? building.classification;
        let nextMethod = building.mapping_method;
        let nextGeomJson = building.geometry_geojson;

        // Block reclassifying away from RESIDENTIAL when active households exist.
        if (
          building.classification === 'RESIDENTIAL' &&
          nextClassification !== 'RESIDENTIAL'
        ) {
          const activeHouseholds = await manager.query<Array<{ exists: boolean }>>(
            `
              SELECT EXISTS (
                SELECT 1
                FROM houses h
                INNER JOIN house_holdings hh
                  ON hh.workspace_id = h.workspace_id
                 AND hh.house_id = h.id
                 AND hh.end_on IS NULL
                WHERE h.workspace_id = $1
                  AND h.building_id = $2
                  AND h.archived_at IS NULL
              ) AS exists
            `,
            [workspaceId, building.id],
          );
          if (activeHouseholds[0]?.exists) {
            throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-ACTIVE-OCCUPANCY-EXISTS', {
              id: 'Tidak dapat mengubah klasifikasi karena masih ada keluarga aktif',
              en: 'Cannot reclassify building while active households exist',
            });
          }
        }

        if (patch.geometry) {
          const gJson = JSON.stringify(stripBuildingGeometryTo2D(patch.geometry));
          const checkRows = await manager.query<
            Array<{ is_valid: boolean; is_empty: boolean; out_json: string }>
          >(
            `
              WITH parsed AS (
                SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::text), 4326) AS geom
              )
              SELECT ST_IsValid(geom) AS is_valid, ST_IsEmpty(geom) AS is_empty, ST_AsGeoJSON(geom) AS out_json
              FROM parsed
            `,
            [gJson],
          );
          const check = checkRows[0];
          if (!check || !check.is_valid || check.is_empty) {
            throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-GEOMETRY', {
              id: 'Geometri pada usulan tidak valid',
              en: 'Proposed geometry is invalid',
            });
          }
          nextGeomJson = check.out_json;
          nextMethod = patch.geometry.type === 'Point' ? 'MANUAL_MARKER' : 'MANUAL_POLYGON';
        }

        await manager.query(
          `
            UPDATE buildings
            SET label = $1,
                classification = $2,
                mapping_method = $3,
                geometry = ST_SetSRID(ST_GeomFromGeoJSON($4::text), 4326),
                state = 'REGISTERED',
                version = version + 1,
                updated_at = now()
            WHERE workspace_id = $5 AND id = $6
          `,
          [nextLabel, nextClassification, nextMethod, nextGeomJson, workspaceId, building.id],
        );

        if (nextClassification === 'RESIDENTIAL') {
          await this.housesService.ensureActiveHouseForBuilding(
            manager,
            workspaceId,
            building.id,
            nextLabel,
          );
        } else if (patch.profile && nextClassification !== 'UNKNOWN') {
          await manager.query(
            `
              INSERT INTO building_profiles (
                id, workspace_id, building_id, category_subtype, operational_status,
                operating_hours, contact_label, short_description, version
              )
              VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, 1)
              ON CONFLICT (workspace_id, building_id)
              DO UPDATE SET
                category_subtype = EXCLUDED.category_subtype,
                operational_status = EXCLUDED.operational_status,
                operating_hours = EXCLUDED.operating_hours,
                short_description = EXCLUDED.short_description,
                version = building_profiles.version + 1,
                archived_at = NULL,
                updated_at = now()
            `,
            [
              randomUUID(),
              workspaceId,
              building.id,
              patch.profile.categorySubtype,
              patch.profile.operationalStatus,
              patch.profile.operatingHours,
              patch.profile.shortDescription,
            ],
          );
        }

        await manager.query(
          `
            UPDATE contribution_proposals
            SET status = 'APPROVED', reviewed_by_user_id = $1, reviewed_at = now(), updated_at = now()
            WHERE id = $2
          `,
          [reviewerUserId, proposalId],
        );

        await this.recordAudit(manager, {
          workspaceId,
          actorUserId: reviewerUserId,
          action: 'proposal.approved',
          objectId: proposalId,
          traceId,
        });

        const outRows = await manager.query<ProposalRow[]>(
          `
            SELECT p.*, u.display_name AS author_display_name
            FROM contribution_proposals p
            INNER JOIN users u ON u.id = p.author_user_id
            WHERE p.id = $1
          `,
          [proposalId],
        );
        return { stale: false, dto: toProposalDto(outRows[0]!) };
      },
    );

    if (outcome.stale) {
      throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-PROPOSAL-STALE', {
        id: 'Usulan sudah kedaluwarsa karena bangunan diperbarui. Ajukan ulang usulan baru.',
        en: 'Proposal is stale because the building was updated. Please resubmit.',
      });
    }

    return outcome.dto!;
  }

  async rejectProposal(
    workspaceId: string,
    proposalId: string,
    reviewerUserId: string,
    dto: RejectProposalDto,
    traceId: string,
  ): Promise<ContributionProposalDto> {
    const reason = dto.reason !== undefined ? dto.reason?.trim() || null : null;

    return this.dataSource.transaction(async (manager) => {
      const locked = await manager.query<Array<{ id: string; status: ContributionProposalStatus }>>(
        `
          SELECT id, status
          FROM contribution_proposals
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [workspaceId, proposalId],
      );
      const proposal = locked[0];
      if (!proposal) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Usulan perubahan tidak ditemukan',
          en: 'Proposal not found',
        });
      }
      if (proposal.status !== 'PENDING') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-PROPOSAL-ALREADY-PROCESSED', {
          id: 'Usulan sudah diproses sebelumnya',
          en: 'Proposal was already processed',
        });
      }

      await manager.query(
        `
          UPDATE contribution_proposals
          SET status = 'REJECTED',
              moderation_reason = $1,
              reviewed_by_user_id = $2,
              reviewed_at = now(),
              updated_at = now()
          WHERE id = $3
        `,
        [reason, reviewerUserId, proposalId],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId: reviewerUserId,
        action: 'proposal.rejected',
        objectId: proposalId,
        traceId,
      });

      const outRows = await manager.query<ProposalRow[]>(
        `
          SELECT p.*, u.display_name AS author_display_name
          FROM contribution_proposals p
          INNER JOIN users u ON u.id = p.author_user_id
          WHERE p.id = $1
        `,
        [proposalId],
      );
      return toProposalDto(outRows[0]!);
    });
  }
}
