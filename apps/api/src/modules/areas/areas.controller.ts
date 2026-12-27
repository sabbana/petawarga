import {
  Body,
  Controller,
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
import type { ApiEnvelope, ApiListEnvelope, AreaDto } from '@petawarga/contracts';
import type { Response } from 'express';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import {
  CurrentWorkspaceAccess,
  TraceId,
  type WorkspaceAccessContext,
} from '../../common/auth/decorators';
import { ApiHttpException } from '../../common/errors/api-error';
import { buildDetailEnvelope, buildListEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import {
  RequireWorkspaceRoles,
  WorkspaceRolesGuard,
} from '../../common/tenant/workspace-roles.guard';
import { isUuid, parseQuotedIfMatch } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { CreateAreaDto, UpdateAreaDto } from './areas.dto';
import { AreasService } from './areas.service';

@Controller('workspaces/:workspaceId/areas')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class AreasController {
  constructor(private readonly areasService: AreasService) {}

  @Get()
  async list(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<AreaDto>> {
    const items = await this.areasService.list(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-AREA-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      {
        page: 1,
        total: items.length,
        size: items.length,
        rows_per_page: 100,
      },
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async create(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateAreaDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<AreaDto>> {
    const created = await this.areasService.create(access.workspaceId, dto);
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-AREA-201',
      { id: 'Area dibuat', en: 'Area created' },
      created,
    );
  }

  @Patch(':id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async update(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') areaId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateAreaDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<AreaDto>> {
    if (!isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format area ID tidak valid',
        en: 'Invalid area ID format',
      });
    }

    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }

    const updated = await this.areasService.update(access.workspaceId, areaId, expectedVersion, dto);
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-AREA-200',
      { id: 'Area diperbarui', en: 'Area updated' },
      updated,
    );
  }
}
