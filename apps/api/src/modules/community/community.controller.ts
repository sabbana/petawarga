import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  CommunityDiscoveryItemDto,
  CommunityJoinRequestDto,
  CommunitySettingsDto,
} from '@petawarga/contracts';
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
import { isUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import {
  ApproveJoinRequestDto,
  SubmitJoinRequestDto,
  UpdateCommunitySettingsDto,
} from './community.dto';
import { CommunityService } from './community.service';

@Controller('community/workspaces')
@UseGuards(SessionGuard)
export class CommunityDiscoveryController {
  constructor(private readonly communityService: CommunityService) {}

  @Get()
  async discover(
    @CurrentActor() actor: AuthActor,
    @Query('q') query: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<CommunityDiscoveryItemDto>> {
    const items = await this.communityService.listDiscoverable(actor.userId, query);
    return buildListEnvelope(
      traceId,
      'PW-COMMUNITY-LIST-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 50 },
    );
  }

  @Post(':workspaceId/join-requests')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  async submitJoinRequest(
    @CurrentActor() actor: AuthActor,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: SubmitJoinRequestDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ id: string; workspaceId: string; status: string }>> {
    if (!isUuid(workspaceId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-WORKSPACE-ID', {
        id: 'Format workspaceId tidak valid',
        en: 'Invalid workspaceId format',
      });
    }
    const created = await this.communityService.submitJoinRequest(
      actor.userId,
      workspaceId,
      dto.message,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-COMMUNITY-JOIN-201',
      { id: 'Permintaan bergabung terkirim', en: 'Join request submitted' },
      created,
    );
  }
}

@Controller('workspaces/:workspaceId/community')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class CommunityManagementController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('settings')
  async getSettings(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CommunitySettingsDto>> {
    const data = await this.communityService.getSettings(access.workspaceId);
    return buildDetailEnvelope(
      traceId,
      'PW-COMMUNITY-SETTINGS-200',
      { id: 'Berhasil', en: 'Success' },
      data,
    );
  }

  @Put('settings')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async updateSettings(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: UpdateCommunitySettingsDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CommunitySettingsDto>> {
    const data = await this.communityService.updateSettings(
      access.workspaceId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-COMMUNITY-SETTINGS-200',
      { id: 'Pengaturan komunitas disimpan', en: 'Community settings saved' },
      data,
    );
  }

  @Get('join-requests')
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async listJoinRequests(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<CommunityJoinRequestDto>> {
    const items = await this.communityService.listJoinRequests(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-COMMUNITY-REQUESTS-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('join-requests/:requestId/approve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async approve(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('requestId') requestId: string,
    @Body() dto: ApproveJoinRequestDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CommunityJoinRequestDto>> {
    if (!isUuid(requestId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-REQUEST-ID', {
        id: 'Format requestId tidak valid',
        en: 'Invalid requestId format',
      });
    }
    const updated = await this.communityService.approveJoinRequest(
      access.workspaceId,
      requestId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-COMMUNITY-APPROVED-200',
      { id: 'Permintaan disetujui', en: 'Join request approved' },
      updated,
    );
  }

  @Post('join-requests/:requestId/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async reject(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('requestId') requestId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CommunityJoinRequestDto>> {
    if (!isUuid(requestId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-REQUEST-ID', {
        id: 'Format requestId tidak valid',
        en: 'Invalid requestId format',
      });
    }
    const updated = await this.communityService.rejectJoinRequest(
      access.workspaceId,
      requestId,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-COMMUNITY-REJECTED-200',
      { id: 'Permintaan ditolak', en: 'Join request rejected' },
      updated,
    );
  }
}
