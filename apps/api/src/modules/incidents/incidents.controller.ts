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
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUSES,
  MAX_PHOTO_BYTES,
  type ApiEnvelope,
  type ApiListEnvelope,
  type CreateIncidentShareResponseDto,
  type IncidentCategory,
  type IncidentPhotoDto,
  type IncidentReportDto,
  type IncidentShareLinkDto,
  type IncidentStatus,
  type PublicIncidentMapDto,
  type PublicIncidentSubmissionResponseDto,
  type TestNotificationResultDto,
  type WorkspaceNotificationSettingsDto,
} from '@petawarga/contracts';
import type { Request, Response } from 'express';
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
import {
  CreateIncidentDto,
  CreateIncidentShareDto,
  SetIncidentPhotoVisibilityDto,
  SubmitPublicIncidentDto,
  UpdateIncidentDto,
  UpdateIncidentShareDto,
  UpdateNotificationSettingsDto,
} from './incidents.dto';
import { IncidentNotifierService } from './incident-notifier.service';
import { IncidentsService } from './incidents.service';

const PUBLIC_RATE_LIMIT_WINDOW_MS = 60_000;
const PUBLIC_MAP_RATE_LIMIT = 60;
const PUBLIC_PHOTO_RATE_LIMIT = 120;
const PUBLIC_SUBMIT_WINDOW_MS = 10 * 60_000;
const PUBLIC_SUBMIT_PER_TOKEN_LIMIT = 5;
const PUBLIC_SUBMIT_PER_IP_LIMIT = 10;

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class IncidentsController {
  constructor(
    private readonly incidentsService: IncidentsService,
    private readonly notifierService: IncidentNotifierService,
  ) {}

  private requireVersion(ifMatch: string | undefined): number {
    const version = parseQuotedIfMatch(ifMatch);
    if (version === null) {
      throw new ApiHttpException(HttpStatus.PRECONDITION_REQUIRED, 'PW-IF-MATCH-REQUIRED', {
        id: 'Header If-Match wajib disertakan',
        en: 'If-Match header is required',
      });
    }
    return version;
  }

  @Get('incidents')
  async listIncidents(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('scope') scopeRaw: string | undefined,
    @Query('areaId') areaIdRaw: string | undefined,
    @Query('category') categoryRaw: string | undefined,
    @Query('status') statusRaw: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<IncidentReportDto>> {
    const scope =
      scopeRaw === 'history' ? 'history' : scopeRaw === 'all' ? 'all' : 'active';

    let areaId: string | undefined;
    if (areaIdRaw && areaIdRaw !== '') {
      if (!isUuid(areaIdRaw)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
          id: 'Format areaId tidak valid',
          en: 'Invalid areaId format',
        });
      }
      areaId = areaIdRaw;
    }

    let category: IncidentCategory | undefined;
    if (categoryRaw && categoryRaw !== '') {
      if (!(INCIDENT_CATEGORIES as readonly string[]).includes(categoryRaw)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-CATEGORY', {
          id: 'Kategori kejadian tidak valid',
          en: 'Invalid incident category',
        });
      }
      category = categoryRaw as IncidentCategory;
    }

    let status: IncidentStatus | undefined;
    if (statusRaw && statusRaw !== '') {
      if (!(INCIDENT_STATUSES as readonly string[]).includes(statusRaw)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-STATUS', {
          id: 'Status kejadian tidak valid',
          en: 'Invalid incident status',
        });
      }
      status = statusRaw as IncidentStatus;
    }

    const items = await this.incidentsService.listIncidents(access.workspaceId, {
      scope,
      areaId,
      category,
      status,
    });
    return buildListEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 200 },
    );
  }

  @Post('incidents')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR', 'VIEWER')
  async createIncident(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateIncidentDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    const created = await this.incidentsService.createIncident(
      access.workspaceId,
      actor.userId,
      access.role,
      dto,
      traceId,
    );
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-201',
      created.status === 'VERIFIED'
        ? { id: 'Laporan kejadian dibuat dan terverifikasi', en: 'Incident reported and verified' }
        : {
            id: 'Laporan kejadian dikirim, menunggu verifikasi pengurus',
            en: 'Incident submitted, pending admin verification',
          },
      created,
    );
  }

  @Get('incidents/:id')
  async getIncident(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const item = await this.incidentsService.getIncident(access.workspaceId, incidentId);
    res.setHeader('ETag', `"${item.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Berhasil', en: 'Success' },
      item,
    );
  }

  @Patch('incidents/:id')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async updateIncident(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateIncidentDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const expectedVersion = this.requireVersion(ifMatch);
    const updated = await this.incidentsService.updateIncident(
      access.workspaceId,
      incidentId,
      expectedVersion,
      actor.userId,
      access.role,
      dto,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Laporan kejadian diperbarui', en: 'Incident report updated' },
      updated,
    );
  }

  @Post('incidents/:id/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async verifyIncident(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const expectedVersion = this.requireVersion(ifMatch);
    const updated = await this.incidentsService.verifyIncident(
      access.workspaceId,
      incidentId,
      expectedVersion,
      actor.userId,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Laporan kejadian diverifikasi', en: 'Incident report verified' },
      updated,
    );
  }

  @Post('incidents/:id/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async rejectIncident(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const expectedVersion = this.requireVersion(ifMatch);
    const updated = await this.incidentsService.rejectIncident(
      access.workspaceId,
      incidentId,
      expectedVersion,
      actor.userId,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Laporan kejadian ditolak', en: 'Incident report rejected' },
      updated,
    );
  }

  @Post('incidents/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async resolveIncident(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentReportDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const expectedVersion = this.requireVersion(ifMatch);
    const updated = await this.incidentsService.resolveIncident(
      access.workspaceId,
      incidentId,
      expectedVersion,
      actor.userId,
      traceId,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-200',
      { id: 'Kejadian ditandai selesai', en: 'Incident marked resolved' },
      updated,
    );
  }

  // -------------------- Incident Photos --------------------

  @Post('incidents/:id/photos')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR', 'VIEWER')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_PHOTO_BYTES,
        files: 1,
      },
    }),
  )
  async uploadPhoto(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentPhotoDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    if (!file || !file.buffer) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-PHOTO-REQUIRED', {
        id: 'File gambar wajib diunggah',
        en: 'Image file is required',
      });
    }
    const created = await this.incidentsService.uploadPhoto(
      access.workspaceId,
      actor.userId,
      incidentId,
      file.buffer,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-201',
      { id: 'Foto bukti kejadian diunggah', en: 'Incident photo uploaded' },
      created,
    );
  }

  @Get('incidents/:id/photos')
  async listPhotos(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') incidentId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<IncidentPhotoDto>> {
    assertUuid(incidentId, 'PW-INVALID-INCIDENT-ID');
    const items = await this.incidentsService.listPhotos(access.workspaceId, incidentId);
    return buildListEnvelope(
      traceId,
      'PW-PHOTO-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 25 },
    );
  }

  @Get('incident-photos/:photoId/content')
  async getPhotoContent(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @Res() res: Response,
  ): Promise<void> {
    assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    const file = await this.incidentsService.getPhotoContent(access.workspaceId, photoId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.status(HttpStatus.OK).send(file.buffer);
  }

  @Patch('incident-photos/:photoId/visibility')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async setPhotoVisibility(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @Body() dto: SetIncidentPhotoVisibilityDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentPhotoDto>> {
    assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    const updated = await this.incidentsService.setPhotoVisibility(
      access.workspaceId,
      photoId,
      dto.publicVisible,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-200',
      dto.publicVisible
        ? { id: 'Foto diizinkan tampil di tautan publik', en: 'Photo enabled for public link' }
        : { id: 'Foto disembunyikan dari tautan publik', en: 'Photo hidden from public link' },
      updated,
    );
  }

  @Delete('incident-photos/:photoId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async deletePhoto(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ deleted: true; id: string }>> {
    assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    await this.incidentsService.deletePhoto(access.workspaceId, photoId, actor.userId, traceId);
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-200',
      { id: 'Foto kejadian dihapus', en: 'Incident photo deleted' },
      { deleted: true, id: photoId },
    );
  }

  // -------------------- Incident Share Links (OWNER only) --------------------

  @Post('incident-shares')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async createShare(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: CreateIncidentShareDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CreateIncidentShareResponseDto>> {
    const created = await this.incidentsService.createShare(
      access.workspaceId,
      actor.userId,
      dto.areaId,
      dto.ttlHours,
      dto.allowPublicSubmissions,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-SHARE-201',
      { id: 'Tautan peta kejadian berhasil dibuat', en: 'Incident map share link created' },
      created,
    );
  }

  @Patch('incident-shares/:shareId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async updateShare(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('shareId') shareId: string,
    @Body() dto: UpdateIncidentShareDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentShareLinkDto>> {
    assertUuid(shareId, 'PW-INVALID-SHARE-ID');
    const updated = await this.incidentsService.updateShare(
      access.workspaceId,
      shareId,
      dto.allowPublicSubmissions,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-SHARE-200',
      dto.allowPublicSubmissions
        ? { id: 'Laporan warga lewat link diaktifkan', en: 'Citizen submissions enabled for link' }
        : { id: 'Laporan warga lewat link dimatikan', en: 'Citizen submissions disabled for link' },
      updated,
    );
  }

  @Get('incident-shares')
  @RequireWorkspaceRoles('OWNER')
  async listShares(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<IncidentShareLinkDto>> {
    const items = await this.incidentsService.listShares(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-INCIDENT-SHARE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 25 },
    );
  }

  @Delete('incident-shares/:shareId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async revokeShare(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('shareId') shareId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<IncidentShareLinkDto>> {
    assertUuid(shareId, 'PW-INVALID-SHARE-ID');
    const revoked = await this.incidentsService.revokeShare(
      access.workspaceId,
      shareId,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-SHARE-200',
      { id: 'Tautan peta kejadian dicabut', en: 'Incident map share link revoked' },
      revoked,
    );
  }

  // -------------------- Moderator Notification Settings (D40) --------------------

  @Get('notification-settings')
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async getNotificationSettings(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceNotificationSettingsDto>> {
    const settings = await this.notifierService.getSettings(access.workspaceId);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTIFY-200',
      { id: 'Berhasil', en: 'Success' },
      settings,
    );
  }

  @Patch('notification-settings')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async updateNotificationSettings(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Body() dto: UpdateNotificationSettingsDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<WorkspaceNotificationSettingsDto>> {
    const updated = await this.notifierService.updateSettings(
      access.workspaceId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-NOTIFY-200',
      { id: 'Pengaturan notifikasi disimpan', en: 'Notification settings saved' },
      updated,
    );
  }

  @Post('notification-settings/test')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async testNotificationSettings(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<TestNotificationResultDto>> {
    const result = await this.notifierService.sendTestNotification(access.workspaceId);
    return buildDetailEnvelope(
      traceId,
      'PW-NOTIFY-TEST-200',
      { id: 'Tes notifikasi diproses', en: 'Test notification processed' },
      result,
    );
  }
}

@Controller('public/incidents')
export class PublicIncidentsController {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly incidentsService: IncidentsService) {}

  private checkRateLimit(
    key: string,
    maxRequests: number,
    windowMs = PUBLIC_RATE_LIMIT_WINDOW_MS,
  ): void {
    const now = Date.now();
    if (this.buckets.size > 1000) {
      for (const [k, v] of this.buckets) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return;
    }
    if (existing.count >= maxRequests) {
      throw new ApiHttpException(HttpStatus.TOO_MANY_REQUESTS, 'PW-RATE-LIMITED', {
        id: 'Terlalu banyak permintaan. Coba lagi sebentar.',
        en: 'Too many requests. Please try again shortly.',
      });
    }
    existing.count += 1;
  }

  @Get(':token')
  async getPublicIncidentMap(
    @Param('token') token: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<PublicIncidentMapDto>> {
    const ip = req.ip || 'unknown';
    this.checkRateLimit(`map:${ip}`, PUBLIC_MAP_RATE_LIMIT);

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const mapData = await this.incidentsService.resolvePublicIncidents(token);
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-SHARE-200',
      { id: 'Berhasil', en: 'Success' },
      mapData,
    );
  }

  @Get(':token/photos/:photoId')
  async getPublicIncidentPhoto(
    @Param('token') token: string,
    @Param('photoId') photoId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const ip = req.ip || 'unknown';
    this.checkRateLimit(`photo:${ip}`, PUBLIC_PHOTO_RATE_LIMIT);

    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const file = await this.incidentsService.resolvePublicPhoto(token, photoId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.status(HttpStatus.OK).send(file.buffer);
  }

  @Post(':token/submissions')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_PHOTO_BYTES,
        files: 1,
      },
    }),
  )
  async submitPublicIncident(
    @Param('token') token: string,
    @Body() dto: SubmitPublicIncidentDto,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<PublicIncidentSubmissionResponseDto>> {
    const ip = req.ip || 'unknown';
    this.checkRateLimit(`submit-ip:${ip}`, PUBLIC_SUBMIT_PER_IP_LIMIT, PUBLIC_SUBMIT_WINDOW_MS);
    this.checkRateLimit(
      `submit-tok:${ip}:${token.slice(0, 12)}`,
      PUBLIC_SUBMIT_PER_TOKEN_LIMIT,
      PUBLIC_SUBMIT_WINDOW_MS,
    );

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const result = await this.incidentsService.submitPublicIncident(
      token,
      dto,
      file?.buffer,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INCIDENT-PUBLIC-201',
      {
        id: 'Laporan diterima dan menunggu pengecekan pengurus sebelum tampil di peta.',
        en: 'Report received and pending admin review before appearing on the public map.',
      },
      result,
    );
  }
}
