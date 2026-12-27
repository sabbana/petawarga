import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  SharingGrantDto,
  WorkspaceSharingPolicyDto,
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
import { assertUuid, isUuid, parseQuotedIfMatch } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { CreateSharingGrantDto, UpdateSharingPolicyDto } from './sharing-policy.dto';
import { SharingPolicyService } from './sharing-policy.service';

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class SharingPolicyController {
  constructor(private readonly sharingPolicyService: SharingPolicyService) {}

  @Get('sharing-policy')
  async getPolicy(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceSharingPolicyDto>> {
    const policy = await this.sharingPolicyService.getPolicy(access.workspaceId);
    res.setHeader('ETag', `"${policy.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-SHARING-POLICY-200',
      { id: 'Berhasil', en: 'Success' },
      policy,
    );
  }

  @Put('sharing-policy')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async updatePolicy(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateSharingPolicyDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceSharingPolicyDto>> {
    let expectedVersion: number | undefined;
    if (ifMatch !== undefined && ifMatch.trim() !== '') {
      const trimmed = ifMatch.trim();
      const parsed = trimmed === '"0"' ? 0 : parseQuotedIfMatch(trimmed);
      if (parsed === null) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
          id: 'Header If-Match integer bertanda kutip tidak valid',
          en: 'Invalid quoted integer If-Match header',
        });
      }
      expectedVersion = parsed;
    }

    const updated = await this.sharingPolicyService.updatePolicy(
      access,
      actor.userId,
      expectedVersion,
      dto,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-SHARING-POLICY-200',
      { id: 'Kebijakan berbagi disimpan', en: 'Sharing policy updated' },
      updated,
    );
  }

  @Get('sharing-grants')
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async listGrants(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('recordId') recordId: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<SharingGrantDto>> {
    if (recordId !== undefined && recordId !== '' && !isUuid(recordId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-RECORD-ID', {
        id: 'Format recordId tidak valid',
        en: 'Invalid recordId format',
      });
    }
    const items = await this.sharingPolicyService.listGrants(
      access.workspaceId,
      recordId || undefined,
    );
    return buildListEnvelope(
      traceId,
      'PW-SHARING-GRANT-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 200 },
    );
  }

  @Post('sharing-grants')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async grantConsent(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateSharingGrantDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<SharingGrantDto>> {
    const grant = await this.sharingPolicyService.grantConsent(
      access,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-SHARING-GRANT-201',
      { id: 'Persetujuan berbagi dicatat', en: 'Sharing grant recorded' },
      grant,
    );
  }

  @Delete('sharing-grants/:grantId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async revokeConsent(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('grantId') grantId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<SharingGrantDto>> {
    assertUuid(grantId, 'PW-INVALID-GRANT-ID');
    const updated = await this.sharingPolicyService.revokeConsent(
      access,
      actor.userId,
      grantId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-SHARING-GRANT-200',
      { id: 'Persetujuan berbagi dicabut', en: 'Sharing grant revoked' },
      updated,
    );
  }
}
