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
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  HouseNoteDto,
  HouseRecognitionDto,
  InsightsSummaryDto,
  RecognitionInsightsDto,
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
import { assertIfMatch, assertUuid, isUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import {
  CreateHouseNoteDto,
  UpdateHouseNoteDto,
  UpsertRecognitionDto,
} from './recognition-notes.dto';
import { RecognitionNotesService } from './recognition-notes.service';

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class RecognitionNotesController {
  constructor(private readonly recognitionNotesService: RecognitionNotesService) {}

  private assertUuid(value: string, code: string): void {
    assertUuid(value, code);
  }

  private assertIfMatch(ifMatch: string | undefined): number {
    return assertIfMatch(ifMatch);
  }

  @Get('houses/:id/my-recognition')
  async getMyRecognition(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseRecognitionDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const data = await this.recognitionNotesService.getMyRecognition(
      access.workspaceId,
      actor.userId,
      houseId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-RECOGNITION-200',
      { id: 'Berhasil', en: 'Success' },
      data,
    );
  }

  @Put('houses/:id/my-recognition')
  @UseGuards(CsrfGuard)
  async upsertMyRecognition(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @Body() dto: UpsertRecognitionDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseRecognitionDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const data = await this.recognitionNotesService.upsertMyRecognition(
      access.workspaceId,
      actor.userId,
      houseId,
      dto,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-RECOGNITION-200',
      { id: 'Status perkenalan disimpan', en: 'Recognition saved' },
      data,
    );
  }

  @Get('houses/:id/my-notes')
  async listMyNotes(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HouseNoteDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const items = await this.recognitionNotesService.listMyNotes(
      access.workspaceId,
      actor.userId,
      houseId,
    );
    return buildListEnvelope(
      traceId,
      'PW-NOTE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('houses/:id/my-notes')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  async createMyNote(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @Body() dto: CreateHouseNoteDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseNoteDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const created = await this.recognitionNotesService.createMyNote(
      access.workspaceId,
      actor.userId,
      houseId,
      dto,
    );
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTE-201',
      { id: 'Catatan pribadi ditambahkan', en: 'Private note created' },
      created,
    );
  }

  @Get('buildings/:id/my-notes')
  async listMyNotesByBuilding(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HouseNoteDto>> {
    this.assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    const items = await this.recognitionNotesService.listMyNotesByBuilding(
      access.workspaceId,
      actor.userId,
      buildingId,
    );
    return buildListEnvelope(
      traceId,
      'PW-NOTE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('buildings/:id/my-notes')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  async createMyNoteByBuilding(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @Body() dto: CreateHouseNoteDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseNoteDto>> {
    this.assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    const created = await this.recognitionNotesService.createMyNoteByBuilding(
      access.workspaceId,
      actor.userId,
      buildingId,
      dto,
    );
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTE-201',
      { id: 'Catatan pribadi ditambahkan', en: 'Private note created' },
      created,
    );
  }

  @Patch('my-notes/:id')
  @UseGuards(CsrfGuard)
  async updateMyNote(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') noteId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateHouseNoteDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseNoteDto>> {
    this.assertUuid(noteId, 'PW-INVALID-NOTE-ID');
    const expectedVersion = this.assertIfMatch(ifMatch);
    const updated = await this.recognitionNotesService.updateMyNote(
      access.workspaceId,
      actor.userId,
      noteId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTE-200',
      { id: 'Catatan pribadi diperbarui', en: 'Private note updated' },
      updated,
    );
  }

  @Delete('my-notes/:id')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  async deleteMyNote(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') noteId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ deleted: true; id: string }>> {
    this.assertUuid(noteId, 'PW-INVALID-NOTE-ID');
    await this.recognitionNotesService.deleteMyNote(access.workspaceId, actor.userId, noteId);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTE-200',
      { id: 'Catatan pribadi dihapus permanen', en: 'Private note deleted' },
      { deleted: true, id: noteId },
    );
  }

  @Get('insights/recognition')
  async getInsights(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('areaId') areaId: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<RecognitionInsightsDto>> {
    if (areaId !== undefined && areaId !== '' && !isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }
    const insights = await this.recognitionNotesService.getRecognitionInsights(
      access.workspaceId,
      actor.userId,
      areaId || undefined,
      access.role,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INSIGHTS-200',
      { id: 'Berhasil', en: 'Success' },
      insights,
    );
  }

  @Get('insights/summary')
  async getInsightsSummary(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('areaId') areaId: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<InsightsSummaryDto>> {
    if (areaId !== undefined && areaId !== '' && !isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }
    const summary = await this.recognitionNotesService.getInsightsSummary(
      access.workspaceId,
      actor.userId,
      areaId || undefined,
      access.role,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INSIGHTS-200',
      { id: 'Berhasil', en: 'Success' },
      summary,
    );
  }
}
