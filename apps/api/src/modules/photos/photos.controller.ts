import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type ApiEnvelope,
  type ApiListEnvelope,
  type HousePhotoDto,
  MAX_PHOTO_BYTES,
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
import { assertUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { SetPhotoVisibilityDto } from './photos.dto';
import { PhotosService } from './photos.service';

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class PhotosController {
  constructor(private readonly photosService: PhotosService) {}

  private assertUuid(value: string, code: string): void {
    assertUuid(value, code);
  }

  @Post('houses/:id/photos')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_PHOTO_BYTES,
        files: 1,
      },
    }),
  )
  async upload(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HousePhotoDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    if (!file || !file.buffer) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-PHOTO-REQUIRED', {
        id: 'File gambar wajib diunggah',
        en: 'Image file is required',
      });
    }

    const created = await this.photosService.uploadForHouse(
      access.workspaceId,
      actor.userId,
      houseId,
      file.buffer,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-201',
      { id: 'Foto rumah diunggah', en: 'House photo uploaded' },
      created,
    );
  }

  @Get('houses/:id/photos')
  async listByHouse(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HousePhotoDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const items = await this.photosService.listByHouse(
      access.workspaceId,
      houseId,
      access.role,
    );
    return buildListEnvelope(
      traceId,
      'PW-PHOTO-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('buildings/:id/photos')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_PHOTO_BYTES,
        files: 1,
      },
    }),
  )
  async uploadForBuilding(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HousePhotoDto>> {
    this.assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    if (!file || !file.buffer) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-PHOTO-REQUIRED', {
        id: 'File gambar wajib diunggah',
        en: 'Image file is required',
      });
    }

    const created = await this.photosService.uploadForBuilding(
      access.workspaceId,
      actor.userId,
      buildingId,
      file.buffer,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-201',
      { id: 'Foto bangunan diunggah', en: 'Building photo uploaded' },
      created,
    );
  }

  @Get('buildings/:id/photos')
  async listByBuilding(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') buildingId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HousePhotoDto>> {
    this.assertUuid(buildingId, 'PW-INVALID-BUILDING-ID');
    const items = await this.photosService.listByBuilding(
      access.workspaceId,
      buildingId,
      access.role,
    );
    return buildListEnvelope(
      traceId,
      'PW-PHOTO-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Get('photos/:photoId/content')
  async getContent(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @Res() res: Response,
  ): Promise<void> {
    this.assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    const file = await this.photosService.getContent(
      access.workspaceId,
      photoId,
      access.role,
    );
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.status(HttpStatus.OK).send(file.buffer);
  }

  @Patch('photos/:photoId/visibility')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER')
  async setVisibility(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @Body() dto: SetPhotoVisibilityDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HousePhotoDto>> {
    this.assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    const updated = await this.photosService.setPublicVisibility(
      access.workspaceId,
      photoId,
      dto.publicVisible,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-200',
      {
        id: dto.publicVisible
          ? 'Foto ditampilkan di galeri tautan publik'
          : 'Foto dikembalikan ke privat',
        en: dto.publicVisible
          ? 'Photo enabled for public share gallery'
          : 'Photo set back to private',
      },
      updated,
    );
  }

  @Delete('photos/:photoId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async deletePhoto(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('photoId') photoId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ deleted: true; id: string }>> {
    this.assertUuid(photoId, 'PW-INVALID-PHOTO-ID');
    await this.photosService.deletePhoto(access.workspaceId, photoId);
    return buildDetailEnvelope(
      traceId,
      'PW-PHOTO-200',
      { id: 'Foto rumah dihapus', en: 'House photo deleted' },
      { deleted: true, id: photoId },
    );
  }
}
