import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  CommunityDiscoveryItemDto,
  CommunityJoinRequestDto,
  CommunityJoinRequestStatus,
  CommunitySettingsDto,
  WorkspaceVisibility,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { extractPgErrorCode } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import type { ApproveJoinRequestDto, UpdateCommunitySettingsDto } from './community.dto';

interface DiscoveryRow {
  id: string;
  name: string;
  region_label: string | null;
  member_count: string;
  request_status: CommunityJoinRequestStatus | null;
}

interface JoinRequestRow {
  id: string;
  workspace_id: string;
  requester_user_id: string;
  requester_display_name: string;
  message: string | null;
  status: CommunityJoinRequestStatus;
  reviewed_by_user_id: string | null;
  reviewed_at: Date | null;
  created_at: Date;
}

function toJoinRequestDto(row: JoinRequestRow): CommunityJoinRequestDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    requesterUserId: row.requester_user_id,
    requesterDisplayName: row.requester_display_name,
    message: row.message,
    status: row.status,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

@Injectable()
export class CommunityService {
  constructor(private readonly dataSource: DataSource) {}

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

  /**
   * BR-13: Strictly coarse, non-identifying metadata-only community discovery.
   * Never exposes coordinates, precise homes, resident directories, or private records.
   */
  async listDiscoverable(
    actorUserId: string,
    query?: string,
  ): Promise<CommunityDiscoveryItemDto[]> {
    const trimmed = query?.trim() ?? '';
    const params: unknown[] = [actorUserId];
    const conditions = [
      'w.archived_at IS NULL',
      "w.visibility = 'COMMUNITY'",
      'w.discoverable = true',
    ];
    if (trimmed) {
      const escaped = trimmed.replace(/[%_\\]/g, '\\$&');
      params.push(`%${escaped}%`);
      conditions.push(`(w.name ILIKE $${params.length} OR COALESCE(w.region_label, '') ILIKE $${params.length})`);
    }

    const rows = await this.dataSource.query<DiscoveryRow[]>(
      `
        SELECT
          w.id,
          w.name,
          w.region_label,
          COUNT(DISTINCT m.user_id) FILTER (WHERE m.status = 'ACTIVE')::text AS member_count,
          (
            SELECT cjr.status
            FROM community_join_requests cjr
            WHERE cjr.workspace_id = w.id
              AND cjr.requester_user_id = $1
            ORDER BY cjr.created_at DESC
            LIMIT 1
          ) AS request_status
        FROM workspaces w
        LEFT JOIN workspace_members m ON m.workspace_id = w.id
        WHERE ${conditions.join(' AND ')}
        GROUP BY w.id, w.name, w.region_label, w.created_at
        ORDER BY w.created_at DESC
        LIMIT 50
      `,
      params,
    );

    return rows.map((row) => ({
      workspaceId: row.id,
      name: row.name,
      regionLabel: row.region_label,
      memberCount: Number(row.member_count),
      requestStatus: row.request_status ?? 'NONE',
    }));
  }

  async submitJoinRequest(
    actorUserId: string,
    workspaceId: string,
    message: string | null | undefined,
    traceId: string,
  ): Promise<{ id: string; workspaceId: string; status: CommunityJoinRequestStatus }> {
    const trimmedMsg = message?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      const wsRows = await manager.query<Array<{ id: string }>>(
        `
          SELECT id FROM workspaces
          WHERE id = $1
            AND archived_at IS NULL
            AND visibility = 'COMMUNITY'
            AND discoverable = true
        `,
        [workspaceId],
      );
      if (wsRows.length === 0) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Komunitas tidak ditemukan atau tidak menerima pendaftaran',
          en: 'Community not found or not open for join requests',
        });
      }

      const activeMember = await manager.query<Array<{ id: string }>>(
        `
          SELECT id FROM workspace_members
          WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE'
        `,
        [workspaceId, actorUserId],
      );
      if (activeMember.length > 0) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-ALREADY-MEMBER', {
          id: 'Anda sudah menjadi anggota ruang kerja ini',
          en: 'You are already an active member of this workspace',
        });
      }

      const requestId = randomUUID();
      try {
        await manager.query(
          `
            INSERT INTO community_join_requests (
              id, workspace_id, requester_user_id, message, status
            )
            VALUES ($1, $2, $3, $4, 'PENDING')
          `,
          [requestId, workspaceId, actorUserId, trimmedMsg],
        );
      } catch (err) {
        if (extractPgErrorCode(err) === '23505') {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-JOIN-REQUEST-PENDING', {
            id: 'Permintaan bergabung Anda masih menunggu persetujuan',
            en: 'You already have a pending join request',
          });
        }
        throw err;
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'community.join_requested',
        objectId: requestId,
        traceId,
      });

      return { id: requestId, workspaceId, status: 'PENDING' };
    });
  }

  async getSettings(workspaceId: string): Promise<CommunitySettingsDto> {
    const rows = await this.dataSource.query<
      Array<{
        id: string;
        visibility: WorkspaceVisibility;
        discoverable: boolean;
        region_label: string | null;
      }>
    >(
      `
        SELECT id, visibility, discoverable, region_label
        FROM workspaces
        WHERE id = $1 AND archived_at IS NULL
      `,
      [workspaceId],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Ruang kerja tidak ditemukan',
        en: 'Workspace not found',
      });
    }
    return {
      workspaceId: row.id,
      visibility: row.visibility,
      discoverable: row.discoverable,
      regionLabel: row.region_label,
    };
  }

  async updateSettings(
    workspaceId: string,
    actorUserId: string,
    dto: UpdateCommunitySettingsDto,
    traceId: string,
  ): Promise<CommunitySettingsDto> {
    const regionLabel = dto.regionLabel !== undefined ? dto.regionLabel?.trim() || null : null;

    return this.dataSource.transaction(async (manager) => {
      const wsRows = await manager.query<Array<{ visibility: WorkspaceVisibility }>>(
        `SELECT visibility FROM workspaces WHERE id = $1 AND archived_at IS NULL FOR UPDATE`,
        [workspaceId],
      );
      const ws = wsRows[0];
      if (!ws) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Ruang kerja tidak ditemukan',
          en: 'Workspace not found',
        });
      }
      if (dto.discoverable && ws.visibility !== 'COMMUNITY') {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-COMMUNITY-MODE-REQUIRED', {
          id: 'Aktifkan mode Komunitas terlebih dahulu sebelum membuka penemuan komunitas',
          en: 'Enable Community mode before turning on community discovery',
        });
      }

      await manager.query(
        `
          UPDATE workspaces
          SET discoverable = $1, region_label = $2, updated_at = now()
          WHERE id = $3
        `,
        [dto.discoverable, regionLabel, workspaceId],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'community.settings_updated',
        objectId: workspaceId,
        traceId,
      });

      return {
        workspaceId,
        visibility: ws.visibility,
        discoverable: dto.discoverable,
        regionLabel,
      };
    });
  }

  async listJoinRequests(workspaceId: string): Promise<CommunityJoinRequestDto[]> {
    const rows = await this.dataSource.query<JoinRequestRow[]>(
      `
        SELECT
          cjr.id,
          cjr.workspace_id,
          cjr.requester_user_id,
          u.display_name AS requester_display_name,
          cjr.message,
          cjr.status,
          cjr.reviewed_by_user_id,
          cjr.reviewed_at,
          cjr.created_at
        FROM community_join_requests cjr
        INNER JOIN users u ON u.id = cjr.requester_user_id
        WHERE cjr.workspace_id = $1
        ORDER BY
          CASE WHEN cjr.status = 'PENDING' THEN 0 ELSE 1 END,
          cjr.created_at DESC
        LIMIT 100
      `,
      [workspaceId],
    );
    return rows.map(toJoinRequestDto);
  }

  async approveJoinRequest(
    workspaceId: string,
    requestId: string,
    reviewerUserId: string,
    dto: ApproveJoinRequestDto,
    traceId: string,
  ): Promise<CommunityJoinRequestDto> {
    // Least privilege by default: VIEWER unless explicitly approved as EDITOR.
    const assignedRole = dto.role === 'EDITOR' ? 'EDITOR' : 'VIEWER';

    return this.dataSource.transaction(async (manager) => {
      const locked = await manager.query<
        Array<{ id: string; requester_user_id: string; status: CommunityJoinRequestStatus }>
      >(
        `
          SELECT id, requester_user_id, status
          FROM community_join_requests
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [workspaceId, requestId],
      );
      const req = locked[0];
      if (!req) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Permintaan bergabung tidak ditemukan',
          en: 'Join request not found',
        });
      }
      if (req.status !== 'PENDING') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-JOIN-REQUEST-PROCESSED', {
          id: 'Permintaan bergabung sudah diproses sebelumnya',
          en: 'Join request was already processed',
        });
      }

      // Upsert workspace membership safely without promoting OWNER/ADMIN.
      const existingMember = await manager.query<Array<{ id: string; role: string }>>(
        `SELECT id, role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2 FOR UPDATE`,
        [workspaceId, req.requester_user_id],
      );
      if (existingMember.length === 0) {
        await manager.query(
          `
            INSERT INTO workspace_members (id, workspace_id, user_id, role, status)
            VALUES ($1, $2, $3, $4, 'ACTIVE')
          `,
          [randomUUID(), workspaceId, req.requester_user_id, assignedRole],
        );
      } else if (existingMember[0]!.role !== 'OWNER' && existingMember[0]!.role !== 'ADMIN') {
        await manager.query(
          `
            UPDATE workspace_members
            SET role = $1, status = 'ACTIVE', updated_at = now()
            WHERE id = $2
          `,
          [assignedRole, existingMember[0]!.id],
        );
      }

      await manager.query(
        `
          UPDATE community_join_requests
          SET status = 'APPROVED', reviewed_by_user_id = $1, reviewed_at = now(), updated_at = now()
          WHERE id = $2
        `,
        [reviewerUserId, requestId],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId: reviewerUserId,
        action: 'community.join_approved',
        objectId: requestId,
        traceId,
      });

      const outRows = await manager.query<JoinRequestRow[]>(
        `
          SELECT
            cjr.id, cjr.workspace_id, cjr.requester_user_id,
            u.display_name AS requester_display_name,
            cjr.message, cjr.status, cjr.reviewed_by_user_id, cjr.reviewed_at, cjr.created_at
          FROM community_join_requests cjr
          INNER JOIN users u ON u.id = cjr.requester_user_id
          WHERE cjr.id = $1
        `,
        [requestId],
      );
      return toJoinRequestDto(outRows[0]!);
    });
  }

  async rejectJoinRequest(
    workspaceId: string,
    requestId: string,
    reviewerUserId: string,
    traceId: string,
  ): Promise<CommunityJoinRequestDto> {
    return this.dataSource.transaction(async (manager) => {
      const locked = await manager.query<Array<{ id: string; status: CommunityJoinRequestStatus }>>(
        `
          SELECT id, status
          FROM community_join_requests
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [workspaceId, requestId],
      );
      const req = locked[0];
      if (!req) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Permintaan bergabung tidak ditemukan',
          en: 'Join request not found',
        });
      }
      if (req.status !== 'PENDING') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-JOIN-REQUEST-PROCESSED', {
          id: 'Permintaan bergabung sudah diproses sebelumnya',
          en: 'Join request was already processed',
        });
      }

      await manager.query(
        `
          UPDATE community_join_requests
          SET status = 'REJECTED', reviewed_by_user_id = $1, reviewed_at = now(), updated_at = now()
          WHERE id = $2
        `,
        [reviewerUserId, requestId],
      );

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId: reviewerUserId,
        action: 'community.join_rejected',
        objectId: requestId,
        traceId,
      });

      const outRows = await manager.query<JoinRequestRow[]>(
        `
          SELECT
            cjr.id, cjr.workspace_id, cjr.requester_user_id,
            u.display_name AS requester_display_name,
            cjr.message, cjr.status, cjr.reviewed_by_user_id, cjr.reviewed_at, cjr.created_at
          FROM community_join_requests cjr
          INNER JOIN users u ON u.id = cjr.requester_user_id
          WHERE cjr.id = $1
        `,
        [requestId],
      );
      return toJoinRequestDto(outRows[0]!);
    });
  }
}
