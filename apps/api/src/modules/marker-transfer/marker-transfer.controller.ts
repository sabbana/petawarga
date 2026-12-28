import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  BuildingClassification,
  MarkerExportCollectionDto,
  MarkerImportResultDto,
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
import { buildDetailEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import {
  RequireWorkspaceRoles,
  WorkspaceRolesGuard,
} from '../../common/tenant/workspace-roles.guard';
import { isUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { BUILDING_CLASSIFICATIONS } from '../buildings/buildings.dto';
import { CopyMarkersDto, ImportMarkersDto } from './marker-transfer.dto';
import { MarkerTransferService, sanitizeFilenameSlug } from './marker-transfer.service';

function parseBooleanFlag(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw === '') return defaultValue;
  return raw === 'true' || raw === '1';
}

@Controller('workspaces/:workspaceId/markers')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class MarkerTransferController {
  constructor(private readonly transferService: MarkerTransferService) {}

  @Get('export')
  @RequireWorkspaceRoles('OWNER')
  async exportGeoJson(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('areaId') areaId: string | undefined,
    @Query('classification') classification: string | undefined,
    @Query('includeResidentialLabels') includeResidentialLabels: string | undefined,
    @Query('includeNonResidentialLabels') includeNonResidentialLabels: string | undefined,
    @Query('includeProfiles') includeProfiles: string | undefined,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    if (areaId !== undefined && areaId !== '' && !isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }

    let validClassification: BuildingClassification | undefined;
    if (classification !== undefined && classification !== '') {
      if (!BUILDING_CLASSIFICATIONS.includes(classification as BuildingClassification)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-CLASSIFICATION', {
          id: 'Filter klasifikasi bangunan tidak valid',
          en: 'Invalid building classification filter',
        });
      }
      validClassification = classification as BuildingClassification;
    }

    const collection: MarkerExportCollectionDto = await this.transferService.exportMarkers(
      access.workspaceId,
      actor.userId,
      {
        areaId: areaId || undefined,
        classification: validClassification,
        includeResidentialLabels: parseBooleanFlag(includeResidentialLabels, false),
        includeNonResidentialLabels: parseBooleanFlag(includeNonResidentialLabels, true),
        includeProfiles: parseBooleanFlag(includeProfiles, true),
      },
      traceId,
    );

    const filename = `petawarga-markers-${sanitizeFilenameSlug(access.workspaceId.slice(0, 8))}.geojson`;
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Trace-Id', traceId);
    res.status(HttpStatus.OK).send(JSON.stringify(collection, null, 2));
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async importGeoJson(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: ImportMarkersDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<MarkerImportResultDto>> {
    const result = await this.transferService.importMarkers(
      access.workspaceId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-MARKERS-IMPORT-200',
      result.dryRun
        ? { id: 'Pratinjau impor selesai', en: 'Import preview ready' }
        : { id: 'Impor marker selesai', en: 'Markers imported' },
      result,
    );
  }

  @Post('copy-to')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async copyToWorkspace(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CopyMarkersDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<MarkerImportResultDto>> {
    const result = await this.transferService.copyToWorkspace(
      access.workspaceId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-MARKERS-COPY-200',
      result.dryRun
        ? { id: 'Pratinjau salin marker selesai', en: 'Copy preview ready' }
        : { id: 'Marker berhasil disalin', en: 'Markers copied' },
      result,
    );
  }
}
