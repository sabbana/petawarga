import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ApiEnvelope, ApiListEnvelope, WorkspaceDto } from '@petawarga/contracts';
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
import { parseQuotedIfMatch } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { CreateWorkspaceDto, UpdateWorkspaceDto } from './workspace.dto';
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
  @UseGuards(CsrfGuard, WorkspaceAccessGuard)
  async update(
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

    const updated = await this.workspaceService.updateAuthorized(access, expectedVersion, dto);
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-WORKSPACE-200',
      { id: 'Ruang kerja diperbarui', en: 'Workspace updated' },
      updated,
    );
  }
}
