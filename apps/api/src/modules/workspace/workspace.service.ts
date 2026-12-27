import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { WorkspaceDto } from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import type { WorkspaceAccessContext } from '../../common/auth/decorators';
import { ApiHttpException } from '../../common/errors/api-error';
import { WorkspaceMemberEntity } from './entities/workspace-member.entity';
import { WorkspaceEntity } from './entities/workspace.entity';
import type { CreateWorkspaceDto, UpdateWorkspaceDto } from './workspace.dto';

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

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(WorkspaceEntity) private readonly workspacesRepo: Repository<WorkspaceEntity>,
    @InjectRepository(WorkspaceMemberEntity)
    private readonly membersRepo: Repository<WorkspaceMemberEntity>,
  ) {}

  async resolveAuthorizedAccess(
    workspaceId: string,
    actorUserId: string,
  ): Promise<WorkspaceAccessContext | null> {
    const member = await this.membersRepo.findOne({
      where: {
        workspaceId,
        userId: actorUserId,
        status: 'ACTIVE',
      },
    });
    if (!member) {
      return null;
    }

    // Phase 1 rule (BR-14): reject all non-owner access regardless of future role enum.
    if (member.role !== 'OWNER') {
      return null;
    }

    const workspace = await this.workspacesRepo.findOne({
      where: {
        id: workspaceId,
        archivedAt: IsNull(),
      },
    });
    if (!workspace || workspace.visibility !== 'PRIVATE') {
      return null;
    }

    return {
      workspaceId: workspace.id,
      role: member.role,
      visibility: workspace.visibility,
    };
  }

  async listForActor(actorUserId: string): Promise<WorkspaceDto[]> {
    const rows = await this.workspacesRepo
      .createQueryBuilder('w')
      .innerJoin(
        WorkspaceMemberEntity,
        'm',
        'm.workspace_id = w.id AND m.user_id = :actorUserId AND m.status = :activeStatus AND m.role = :ownerRole',
        { actorUserId, activeStatus: 'ACTIVE', ownerRole: 'OWNER' },
      )
      .where('w.archived_at IS NULL')
      .andWhere('w.visibility = :visibility', { visibility: 'PRIVATE' })
      .orderBy('w.created_at', 'DESC')
      .getMany();

    return rows.map((workspace) => toWorkspaceDto(workspace, 'OWNER'));
  }

  async createPrivate(actorUserId: string, dto: CreateWorkspaceDto): Promise<WorkspaceDto> {
    const name = dto.name.trim();
    if (name.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-WORKSPACE-NAME-INVALID', {
        id: 'Nama ruang kerja wajib diisi',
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
        id: 'Ruang kerja tidak ditemukan',
        en: 'Workspace not found',
      });
    }
    return toWorkspaceDto(workspace, access.role);
  }

  async updateAuthorized(
    access: WorkspaceAccessContext,
    expectedVersion: number,
    dto: UpdateWorkspaceDto,
  ): Promise<WorkspaceDto> {
    if (dto.visibility !== undefined && dto.visibility !== 'PRIVATE') {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-VISIBILITY-CHANGE-DENIED', {
        id: 'Perubahan visibilitas tidak tersedia di Fase 1',
        en: 'Visibility changes are not allowed in Phase 1',
      });
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : undefined;
    if (nextName !== undefined && nextName.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-WORKSPACE-NAME-INVALID', {
        id: 'Nama ruang kerja wajib diisi',
        en: 'Workspace name is required',
      });
    }

    if (nextName === undefined) {
      const current = await this.workspacesRepo.findOne({
        where: { id: access.workspaceId, archivedAt: IsNull() },
      });
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Ruang kerja tidak ditemukan',
          en: 'Workspace not found',
        });
      }
      if (current.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi ruang kerja sudah berubah, muat ulang',
          en: 'Workspace version conflict, please refresh',
        });
      }
      return toWorkspaceDto(current, access.role);
    }

    interface UpdatedWorkspaceRow {
      id: string;
      name: string;
      visibility: WorkspaceEntity['visibility'];
      version: number;
      created_at: Date;
      updated_at: Date;
    }

    // TypeORM PostgresDriver returns [rows, rowCount] for UPDATE ... RETURNING queries.
    const result = await this.dataSource.query<[UpdatedWorkspaceRow[], number]>(
      `
        UPDATE workspaces
        SET name = $1, version = version + 1, updated_at = now()
        WHERE id = $2 AND version = $3 AND archived_at IS NULL
        RETURNING id, name, visibility, version, created_at, updated_at
      `,
      [nextName, access.workspaceId, expectedVersion],
    );

    const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as UpdatedWorkspaceRow[]);
    const row = rows[0];
    if (!row) {
      const exists = await this.workspacesRepo.findOne({
        where: { id: access.workspaceId, archivedAt: IsNull() },
      });
      if (!exists) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Ruang kerja tidak ditemukan',
          en: 'Workspace not found',
        });
      }
      throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
        id: 'Versi ruang kerja sudah berubah, muat ulang',
        en: 'Workspace version conflict, please refresh',
      });
    }

    return {
      id: row.id,
      name: row.name,
      visibility: row.visibility,
      role: access.role,
      version: row.version,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }
}
