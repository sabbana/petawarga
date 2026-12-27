import { HttpStatus, Injectable } from '@nestjs/common';
import {
  SHARING_CATEGORIES,
  type SharingCategory,
  type SharingGrantDto,
  type SharingRecordType,
  type WorkspaceRole,
  type WorkspaceSharingPolicyDto,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import type { WorkspaceAccessContext } from '../../common/auth/decorators';
import { extractReturningRows } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  type CreateSharingGrantDto,
  RECORD_TYPE_FOR_CATEGORY,
  type UpdateSharingPolicyDto,
} from './sharing-policy.dto';

export interface AccessFilter {
  unrestricted: boolean;
  allowedCategories: Set<SharingCategory>;
}

interface PolicyRow {
  workspace_id: string;
  allowed_categories: SharingCategory[];
  version: number;
  updated_at: Date;
}

interface GrantRow {
  id: string;
  workspace_id: string;
  record_type: SharingRecordType;
  record_id: string;
  category: SharingCategory;
  authorization_basis: string;
  granted_by_user_id: string;
  granted_at: Date;
  revoked_at: Date | null;
}

function toGrantDto(row: GrantRow): SharingGrantDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    recordType: row.record_type,
    recordId: row.record_id,
    category: row.category,
    authorizationBasis: row.authorization_basis,
    grantedByUserId: row.granted_by_user_id,
    grantedAt: new Date(row.granted_at).toISOString(),
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
  };
}

/**
 * Generates a correlated SQL EXISTS predicate verifying an active (non-revoked)
 * per-record consent grant exists for the given record in the same workspace.
 */
export function grantedRecordExistsSql(
  workspaceParam: string,
  category: SharingCategory,
  recordType: SharingRecordType,
  recordIdExpr: string,
): string {
  return `EXISTS (
    SELECT 1 FROM sharing_grants sg
    WHERE sg.workspace_id = ${workspaceParam}
      AND sg.category = '${category}'
      AND sg.record_type = '${recordType}'
      AND sg.record_id = ${recordIdExpr}
      AND sg.revoked_at IS NULL
  )`;
}

@Injectable()
export class SharingPolicyService {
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
   * Returns policy for a workspace. Missing row means DEFAULT DENY (`allowedCategories: []`, `version: 0`).
   */
  async getPolicy(workspaceId: string): Promise<WorkspaceSharingPolicyDto> {
    const rows = await this.dataSource.query<PolicyRow[]>(
      `
        SELECT workspace_id, allowed_categories, version, updated_at
        FROM workspace_sharing_policies
        WHERE workspace_id = $1
      `,
      [workspaceId],
    );
    const row = rows[0];
    if (!row) {
      return {
        workspaceId,
        allowedCategories: [],
        version: 0,
        updatedAt: null,
      };
    }
    return {
      workspaceId: row.workspace_id,
      allowedCategories: row.allowed_categories,
      version: row.version,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  /**
   * Resolves effective access filter for an actor's role in a workspace.
   * OWNER is unrestricted on workspace-shared objects (still restricted on other users' private notes/recognition).
   * Non-owners default-deny every category unless explicitly allowed by policy.
   */
  async resolveAccessFilter(workspaceId: string, role?: WorkspaceRole): Promise<AccessFilter> {
    if (!role || role === 'OWNER') {
      return {
        unrestricted: true,
        allowedCategories: new Set(SHARING_CATEGORIES),
      };
    }
    const policy = await this.getPolicy(workspaceId);
    return {
      unrestricted: false,
      allowedCategories: new Set(policy.allowedCategories),
    };
  }

  async isRecordGranted(
    workspaceId: string,
    role: WorkspaceRole | undefined,
    category: SharingCategory,
    recordType: SharingRecordType,
    recordId: string,
  ): Promise<boolean> {
    const filter = await this.resolveAccessFilter(workspaceId, role);
    if (filter.unrestricted) return true;
    if (!filter.allowedCategories.has(category)) return false;

    const rows = await this.dataSource.query<Array<{ id: string }>>(
      `
        SELECT id
        FROM sharing_grants
        WHERE workspace_id = $1
          AND category = $2
          AND record_type = $3
          AND record_id = $4
          AND revoked_at IS NULL
        LIMIT 1
      `,
      [workspaceId, category, recordType, recordId],
    );
    return Boolean(rows[0]);
  }

  async updatePolicy(
    access: WorkspaceAccessContext,
    actorUserId: string,
    expectedVersion: number | undefined,
    dto: UpdateSharingPolicyDto,
    traceId: string,
  ): Promise<WorkspaceSharingPolicyDto> {
    const categories = Array.from(new Set(dto.allowedCategories));

    return this.dataSource.transaction(async (manager) => {
      const existingRows = await manager.query<PolicyRow[]>(
        `
          SELECT workspace_id, allowed_categories, version, updated_at
          FROM workspace_sharing_policies
          WHERE workspace_id = $1
          FOR UPDATE
        `,
        [access.workspaceId],
      );
      const existing = existingRows[0];

      let saved: PolicyRow | undefined;
      if (!existing) {
        if (expectedVersion !== undefined && expectedVersion !== 0) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
            id: 'Versi kebijakan berbagi sudah berubah, muat ulang',
            en: 'Sharing policy version conflict',
          });
        }
        const inserted = await manager.query<PolicyRow[]>(
          `
            INSERT INTO workspace_sharing_policies (
              workspace_id, allowed_categories, version, changed_by_user_id, updated_at
            )
            VALUES ($1, $2::text[], 1, $3, now())
            RETURNING workspace_id, allowed_categories, version, updated_at
          `,
          [access.workspaceId, categories, actorUserId],
        );
        saved = inserted[0];
      } else {
        if (expectedVersion !== undefined && existing.version !== expectedVersion) {
          throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
            id: 'Versi kebijakan berbagi sudah berubah, muat ulang',
            en: 'Sharing policy version conflict',
          });
        }
        const rawUpdated = await manager.query(
          `
            UPDATE workspace_sharing_policies
            SET allowed_categories = $2::text[],
                version = version + 1,
                changed_by_user_id = $3,
                updated_at = now()
            WHERE workspace_id = $1
            RETURNING workspace_id, allowed_categories, version, updated_at
          `,
          [access.workspaceId, categories, actorUserId],
        );
        saved = extractReturningRows<PolicyRow>(rawUpdated)[0];
      }

      if (!saved) {
        throw new Error('Sharing policy upsert returned no row');
      }

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'sharing.policy.updated',
        objectId: access.workspaceId,
        traceId,
      });

      return {
        workspaceId: saved.workspace_id,
        allowedCategories: saved.allowed_categories,
        version: saved.version,
        updatedAt: new Date(saved.updated_at).toISOString(),
      };
    });
  }

  private async assertRecordExistsInWorkspace(
    manager: EntityManager,
    workspaceId: string,
    recordType: SharingRecordType,
    recordId: string,
  ): Promise<void> {
    let sql: string;
    switch (recordType) {
      case 'BUILDING':
        sql = `SELECT id FROM buildings WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`;
        break;
      case 'HOUSE':
        sql = `SELECT id FROM houses WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`;
        break;
      case 'HOUSEHOLD':
        sql = `SELECT id FROM households WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`;
        break;
      case 'FAMILY_MEMBER':
        sql = `SELECT id FROM family_members WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`;
        break;
      case 'PHOTO':
        sql = `SELECT id FROM house_photos WHERE workspace_id = $1 AND id = $2`;
        break;
    }
    const rows = await manager.query<Array<{ id: string }>>(sql, [workspaceId, recordId]);
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Data tidak ditemukan di ruang kerja ini',
        en: 'Record not found in workspace',
      });
    }
  }

  async listGrants(workspaceId: string, recordId?: string): Promise<SharingGrantDto[]> {
    const params: unknown[] = [workspaceId];
    let recordClause = '';
    if (recordId) {
      params.push(recordId);
      recordClause = `AND record_id = $2`;
    }
    const rows = await this.dataSource.query<GrantRow[]>(
      `
        SELECT id, workspace_id, record_type, record_id, category, authorization_basis,
               granted_by_user_id, granted_at, revoked_at
        FROM sharing_grants
        WHERE workspace_id = $1
          ${recordClause}
        ORDER BY granted_at DESC
        LIMIT 200
      `,
      params,
    );
    return rows.map(toGrantDto);
  }

  async grantConsent(
    access: WorkspaceAccessContext,
    actorUserId: string,
    dto: CreateSharingGrantDto,
    traceId: string,
  ): Promise<SharingGrantDto> {
    if (RECORD_TYPE_FOR_CATEGORY[dto.category] !== dto.recordType) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-GRANT-TYPE-MISMATCH', {
        id: 'Pasangan jenis data dan kategori berbagi tidak sesuai',
        en: 'Record type does not match sharing category',
      });
    }
    const basis = dto.authorizationBasis.trim();
    if (basis.length < 3) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-GRANT-BASIS-REQUIRED', {
        id: 'Dasar persetujuan wajib diisi',
        en: 'Authorization basis is required',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      await this.assertRecordExistsInWorkspace(
        manager,
        access.workspaceId,
        dto.recordType,
        dto.recordId,
      );

      const existing = await manager.query<GrantRow[]>(
        `
          SELECT id, workspace_id, record_type, record_id, category, authorization_basis,
                 granted_by_user_id, granted_at, revoked_at
          FROM sharing_grants
          WHERE workspace_id = $1
            AND record_type = $2
            AND record_id = $3
            AND category = $4
            AND revoked_at IS NULL
        `,
        [access.workspaceId, dto.recordType, dto.recordId, dto.category],
      );
      if (existing[0]) {
        return toGrantDto(existing[0]);
      }

      const grantId = randomUUID();
      const rows = await manager.query<GrantRow[]>(
        `
          INSERT INTO sharing_grants (
            id, workspace_id, record_type, record_id, category,
            authorization_basis, granted_by_user_id
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, workspace_id, record_type, record_id, category, authorization_basis,
                    granted_by_user_id, granted_at, revoked_at
        `,
        [
          grantId,
          access.workspaceId,
          dto.recordType,
          dto.recordId,
          dto.category,
          basis,
          actorUserId,
        ],
      );
      const created = rows[0];
      if (!created) {
        throw new Error('Sharing grant insert returned no row');
      }

      // Never store authorizationBasis text inside audit_events (no consent payload in logs).
      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'sharing.grant.created',
        objectId: dto.recordId,
        traceId,
      });

      return toGrantDto(created);
    });
  }

  async revokeConsent(
    access: WorkspaceAccessContext,
    actorUserId: string,
    grantId: string,
    traceId: string,
  ): Promise<SharingGrantDto> {
    return this.dataSource.transaction(async (manager) => {
      const existingRows = await manager.query<GrantRow[]>(
        `
          SELECT id, workspace_id, record_type, record_id, category, authorization_basis,
                 granted_by_user_id, granted_at, revoked_at
          FROM sharing_grants
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [access.workspaceId, grantId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-GRANT-NOT-FOUND', {
          id: 'Persetujuan berbagi tidak ditemukan',
          en: 'Sharing grant not found',
        });
      }

      const rawUpdated = await manager.query(
        `
          UPDATE sharing_grants
          SET revoked_at = COALESCE(revoked_at, now()),
              revoked_by_user_id = COALESCE(revoked_by_user_id, $3)
          WHERE workspace_id = $1 AND id = $2
          RETURNING id, workspace_id, record_type, record_id, category, authorization_basis,
                    granted_by_user_id, granted_at, revoked_at
        `,
        [access.workspaceId, grantId, actorUserId],
      );
      const updated = extractReturningRows<GrantRow>(rawUpdated)[0] ?? existing;

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'sharing.grant.revoked',
        objectId: existing.record_id,
        traceId,
      });

      return toGrantDto(updated);
    });
  }
}
