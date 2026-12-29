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
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  BuildingClassification,
  BuildingDetailDto,
  BuildingProfileDto,
  BuildingState,
  BuildingViewportResponseDto,
  OccupancyStatus,
  RecognitionStatus,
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
import { parseAndValidateBbox } from '../../common/validation/geojson';
import { isUuid, parseQuotedIfMatch } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import {
  BUILDING_CLASSIFICATIONS,
  BUILDING_STATES,
  ClassifyBuildingDto,
  CreateBuildingDto,
  UpdateBuildingDto,
  UpsertBuildingProfileDto,
} from './buildings.dto';
import { BuildingsService } from './buildings.service';

@Controller('workspaces/:workspaceId/buildings')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class BuildingsController {
  constructor(private readonly buildingsService: BuildingsService) {}

  private parseFilterParams(raw: {
    areaId?: string;
    state?: string;
    classification?: string;
    recognition?: string;
    occupancyStatus?: string;
  }): {
    areaId?: string;
    state?: BuildingState;
    classification?: BuildingClassification;
    recognition?: RecognitionStatus;
    occupancyStatus?: OccupancyStatus;
  } {
    if (raw.areaId !== undefined && raw.areaId !== '' && !isUuid(raw.areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }

    let validState: BuildingState | undefined;
    if (raw.state !== undefined && raw.state !== '') {
      if (!BUILDING_STATES.includes(raw.state as BuildingState)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-STATE', {
          id: 'Filter status bangunan tidak valid',
          en: 'Invalid building state filter',
        });
      }
      validState = raw.state as BuildingState;
    }

    let validClassification: BuildingClassification | undefined;
    if (raw.classification !== undefined && raw.classification !== '') {
      if (!BUILDING_CLASSIFICATIONS.includes(raw.classification as BuildingClassification)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-CLASSIFICATION', {
          id: 'Filter klasifikasi bangunan tidak valid',
          en: 'Invalid building classification filter',
        });
      }
      validClassification = raw.classification as BuildingClassification;
    }

    const RECOGNITION_VALUES: readonly RecognitionStatus[] = ['UNKNOWN', 'PARTIAL', 'KNOWN'];
    let validRecognition: RecognitionStatus | undefined;
    if (raw.recognition !== undefined && raw.recognition !== '') {
      if (!RECOGNITION_VALUES.includes(raw.recognition as RecognitionStatus)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-RECOGNITION', {
          id: 'Filter status perkenalan tidak valid',
          en: 'Invalid recognition filter',
        });
      }
      validRecognition = raw.recognition as RecognitionStatus;
    }

    const OCCUPANCY_VALUES: readonly OccupancyStatus[] = ['UNKNOWN', 'OCCUPIED', 'VACANT'];
    let validOccupancy: OccupancyStatus | undefined;
    if (raw.occupancyStatus !== undefined && raw.occupancyStatus !== '') {
      if (!OCCUPANCY_VALUES.includes(raw.occupancyStatus as OccupancyStatus)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-OCCUPANCY', {
          id: 'Filter status hunian tidak valid',
          en: 'Invalid occupancy status filter',
        });
      }
      validOccupancy = raw.occupancyStatus as OccupancyStatus;
    }

    return {
      areaId: raw.areaId || undefined,
      state: validState,
      classification: validClassification,
      recognition: validRecognition,
      occupancyStatus: validOccupancy,
    };
  }

  @Get()
  async listViewport(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('bbox') bboxRaw: string | undefined,
    @Query('areaId') areaId: string | undefined,
    @Query('state') state: string | undefined,
    @Query('classification') classification: string | undefined,
    @Query('recognition') recognition: string | undefined,
    @Query('occupancyStatus') occupancyStatus: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingViewportResponseDto>> {
    const parsedBbox = parseAndValidateBbox(bboxRaw);
    if (!parsedBbox.ok) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-INVALID-BBOX', {
        id: 'Parameter bbox tidak valid atau melebihi batas viewport',
        en: parsedBbox.error,
      });
    }

    const filters = this.parseFilterParams({
      areaId,
      state,
      classification,
      recognition,
      occupancyStatus,
    });

    const data = await this.buildingsService.listViewport(access.workspaceId, parsedBbox.bbox, {
      ...filters,
      actorUserId: actor.userId,
      role: access.role,
    });

    return buildDetailEnvelope(traceId, 'PW-BUILDING-200', { id: 'Berhasil', en: 'Success' }, data);
  }

  /**
   * Bounded workspace-wide marker overview (LIMIT 500) used when the map is zoomed out beyond
   * VIEWPORT_MAX_SPAN_DEG so markers never vanish while zooming out. Defined before `:id`.
   */
  @Get('overview')
  async listOverview(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('areaId') areaId: string | undefined,
    @Query('state') state: string | undefined,
    @Query('classification') classification: string | undefined,
    @Query('recognition') recognition: string | undefined,
    @Query('occupancyStatus') occupancyStatus: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingViewportResponseDto>> {
    const filters = this.parseFilterParams({
      areaId,
      state,
      classification,
      recognition,
      occupancyStatus,
    });

    const data = await this.buildingsService.listOverview(access.workspaceId, {
      ...filters,
      actorUserId: actor.userId,
      role: access.role,
    });

    return buildDetailEnvelope(traceId, 'PW-BUILDING-200', { id: 'Berhasil', en: 'Success' }, data);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async create(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateBuildingDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    const created = await this.buildingsService.createManual(access.workspaceId, dto);
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-201',
      { id: 'Bangunan disimpan', en: 'Building created' },
      created,
    );
  }

  @Get(':id')
  async getOne(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format building ID tidak valid',
        en: 'Invalid building ID format',
      });
    }
    const detail = await this.buildingsService.getOne(
      access.workspaceId,
      buildingId,
      actor.userId,
      access.role,
    );
    res.setHeader('ETag', `"${detail.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Berhasil', en: 'Success' },
      detail,
    );
  }

  @Patch(':id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async update(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateBuildingDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format building ID tidak valid',
        en: 'Invalid building ID format',
      });
    }

    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }

    const updated = await this.buildingsService.update(
      access.workspaceId,
      buildingId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Bangunan diperbarui', en: 'Building updated' },
      updated,
    );
  }

  private assertIdAndVersion(buildingId: string, ifMatch: string | undefined): number {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format building ID tidak valid',
        en: 'Invalid building ID format',
      });
    }
    const expectedVersion = parseQuotedIfMatch(ifMatch);
    if (expectedVersion === null) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match integer bertanda kutip wajib dikirim',
        en: 'Quoted integer If-Match header is required',
      });
    }
    return expectedVersion;
  }

  @Post(':id/classify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async classify(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: ClassifyBuildingDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    const expectedVersion = this.assertIdAndVersion(buildingId, ifMatch);
    const updated = await this.buildingsService.classify(
      access.workspaceId,
      buildingId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Bangunan diklasifikasikan', en: 'Building classified' },
      updated,
    );
  }

  @Post(':id/ignore')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async ignore(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    const expectedVersion = this.assertIdAndVersion(buildingId, ifMatch);
    const updated = await this.buildingsService.ignore(
      access.workspaceId,
      buildingId,
      expectedVersion,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Kandidat diabaikan', en: 'Candidate ignored' },
      updated,
    );
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async restore(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    const expectedVersion = this.assertIdAndVersion(buildingId, ifMatch);
    const updated = await this.buildingsService.restore(
      access.workspaceId,
      buildingId,
      expectedVersion,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Bangunan dipulihkan', en: 'Building restored' },
      updated,
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async archive(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingDetailDto>> {
    const expectedVersion = this.assertIdAndVersion(buildingId, ifMatch);
    const updated = await this.buildingsService.archive(
      access.workspaceId,
      buildingId,
      expectedVersion,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-200',
      { id: 'Bangunan diarsipkan', en: 'Building archived' },
      updated,
    );
  }

  @Get(':id/profile')
  async getProfile(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingProfileDto | null>> {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format building ID tidak valid',
        en: 'Invalid building ID format',
      });
    }
    const profile = await this.buildingsService.getProfile(
      access.workspaceId,
      buildingId,
      access.role,
    );
    if (profile) {
      res.setHeader('ETag', `"${profile.version}"`);
    }
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-PROFILE-200',
      { id: 'Berhasil', en: 'Success' },
      profile,
    );
  }

  @Put(':id/profile')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async upsertProfile(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpsertBuildingProfileDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<BuildingProfileDto>> {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format building ID tidak valid',
        en: 'Invalid building ID format',
      });
    }
    let expectedVersion: number | undefined;
    if (ifMatch !== undefined && ifMatch.trim() !== '') {
      const parsed = parseQuotedIfMatch(ifMatch);
      if (parsed === null) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
          id: 'Header If-Match integer bertanda kutip tidak valid',
          en: 'Invalid quoted integer If-Match header',
        });
      }
      expectedVersion = parsed;
    }

    const saved = await this.buildingsService.upsertProfile(
      access.workspaceId,
      buildingId,
      dto,
      expectedVersion,
    );
    res.setHeader('ETag', `"${saved.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-BUILDING-PROFILE-200',
      { id: 'Profil bangunan disimpan', en: 'Building profile saved' },
      saved,
    );
  }
}
