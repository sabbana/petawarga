import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  Patch,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  HouseDto,
  OccupancyStatus,
} from '@petawarga/contracts';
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
import { OCCUPANCY_STATUSES, UpdateHouseDto } from './houses.dto';
import { HousesService } from './houses.service';

@Controller('workspaces/:workspaceId/houses')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class HousesController {
  constructor(private readonly housesService: HousesService) {}

  @Get()
  async list(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('q') q: string | undefined,
    @Query('areaId') areaId: string | undefined,
    @Query('occupancy') occupancy: string | undefined,
    @Query('page') pageRaw: string | undefined,
    @Query('rowsPerPage') rowsRaw: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HouseDto>> {
    if (areaId !== undefined && areaId !== '' && !isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }

    let validOccupancy: OccupancyStatus | undefined;
    if (occupancy !== undefined && occupancy !== '') {
      if (!OCCUPANCY_STATUSES.includes(occupancy as OccupancyStatus)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-OCCUPANCY', {
          id: 'Filter status hunian tidak valid',
          en: 'Invalid occupancy status filter',
        });
      }
      validOccupancy = occupancy as OccupancyStatus;
    }

    const page = pageRaw ? Math.max(1, Number.parseInt(pageRaw, 10) || 1) : 1;
    const rowsPerPage = rowsRaw
      ? Math.min(100, Math.max(1, Number.parseInt(rowsRaw, 10) || 25))
      : 25;

    const { items, total } = await this.housesService.list(access.workspaceId, {
      q: q?.trim() || undefined,
      areaId: areaId || undefined,
      occupancy: validOccupancy,
      page,
      rowsPerPage,
      role: access.role,
    });

    return buildListEnvelope(
      traceId,
      'PW-HOUSE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      {
        page,
        total,
        size: items.length,
        rows_per_page: rowsPerPage,
      },
    );
  }

  @Get(':id')
  async getOne(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseDto>> {
    if (!isUuid(houseId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-HOUSE-ID', {
        id: 'Format house ID tidak valid',
        en: 'Invalid house ID format',
      });
    }
    const house = await this.housesService.getOne(access.workspaceId, houseId, access.role);
    res.setHeader('ETag', `"${house.version}"`);
    return buildDetailEnvelope(traceId, 'PW-HOUSE-200', { id: 'Berhasil', en: 'Success' }, house);
  }

  @Patch(':id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async update(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateHouseDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseDto>> {
    if (!isUuid(houseId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-HOUSE-ID', {
        id: 'Format house ID tidak valid',
        en: 'Invalid house ID format',
      });
    }
    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }
    const updated = await this.housesService.update(
      access.workspaceId,
      houseId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-HOUSE-200',
      { id: 'Rumah diperbarui', en: 'House updated' },
      updated,
    );
  }
}
