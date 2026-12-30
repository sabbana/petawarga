import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  type AcceptInvitationResponseDto,
  type AuditEventDto,
  type CreateInvitationResponseDto,
  INVITATION_DEFAULT_TTL_HOURS,
  type InvitableWorkspaceRole,
  type InvitationStatus,
  type WorkspaceDto,
  type WorkspaceInvitationDto,
  type WorkspaceMemberDto,
  type WorkspaceRole,
} from '@petawarga/contracts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, type EntityManager, IsNull, Repository } from 'typeorm';
import type { WorkspaceAccessContext } from '../../common/auth/decorators';
import { extractReturningRows } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import { MailService } from '../mail/mail.service';
import { WorkspaceMemberEntity } from './entities/workspace-member.entity';
import { WorkspaceEntity } from './entities/workspace.entity';
import type {
  CreateInvitationDto,
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
} from './workspace.dto';

function toWorkspaceDto(
  workspace: WorkspaceEntity,
  role: WorkspaceMemberEntity['role'],
): WorkspaceDto {
  return {
    id: workspace.id,
    name: workspace.name,
    visibility: workspace.visibility,
    role,
    version: workspace.version,
    createdAt: workspace.createdAt.toISOString(),
    updatedAt: workspace.updatedAt.toISOString(),
  };
}

export function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

interface InvitationRow {
  id: string;
  workspace_id: string;
  role: InvitableWorkspaceRole;
  invitee_email_normalized: string | null;
  expires_at: Date;
  used_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
}

function resolveInvitationStatus(row: InvitationRow): InvitationStatus {
  if (row.used_at) return 'ACCEPTED';
  if (row.revoked_at) return 'REVOKED';
  if (new Date(row.expires_at).getTime() <= Date.now()) return 'EXPIRED';
  return 'PENDING';
}

function toInvitationDto(row: InvitationRow): WorkspaceInvitationDto {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    role: row.role,
    inviteeEmail: row.invitee_email_normalized,
    status: resolveInvitationStatus(row),
    expiresAt: new Date(row.expires_at).toISOString(),
    usedAt: row.used_at ? new Date(row.used_at).toISOString() : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

interface MemberRow {
  id: string;
  user_id: string;
  display_name: string;
  role: WorkspaceRole;
  status: 'ACTIVE' | 'REVOKED';
  created_at: Date;
  updated_at: Date;
}

interface AuditRow {
  id: string;
  workspace_id: string;
  actor_user_id: string | null;
  action: string;
  object_id: string | null;
  trace_id: string;
  outcome: 'ok' | 'denied' | 'error';
  created_at: Date;
}

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(WorkspaceEntity) private readonly workspacesRepo: Repository<WorkspaceEntity>,
    @InjectRepository(WorkspaceMemberEntity)
    private readonly membersRepo: Repository<WorkspaceMemberEntity>,
    private readonly mailService: MailService,
  ) {}

  private async recordAudit(
    manager: EntityManager,
    input: {
      workspaceId: string;
      actorUserId: string | null;
      action: string;
      objectId?: string | null;
      traceId: string;
      outcome: 'ok' | 'denied' | 'error';
    },
  ): Promise<void> {
    await manager.query(
      `
        INSERT INTO audit_events (id, workspace_id, actor_user_id, action, object_id, trace_id, outcome)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        randomUUID(),
        input.workspaceId,
        input.actorUserId,
        input.action,
        input.objectId ?? null,
        input.traceId,
        input.outcome,
      ],
    );
  }

  async resolveAuthorizedAccess(
    workspaceId: string,
    actorUserId: string,
  ): Promise<WorkspaceAccessContext | null> {
    // Single-query JOIN cuts per-request tenant guard DB round-trips in half (2 -> 1).
    const rows = await this.dataSource.query<
      Array<{
        id: string;
        visibility: WorkspaceEntity['visibility'];
        role: WorkspaceRole;
      }>
    >(
      `
        SELECT w.id, w.visibility, m.role
        FROM workspaces w
        INNER JOIN workspace_members m
          ON m.workspace_id = w.id
         AND m.user_id = $2
         AND m.status = 'ACTIVE'
        WHERE w.id = $1
          AND w.archived_at IS NULL
        LIMIT 1
      `,
      [workspaceId, actorUserId],
    );
    const row = rows[0];
    if (!row) {
      return null;
    }

    // BR-13 & BR-14: PRIVATE allows OWNER only; SHARED and COMMUNITY allow active members (default-deny sharing policy applies).
    if (row.visibility === 'PRIVATE' && row.role !== 'OWNER') {
      return null;
    }

    return {
      workspaceId: row.id,
      role: row.role,
      visibility: row.visibility,
    };
  }

  async listForActor(actorUserId: string): Promise<WorkspaceDto[]> {
    const rows = await this.dataSource.query<
      Array<{
        id: string;
        name: string;
        visibility: WorkspaceEntity['visibility'];
        role: WorkspaceRole;
        version: number;
        pending_incident_count: number;
        created_at: Date;
        updated_at: Date;
      }>
    >(
      `
        SELECT
          w.id,
          w.name,
          w.visibility,
          m.role,
          w.version,
          CASE
            WHEN m.role IN ('OWNER', 'ADMIN') THEN COALESCE(
              (
                SELECT COUNT(*)::int
                FROM incident_reports ir
                WHERE ir.workspace_id = w.id
                  AND ir.status = 'REPORTED'
                  AND ir.archived_at IS NULL
                  AND ir.expires_at > now()
              ),
              0
            )
            ELSE 0
          END AS pending_incident_count,
          w.created_at,
          w.updated_at
        FROM workspaces w
        INNER JOIN workspace_members m
          ON m.workspace_id = w.id
         AND m.user_id = $1
         AND m.status = 'ACTIVE'
        WHERE w.archived_at IS NULL
          AND (
            (w.visibility = 'PRIVATE' AND m.role = 'OWNER')
            OR w.visibility IN ('SHARED', 'COMMUNITY')
          )
        ORDER BY w.created_at DESC
      `,
      [actorUserId],
    );

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      visibility: row.visibility,
      role: row.role,
      version: row.version,
      pendingIncidentCount: Number(row.pending_incident_count ?? 0),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    }));
  }

  async createPrivate(actorUserId: string, dto: CreateWorkspaceDto): Promise<WorkspaceDto> {
    const name = dto.name.trim();
    if (name.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-WORKSPACE-NAME-INVALID', {
        id: 'Nama workspace wajib diisi',
        en: 'Workspace name is required',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const workspaceId = randomUUID();
      const workspace = manager.create(WorkspaceEntity, {
        id: workspaceId,
        name,
        ownerUserId: actorUserId,
        visibility: 'PRIVATE',
        version: 1,
        archivedAt: null,
      });
      await manager.save(WorkspaceEntity, workspace);

      const member = manager.create(WorkspaceMemberEntity, {
        id: randomUUID(),
        workspaceId,
        userId: actorUserId,
        role: 'OWNER',
        status: 'ACTIVE',
      });
      await manager.save(WorkspaceMemberEntity, member);

      return toWorkspaceDto(workspace, 'OWNER');
    });
  }

  async getAuthorized(access: WorkspaceAccessContext): Promise<WorkspaceDto> {
    const workspace = await this.workspacesRepo.findOne({
      where: {
        id: access.workspaceId,
        archivedAt: IsNull(),
      },
    });
    if (!workspace) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Workspace tidak ditemukan',
        en: 'Workspace not found',
      });
    }
    return toWorkspaceDto(workspace, access.role);
  }

  async updateAuthorized(
    access: WorkspaceAccessContext,
    actorUserId: string,
    expectedVersion: number,
    dto: UpdateWorkspaceDto,
    traceId: string,
  ): Promise<WorkspaceDto> {
    if (access.role !== 'OWNER') {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
        id: 'Hanya pemilik workspace yang dapat mengubah pengaturan ini',
        en: 'Only the workspace owner can update workspace settings',
      });
    }

    // BR-13: COMMUNITY mode keeps discoverable=false by default and enforces default-deny sharing policy.

    const nextName = dto.name !== undefined ? dto.name.trim() : undefined;
    if (nextName !== undefined && nextName.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-WORKSPACE-NAME-INVALID', {
        id: 'Nama workspace wajib diisi',
        en: 'Workspace name is required',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<
        Array<{
          id: string;
          name: string;
          visibility: WorkspaceEntity['visibility'];
          version: number;
          created_at: Date;
          updated_at: Date;
        }>
      >(
        `
          SELECT id, name, visibility, version, created_at, updated_at
          FROM workspaces
          WHERE id = $1 AND archived_at IS NULL
          FOR UPDATE
        `,
        [access.workspaceId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Workspace tidak ditemukan',
          en: 'Workspace not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi workspace sudah berubah, muat ulang',
          en: 'Workspace version conflict, please refresh',
        });
      }

      const targetName = nextName ?? current.name;
      const targetVisibility = dto.visibility ?? current.visibility;
      const changed = targetName !== current.name || targetVisibility !== current.visibility;
      if (!changed) {
        return {
          id: current.id,
          name: current.name,
          visibility: current.visibility,
          role: access.role,
          version: current.version,
          createdAt: new Date(current.created_at).toISOString(),
          updatedAt: new Date(current.updated_at).toISOString(),
        };
      }

      const rawUpdated = await manager.query(
        `
          UPDATE workspaces
          SET name = $1, visibility = $2, version = version + 1, updated_at = now()
          WHERE id = $3 AND version = $4 AND archived_at IS NULL
          RETURNING id, name, visibility, version, created_at, updated_at
        `,
        [targetName, targetVisibility, access.workspaceId, expectedVersion],
      );
      const updated = extractReturningRows<{
        id: string;
        name: string;
        visibility: WorkspaceEntity['visibility'];
        version: number;
        created_at: Date;
        updated_at: Date;
      }>(rawUpdated)[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi workspace sudah berubah, muat ulang',
          en: 'Workspace version conflict, please refresh',
        });
      }

      // BR-14: downgrade to PRIVATE immediately revokes ALL non-owner memberships, pending invitations,
      // pending community join requests, and disables discovery. Never auto-restores later.
      if (
        (current.visibility === 'SHARED' || current.visibility === 'COMMUNITY') &&
        targetVisibility === 'PRIVATE'
      ) {
        await manager.query(
          `
            UPDATE workspaces
            SET discoverable = false
            WHERE id = $1
          `,
          [access.workspaceId],
        );
        await manager.query(
          `
            UPDATE workspace_members
            SET status = 'REVOKED', updated_at = now()
            WHERE workspace_id = $1
              AND role <> 'OWNER'
              AND status = 'ACTIVE'
          `,
          [access.workspaceId],
        );
        await manager.query(
          `
            UPDATE workspace_invitations
            SET revoked_at = now()
            WHERE workspace_id = $1
              AND used_at IS NULL
              AND revoked_at IS NULL
          `,
          [access.workspaceId],
        );
        await manager.query(
          `
            UPDATE community_join_requests
            SET status = 'CANCELLED', updated_at = now()
            WHERE workspace_id = $1
              AND status = 'PENDING'
          `,
          [access.workspaceId],
        );
        await this.recordAudit(manager, {
          workspaceId: access.workspaceId,
          actorUserId,
          action: 'workspace.visibility.downgraded_to_private',
          objectId: access.workspaceId,
          traceId,
          outcome: 'ok',
        });
      } else if (current.visibility !== targetVisibility) {
        await this.recordAudit(manager, {
          workspaceId: access.workspaceId,
          actorUserId,
          action:
            targetVisibility === 'COMMUNITY'
              ? 'workspace.visibility.changed_to_community'
              : 'workspace.visibility.changed_to_shared',
          objectId: access.workspaceId,
          traceId,
          outcome: 'ok',
        });
      } else {
        await this.recordAudit(manager, {
          workspaceId: access.workspaceId,
          actorUserId,
          action: 'workspace.renamed',
          objectId: access.workspaceId,
          traceId,
          outcome: 'ok',
        });
      }

      return {
        id: updated.id,
        name: updated.name,
        visibility: updated.visibility,
        role: access.role,
        version: updated.version,
        createdAt: new Date(updated.created_at).toISOString(),
        updatedAt: new Date(updated.updated_at).toISOString(),
      };
    });
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDto[]> {
    const rows = await this.dataSource.query<MemberRow[]>(
      `
        SELECT m.id, m.user_id, u.display_name, m.role, m.status, m.created_at, m.updated_at
        FROM workspace_members m
        INNER JOIN users u ON u.id = m.user_id
        WHERE m.workspace_id = $1
        ORDER BY
          CASE m.role WHEN 'OWNER' THEN 1 WHEN 'ADMIN' THEN 2 WHEN 'EDITOR' THEN 3 ELSE 4 END,
          m.created_at ASC
      `,
      [workspaceId],
    );

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    }));
  }

  async updateMemberRole(
    access: WorkspaceAccessContext,
    actorUserId: string,
    memberId: string,
    nextRole: InvitableWorkspaceRole,
    traceId: string,
  ): Promise<WorkspaceMemberDto> {
    if (access.role === 'ADMIN' && nextRole === 'ADMIN') {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
        id: 'Hanya pemilik yang dapat menetapkan peran Admin',
        en: 'Only the workspace owner can assign the Admin role',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const targetRows = await manager.query<Array<MemberRow>>(
        `
          SELECT m.id, m.user_id, u.display_name, m.role, m.status, m.created_at, m.updated_at
          FROM workspace_members m
          INNER JOIN users u ON u.id = m.user_id
          WHERE m.workspace_id = $1 AND m.id = $2
          FOR UPDATE OF m
        `,
        [access.workspaceId, memberId],
      );
      const target = targetRows[0];
      if (!target) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-MEMBER-NOT-FOUND', {
          id: 'Anggota tidak ditemukan',
          en: 'Member not found',
        });
      }
      if (target.role === 'OWNER') {
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-OWNER-IMMUTABLE', {
          id: 'Peran pemilik tidak dapat diubah',
          en: 'Owner role cannot be changed',
        });
      }
      if (access.role === 'ADMIN' && target.role === 'ADMIN') {
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
          id: 'Admin tidak dapat mengubah peran Admin lain',
          en: 'Admin cannot modify another Admin member',
        });
      }
      if (target.status !== 'ACTIVE') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-MEMBER-REVOKED', {
          id: 'Anggota yang dicabut harus diundang ulang dengan tautan baru',
          en: 'Revoked member must be re-invited with a new invitation',
        });
      }

      const rawUpdated = await manager.query(
        `
          UPDATE workspace_members
          SET role = $3, updated_at = now()
          WHERE workspace_id = $1 AND id = $2
          RETURNING updated_at
        `,
        [access.workspaceId, memberId, nextRole],
      );
      const updated = extractReturningRows<{ updated_at: Date }>(rawUpdated)[0];
      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'member.role.updated',
        objectId: memberId,
        traceId,
        outcome: 'ok',
      });

      return {
        id: target.id,
        userId: target.user_id,
        displayName: target.display_name,
        role: nextRole,
        status: target.status,
        createdAt: new Date(target.created_at).toISOString(),
        updatedAt: new Date(updated?.updated_at ?? target.updated_at).toISOString(),
      };
    });
  }

  async revokeMember(
    access: WorkspaceAccessContext,
    actorUserId: string,
    memberId: string,
    traceId: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const targetRows = await manager.query<
        Array<{ id: string; user_id: string; role: WorkspaceRole; status: 'ACTIVE' | 'REVOKED' }>
      >(
        `
          SELECT id, user_id, role, status
          FROM workspace_members
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [access.workspaceId, memberId],
      );
      const target = targetRows[0];
      if (!target) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-MEMBER-NOT-FOUND', {
          id: 'Anggota tidak ditemukan',
          en: 'Member not found',
        });
      }
      if (target.role === 'OWNER' || target.user_id === actorUserId && access.role === 'OWNER') {
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-OWNER-IMMUTABLE', {
          id: 'Pemilik workspace tidak dapat menghapus atau mencabut dirinya sendiri',
          en: 'Workspace owner cannot leave or remove self',
        });
      }
      if (access.role === 'ADMIN' && target.role === 'ADMIN') {
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
          id: 'Admin tidak dapat mencabut Admin lain',
          en: 'Admin cannot revoke another Admin member',
        });
      }

      if (target.status !== 'REVOKED') {
        await manager.query(
          `
            UPDATE workspace_members
            SET status = 'REVOKED', updated_at = now()
            WHERE workspace_id = $1 AND id = $2
          `,
          [access.workspaceId, memberId],
        );
        await this.recordAudit(manager, {
          workspaceId: access.workspaceId,
          actorUserId,
          action: 'member.revoked',
          objectId: memberId,
          traceId,
          outcome: 'ok',
        });
      }
    });
  }

  async createInvitation(
    access: WorkspaceAccessContext,
    actorUserId: string,
    dto: CreateInvitationDto,
    traceId: string,
  ): Promise<CreateInvitationResponseDto> {
    if (access.visibility !== 'SHARED') {
      throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-WORKSPACE-NOT-SHARED', {
        id: 'Ubah workspace ke mode Berbagi sebelum membuat undangan',
        en: 'Workspace must be in SHARED mode before creating invitations',
      });
    }
    if (access.role === 'ADMIN' && dto.role === 'ADMIN') {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
        id: 'Hanya pemilik yang dapat membuat undangan Admin',
        en: 'Only the workspace owner can invite Admin members',
      });
    }

    const inviteToken = randomBytes(32).toString('base64url');
    const tokenHash = hashInviteToken(inviteToken);
    const ttlHours = dto.expiresInHours ?? INVITATION_DEFAULT_TTL_HOURS;
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    const emailNormalized =
      dto.inviteeEmail && dto.inviteeEmail.trim().length > 0
        ? dto.inviteeEmail.trim().toLowerCase()
        : null;

    const result = await this.dataSource.transaction(async (manager) => {
      const id = randomUUID();
      const rows = await manager.query<InvitationRow[]>(
        `
          INSERT INTO workspace_invitations (
            id, workspace_id, invited_by_user_id, role,
            invitee_email_normalized, token_hash, expires_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, workspace_id, role, invitee_email_normalized,
                    expires_at, used_at, revoked_at, created_at
        `,
        [id, access.workspaceId, actorUserId, dto.role, emailNormalized, tokenHash, expiresAt],
      );
      const created = rows[0];
      if (!created) {
        throw new Error('Invitation insert returned no row');
      }

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'invitation.created',
        objectId: id,
        traceId,
        outcome: 'ok',
      });

      const wsRows = await manager.query<Array<{ name: string }>>(
        `SELECT name FROM workspaces WHERE id = $1`,
        [access.workspaceId],
      );

      return {
        invitation: toInvitationDto(created),
        inviteToken,
        workspaceName: wsRows[0]?.name ?? 'PetaWarga',
      };
    });

    let emailSent = false;
    if (emailNormalized) {
      emailSent = await this.mailService.sendWorkspaceInvitation({
        to: emailNormalized,
        workspaceName: result.workspaceName,
        role: dto.role,
        token: result.inviteToken,
        expiresAtIso: result.invitation.expiresAt,
      });
    }

    return {
      invitation: result.invitation,
      inviteToken: result.inviteToken,
      emailSent,
    };
  }

  async listInvitations(workspaceId: string): Promise<WorkspaceInvitationDto[]> {
    const rows = await this.dataSource.query<InvitationRow[]>(
      `
        SELECT id, workspace_id, role, invitee_email_normalized,
               expires_at, used_at, revoked_at, created_at
        FROM workspace_invitations
        WHERE workspace_id = $1
        ORDER BY created_at DESC
        LIMIT 100
      `,
      [workspaceId],
    );
    return rows.map(toInvitationDto);
  }

  async revokeInvitation(
    access: WorkspaceAccessContext,
    actorUserId: string,
    invitationId: string,
    traceId: string,
  ): Promise<WorkspaceInvitationDto> {
    return this.dataSource.transaction(async (manager) => {
      const existingRows = await manager.query<InvitationRow[]>(
        `
          SELECT id, workspace_id, role, invitee_email_normalized,
                 expires_at, used_at, revoked_at, created_at
          FROM workspace_invitations
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [access.workspaceId, invitationId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INVITE-NOT-FOUND', {
          id: 'Undangan tidak ditemukan',
          en: 'Invitation not found',
        });
      }
      if (existing.used_at) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INVITE-USED', {
          id: 'Undangan sudah digunakan',
          en: 'Invitation has already been accepted',
        });
      }

      const rawUpdated = await manager.query(
        `
          UPDATE workspace_invitations
          SET revoked_at = COALESCE(revoked_at, now())
          WHERE workspace_id = $1 AND id = $2
          RETURNING id, workspace_id, role, invitee_email_normalized,
                    expires_at, used_at, revoked_at, created_at
        `,
        [access.workspaceId, invitationId],
      );
      const updated = extractReturningRows<InvitationRow>(rawUpdated)[0] ?? existing;

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'invitation.revoked',
        objectId: invitationId,
        traceId,
        outcome: 'ok',
      });

      return toInvitationDto(updated);
    });
  }

  async acceptInvitation(
    actorUserId: string,
    actorEmail: string,
    rawToken: string,
    traceId: string,
  ): Promise<AcceptInvitationResponseDto> {
    const tokenHash = hashInviteToken(rawToken.trim());
    const emailNormalized = actorEmail.trim().toLowerCase();

    return this.dataSource.transaction(async (manager) => {
      const rows = await manager.query<Array<InvitationRow & { workspace_visibility: string; workspace_archived_at: Date | null }>>(
        `
          SELECT i.id, i.workspace_id, i.role, i.invitee_email_normalized,
                 i.expires_at, i.used_at, i.revoked_at, i.created_at,
                 w.visibility AS workspace_visibility,
                 w.archived_at AS workspace_archived_at
          FROM workspace_invitations i
          INNER JOIN workspaces w ON w.id = i.workspace_id
          WHERE i.token_hash = $1
          FOR UPDATE OF i
        `,
        [tokenHash],
      );
      const invite = rows[0];
      if (!invite || invite.workspace_archived_at) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-INVITE-NOT-FOUND', {
          id: 'Tautan undangan tidak valid atau tidak ditemukan',
          en: 'Invitation token not found',
        });
      }
      if (invite.revoked_at) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INVITE-REVOKED', {
          id: 'Undangan ini telah dicabut',
          en: 'Invitation has been revoked',
        });
      }
      if (invite.used_at) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INVITE-USED', {
          id: 'Undangan ini sudah pernah digunakan',
          en: 'Invitation has already been used',
        });
      }
      if (new Date(invite.expires_at).getTime() <= Date.now()) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-INVITE-EXPIRED', {
          id: 'Undangan ini sudah kedaluwarsa',
          en: 'Invitation has expired',
        });
      }
      if (invite.workspace_visibility !== 'SHARED') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-WORKSPACE-NOT-SHARED', {
          id: 'Workspace ini tidak lagi dalam mode Berbagi',
          en: 'Workspace is no longer in SHARED mode',
        });
      }
      if (
        invite.invitee_email_normalized &&
        invite.invitee_email_normalized !== emailNormalized
      ) {
        await this.recordAudit(manager, {
          workspaceId: invite.workspace_id,
          actorUserId,
          action: 'invitation.accept_email_mismatch',
          objectId: invite.id,
          traceId,
          outcome: 'denied',
        });
        throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-INVITE-EMAIL-MISMATCH', {
          id: 'Undangan ini ditujukan untuk alamat email berbeda',
          en: 'Invitation is bound to a different email address',
        });
      }

      const existingMemberRows = await manager.query<Array<{ id: string; role: WorkspaceRole }>>(
        `
          SELECT id, role
          FROM workspace_members
          WHERE workspace_id = $1 AND user_id = $2
          FOR UPDATE
        `,
        [invite.workspace_id, actorUserId],
      );
      const existingMember = existingMemberRows[0];
      if (existingMember?.role === 'OWNER') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-ALREADY-OWNER', {
          id: 'Anda sudah menjadi pemilik workspace ini',
          en: 'You are already the owner of this workspace',
        });
      }

      // Atomically consume invitation (single-use; replay rejected above).
      await manager.query(
        `
          UPDATE workspace_invitations
          SET used_at = now(), used_by_user_id = $2
          WHERE id = $1
        `,
        [invite.id, actorUserId],
      );

      if (existingMember) {
        await manager.query(
          `
            UPDATE workspace_members
            SET role = $3, status = 'ACTIVE', updated_at = now()
            WHERE workspace_id = $1 AND id = $2
          `,
          [invite.workspace_id, existingMember.id, invite.role],
        );
      } else {
        await manager.query(
          `
            INSERT INTO workspace_members (id, workspace_id, user_id, role, status)
            VALUES ($1, $2, $3, $4, 'ACTIVE')
          `,
          [randomUUID(), invite.workspace_id, actorUserId, invite.role],
        );
      }

      await this.recordAudit(manager, {
        workspaceId: invite.workspace_id,
        actorUserId,
        action: 'invitation.accepted',
        objectId: invite.id,
        traceId,
        outcome: 'ok',
      });

      return {
        workspaceId: invite.workspace_id,
        role: invite.role,
      };
    });
  }

  async listAuditEvents(workspaceId: string): Promise<AuditEventDto[]> {
    const rows = await this.dataSource.query<AuditRow[]>(
      `
        SELECT id, workspace_id, actor_user_id, action, object_id, trace_id, outcome, created_at
        FROM audit_events
        WHERE workspace_id = $1
        ORDER BY created_at DESC
        LIMIT 100
      `,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      actorUserId: row.actor_user_id,
      action: row.action,
      objectId: row.object_id,
      traceId: row.trace_id,
      outcome: row.outcome,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  /**
   * BR-17: Full workspace backup for OWNER only.
   * Strictly filters house_notes and house_recognition to actorUserId so another user's
   * private notes/recognition are NEVER exposed to the workspace owner (BR-11).
   */
  async exportFullBackup(
    access: WorkspaceAccessContext,
    actorUserId: string,
    traceId: string,
  ): Promise<Record<string, unknown>> {
    return this.dataSource.transaction(async (manager) => {
      const wsRows = await manager.query<
        Array<{ id: string; name: string; visibility: string; version: number; created_at: Date }>
      >(
        `SELECT id, name, visibility, version, created_at FROM workspaces WHERE id = $1 AND archived_at IS NULL`,
        [access.workspaceId],
      );
      const ws = wsRows[0];
      if (!ws) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Workspace tidak ditemukan',
          en: 'Workspace not found',
        });
      }

      const areas = await manager.query(
        `SELECT id, parent_id, kind, name, ST_AsGeoJSON(boundary) AS boundary_geojson,
                CASE WHEN boundary IS NULL THEN NULL ELSE ROUND(ST_Area(boundary::geography)::numeric, 2) END AS area_sqm,
                version, archived_at, created_at, updated_at
         FROM areas WHERE workspace_id = $1 ORDER BY created_at ASC`,
        [access.workspaceId],
      );
      const buildings = await manager.query(
        `SELECT id, area_id, state, classification, mapping_method, ST_AsGeoJSON(geometry) AS geometry_geojson, label, overlap_status, version, archived_at, created_at, updated_at
         FROM buildings WHERE workspace_id = $1 ORDER BY created_at ASC`,
        [access.workspaceId],
      );
      const profiles = await manager.query(
        `SELECT building_id, category_subtype, operational_status, operating_hours, contact_label, short_description, version, updated_at
         FROM building_profiles WHERE workspace_id = $1 AND archived_at IS NULL`,
        [access.workspaceId],
      );
      const houses = await manager.query(
        `SELECT id, building_id, label, house_number, address, occupancy_status, version, archived_at, created_at, updated_at
         FROM houses WHERE workspace_id = $1 ORDER BY created_at ASC`,
        [access.workspaceId],
      );
      const households = await manager.query(
        `SELECT id, label, version, archived_at, created_at, updated_at
         FROM households WHERE workspace_id = $1 ORDER BY created_at ASC`,
        [access.workspaceId],
      );
      const holdings = await manager.query(
        `SELECT id, house_id, household_id, relation, start_on, end_on, created_at
         FROM house_holdings WHERE workspace_id = $1 ORDER BY start_on ASC`,
        [access.workspaceId],
      );
      const members = await manager.query(
        `SELECT id, household_id, display_name, nickname, relation, is_head, version, archived_at, created_at
         FROM family_members WHERE workspace_id = $1 ORDER BY created_at ASC`,
        [access.workspaceId],
      );
      // BR-11 & BR-17: Strictly OWNER's own notes ONLY!
      const myNotes = await manager.query(
        `SELECT id, building_id, house_id, body, version, created_at, updated_at
         FROM house_notes WHERE workspace_id = $1 AND author_user_id = $2 ORDER BY created_at ASC`,
        [access.workspaceId, actorUserId],
      );
      // BR-11 & BR-17: Strictly OWNER's own recognition ONLY!
      const myRecognition = await manager.query(
        `SELECT house_id, recognition_status, is_home, updated_at
         FROM house_recognition WHERE workspace_id = $1 AND user_id = $2`,
        [access.workspaceId, actorUserId],
      );

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'workspace.full_backup_exported',
        objectId: access.workspaceId,
        traceId,
        outcome: 'ok',
      });

      return {
        format: 'petawarga.full-backup/v1',
        exportedAt: new Date().toISOString(),
        privacyNotice:
          'Contains only this workspace data plus the exporting owner\'s own private notes and recognition. Other users\' private notes/recognition are strictly excluded.',
        workspace: ws,
        areas,
        buildings,
        buildingProfiles: profiles,
        houses,
        households,
        houseHoldings: holdings,
        familyMembers: members,
        myNotes,
        myRecognition,
      };
    });
  }

  /**
   * BR-17: Soft-archive workspace (OWNER only, optimistic concurrency check).
   * Immediately revokes all non-owner members, pending invitations, join requests, and disables discovery.
   */
  async archiveWorkspace(
    access: WorkspaceAccessContext,
    actorUserId: string,
    expectedVersion: number,
    traceId: string,
  ): Promise<{ archived: true; workspaceId: string }> {
    return this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<Array<{ id: string; version: number }>>(
        `SELECT id, version FROM workspaces WHERE id = $1 AND archived_at IS NULL FOR UPDATE`,
        [access.workspaceId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Workspace tidak ditemukan',
          en: 'Workspace not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi workspace sudah berubah, muat ulang',
          en: 'Workspace version conflict, please refresh',
        });
      }

      await manager.query(
        `
          UPDATE workspaces
          SET archived_at = now(),
              discoverable = false,
              version = version + 1,
              updated_at = now()
          WHERE id = $1
        `,
        [access.workspaceId],
      );
      await manager.query(
        `
          UPDATE workspace_members
          SET status = 'REVOKED', updated_at = now()
          WHERE workspace_id = $1 AND role <> 'OWNER' AND status = 'ACTIVE'
        `,
        [access.workspaceId],
      );
      await manager.query(
        `
          UPDATE workspace_invitations
          SET revoked_at = now()
          WHERE workspace_id = $1 AND used_at IS NULL AND revoked_at IS NULL
        `,
        [access.workspaceId],
      );
      await manager.query(
        `
          UPDATE community_join_requests
          SET status = 'CANCELLED', updated_at = now()
          WHERE workspace_id = $1 AND status = 'PENDING'
        `,
        [access.workspaceId],
      );

      await this.recordAudit(manager, {
        workspaceId: access.workspaceId,
        actorUserId,
        action: 'workspace.archived',
        objectId: access.workspaceId,
        traceId,
        outcome: 'ok',
      });

      return { archived: true, workspaceId: access.workspaceId };
    });
  }
}
