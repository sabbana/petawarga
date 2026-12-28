import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  AuditEventDto,
  CreateInvitationResponseDto,
  WorkspaceDto,
  WorkspaceInvitationDto,
  WorkspaceMemberDto,
} from '@petawarga/contracts';
import type { Response } from 'express';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import {
  CurrentActor,
  CurrentWorkspaceAccess,
  TraceId,
  type WorkspaceAccessContext,
} from '../../common/auth/decorators';
import type { AuthActor } from '../../common/auth/session.helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import { buildDetailEnvelope, buildListEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import {
  RequireWorkspaceRoles,
  WorkspaceRolesGuard,
} from '../../common/tenant/workspace-roles.guard';
import { assertUuid, parseQuotedIfMatch } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import {
  CreateInvitationDto,
  CreateWorkspaceDto,
  UpdateMemberRoleDto,
  UpdateWorkspaceDto,
} from './workspace.dto';
import { WorkspaceService } from './workspace.service';

@Controller('workspaces')
@UseGuards(SessionGuard)
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get()
  async list(
    @CurrentActor() actor: AuthActor,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<WorkspaceDto>> {
    const items = await this.workspaceService.listForActor(actor.userId);
    return buildListEnvelope(
      traceId,
      'PW-WORKSPACE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      {
        page: 1,
        total: items.length,
        size: items.length,
        rows_per_page: 25,
      },
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  async create(
    @CurrentActor() actor: AuthActor,
    @Body() dto: CreateWorkspaceDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceDto>> {
    const created = await this.workspaceService.createPrivate(actor.userId, dto);
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-WORKSPACE-201',
      { id: 'Ruang kerja dibuat', en: 'Workspace created' },
      created,
    );
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceAccessGuard)
  async getOne(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceDto>> {
    const workspace = await this.workspaceService.getAuthorized(access);
    res.setHeader('ETag', `"${workspace.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-WORKSPACE-200',
      { id: 'Berhasil', en: 'Success' },
      workspace,
    );
  }

  @Patch(':workspaceId')
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER')
  async update(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateWorkspaceDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceDto>> {
    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }

    const updated = await this.workspaceService.updateAuthorized(
      access,
      actor.userId,
      expectedVersion,
      dto,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-WORKSPACE-200',
      { id: 'Ruang kerja diperbarui', en: 'Workspace updated' },
      updated,
    );
  }

  @Get(':workspaceId/memberships')
  @UseGuards(WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async listMembers(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<WorkspaceMemberDto>> {
    const items = await this.workspaceService.listMembers(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Patch(':workspaceId/memberships/:memberId')
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async updateMemberRole(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceMemberDto>> {
    assertUuid(memberId, 'PW-INVALID-MEMBER-ID');
    const updated = await this.workspaceService.updateMemberRole(
      access,
      actor.userId,
      memberId,
      dto.role,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Peran anggota diperbarui', en: 'Member role updated' },
      updated,
    );
  }

  @Delete(':workspaceId/memberships/:memberId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async revokeMember(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('memberId') memberId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ revoked: true; id: string }>> {
    assertUuid(memberId, 'PW-INVALID-MEMBER-ID');
    await this.workspaceService.revokeMember(access, actor.userId, memberId, traceId);
    return buildDetailEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Akses anggota dicabut', en: 'Member access revoked' },
      { revoked: true, id: memberId },
    );
  }

  @Post(':workspaceId/invitations')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async createInvitation(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateInvitationDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CreateInvitationResponseDto>> {
    const created = await this.workspaceService.createInvitation(
      access,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INVITE-201',
      { id: 'Undangan dibuat', en: 'Invitation created' },
      created,
    );
  }

  @Get(':workspaceId/invitations')
  @UseGuards(WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async listInvitations(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<WorkspaceInvitationDto>> {
    const items = await this.workspaceService.listInvitations(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-INVITE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post(':workspaceId/invitations/:invitationId/revoke')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async revokeInvitation(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('invitationId') invitationId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceInvitationDto>> {
    assertUuid(invitationId, 'PW-INVALID-INVITATION-ID');
    const updated = await this.workspaceService.revokeInvitation(
      access,
      actor.userId,
      invitationId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INVITE-200',
      { id: 'Undangan dicabut', en: 'Invitation revoked' },
      updated,
    );
  }

  @Get(':workspaceId/audit-events')
  @UseGuards(WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async listAuditEvents(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<AuditEventDto>> {
    const items = await this.workspaceService.listAuditEvents(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-AUDIT-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Get(':workspaceId/export/full-backup')
  @UseGuards(WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER')
  async exportFullBackup(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const backup = await this.workspaceService.exportFullBackup(access, actor.userId, traceId);
    const filename = `petawarga-backup-${access.workspaceId.slice(0, 8)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Trace-Id', traceId);
    res.status(HttpStatus.OK).send(JSON.stringify(backup, null, 2));
  }

  @Post(':workspaceId/archive')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
  @RequireWorkspaceRoles('OWNER')
  async archiveWorkspace(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Headers('if-match') ifMatch: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ archived: true; workspaceId: string }>> {
    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }
    const result = await this.workspaceService.archiveWorkspace(
      access,
      actor.userId,
      expectedVersion,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-WORKSPACE-ARCHIVED-200',
      { id: 'Ruang kerja diarsipkan', en: 'Workspace archived' },
      result,
    );
  }
}
