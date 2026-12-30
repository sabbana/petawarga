import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  CreatePublicShareResponseDto,
  PublicShareLinkDto,
  PublicSharedPointDto,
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
import { assertUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { CreatePublicShareDto } from './public-share.dto';
import { PublicShareService } from './public-share.service';

const PUBLIC_RATE_LIMIT_WINDOW_MS = 60_000;
const PUBLIC_RATE_LIMIT_MAX_REQUESTS = 60;

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class PublicShareManagementController {
  constructor(private readonly publicShareService: PublicShareService) {}

  @Post('buildings/:buildingId/public-shares')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async createShare(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('buildingId') buildingId: string,
    @Body() dto: CreatePublicShareDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CreatePublicShareResponseDto>> {
    assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    const created = await this.publicShareService.createShare(
      access.workspaceId,
      buildingId,
      actor.userId,
      dto.ttlDays,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PUBLIC-SHARE-201',
      { id: 'Tautan publik berhasil dibuat', en: 'Public share link created' },
      created,
    );
  }

  @Get('buildings/:buildingId/public-shares')
  @RequireWorkspaceRoles('OWNER')
  async listShares(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('buildingId') buildingId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<PublicShareLinkDto>> {
    assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    const items = await this.publicShareService.listShares(access.workspaceId, buildingId);
    return buildListEnvelope(
      traceId,
      'PW-PUBLIC-SHARE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 25 },
    );
  }

  @Delete('public-shares/:shareId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async revokeShare(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('shareId') shareId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<PublicShareLinkDto>> {
    assertUuid(shareId, 'PW-INVALID-SHARE-ID');
    const revoked = await this.publicShareService.revokeShare(
      access.workspaceId,
      shareId,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PUBLIC-SHARE-200',
      { id: 'Tautan publik dicabut', en: 'Public share link revoked' },
      revoked,
    );
  }
}

@Controller('public/shares')
export class PublicShareViewController {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly publicShareService: PublicShareService) {}

  private checkRateLimit(key: string): void {
    const now = Date.now();
    // Periodically prune expired buckets to bound memory.
    if (this.buckets.size > 1000) {
      for (const [k, v] of this.buckets) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + PUBLIC_RATE_LIMIT_WINDOW_MS });
      return;
    }
    if (existing.count >= PUBLIC_RATE_LIMIT_MAX_REQUESTS) {
      throw new ApiHttpException(HttpStatus.TOO_MANY_REQUESTS, 'PW-RATE-LIMITED', {
        id: 'Terlalu banyak permintaan. Coba lagi sebentar.',
        en: 'Too many requests. Please try again shortly.',
      });
    }
    existing.count += 1;
  }

  @Get(':token')
  async getPublicShare(
    @Param('token') token: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<PublicSharedPointDto>> {
    const ip = req.ip || 'unknown';
    this.checkRateLimit(ip);

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const point = await this.publicShareService.resolvePublicShare(token);
    return buildDetailEnvelope(
      traceId,
      'PW-PUBLIC-SHARE-200',
      { id: 'Berhasil', en: 'Success' },
      point,
    );
  }

  @Get(':token/photos/:photoId')
  async getPublicSharePhoto(
    @Param('token') token: string,
    @Param('photoId') photoId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const ip = req.ip || 'unknown';
    this.checkRateLimit(ip);
    assertUuid(photoId, 'PW-INVALID-PHOTO-ID');

    const file = await this.publicShareService.getPublicPhotoContent(token, photoId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.status(HttpStatus.OK).send(file.buffer);
  }
}
