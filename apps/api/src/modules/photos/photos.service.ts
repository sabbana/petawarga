import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  MAX_PHOTOS_PER_BUILDING,
  PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS,
  type HousePhotoDto,
  type PhotoContentType,
  type WorkspaceRole,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { extractReturningRows } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  assertActiveRegisteredBuilding,
  assertActiveRegisteredHouse,
} from '../../common/tenant/tenant-lookups';
import {
  grantedRecordExistsSql,
  SharingPolicyService,
} from '../sharing-policy/sharing-policy.service';
import { ImageSanitizationError, sanitizeAndStripImage } from './image-sanitizer';
import { OBJECT_STORAGE_PROVIDER, type ObjectStorageProvider } from './object-storage.port';

interface PhotoRow {
  id: string;
  building_id: string;
  house_id: string | null;
  object_key: string;
  content_type: PhotoContentType;
  byte_size: number;
  width: number;
  height: number;
  public_visible: boolean;
  created_at: Date;
}

function toPhotoDto(row: Omit<PhotoRow, 'object_key'>): HousePhotoDto {
  return {
    id: row.id,
    buildingId: row.building_id,
    houseId: row.house_id,
    contentType: row.content_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    publicVisible: Boolean(row.public_visible),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function extensionForContentType(contentType: PhotoContentType): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  return 'jpg';
}

@Injectable()
export class PhotosService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(OBJECT_STORAGE_PROVIDER)
    private readonly storage: ObjectStorageProvider,
    private readonly sharingPolicyService: SharingPolicyService,
  ) {}

  private async storePhoto(
    workspaceId: string,
    actorUserId: string,
    buildingId: string,
    houseId: string | null,
    rawBuffer: Buffer,
  ): Promise<HousePhotoDto> {
    const countRows = await this.dataSource.query<Array<{ cnt: string }>>(
      `
        SELECT COUNT(*)::text AS cnt
        FROM house_photos
        WHERE workspace_id = $1 AND building_id = $2
      `,
      [workspaceId, buildingId],
    );
    if (Number(countRows[0]?.cnt ?? '0') >= MAX_PHOTOS_PER_BUILDING) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-PHOTO-LIMIT', {
        id: `Maksimal ${MAX_PHOTOS_PER_BUILDING} foto per bangunan. Hapus foto lama terlebih dahulu.`,
        en: `Maximum ${MAX_PHOTOS_PER_BUILDING} photos per building. Delete an existing photo first.`,
      });
    }

    let sanitized;
    try {
      sanitized = await sanitizeAndStripImage(rawBuffer);
    } catch (err) {
      if (err instanceof ImageSanitizationError) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, err.code, {
          id: 'File gambar tidak valid atau melebihi batas 4 MB (hanya JPEG/PNG/WebP)',
          en: err.message,
        });
      }
      throw err;
    }

    const photoId = randomUUID();
    const folder = houseId ? `houses/${houseId}` : `buildings/${buildingId}`;
    const objectKey = `workspaces/${workspaceId}/${folder}/${photoId}.${sanitized.extension}`;
    await this.storage.putObject(objectKey, sanitized.buffer, sanitized.contentType);

    try {
      const rows = await this.dataSource.query<Array<Omit<PhotoRow, 'object_key'>>>(
        `
          INSERT INTO house_photos (
            id, workspace_id, building_id, house_id, uploaded_by_user_id, object_key,
            content_type, byte_size, width, height, public_visible
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false)
          RETURNING id, building_id, house_id, content_type, byte_size, width, height, public_visible, created_at
        `,
        [
          photoId,
          workspaceId,
          buildingId,
          houseId,
          actorUserId,
          objectKey,
          sanitized.contentType,
          sanitized.byteSize,
          sanitized.width,
          sanitized.height,
        ],
      );
      const created = rows[0];
      if (!created) {
        throw new Error('Photo insert returned no row');
      }
      return toPhotoDto(created);
    } catch (err) {
      await this.storage.deleteObject(objectKey).catch(() => undefined);
      throw err;
    }
  }

  async uploadForHouse(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
    rawBuffer: Buffer,
  ): Promise<HousePhotoDto> {
    const buildingId = await assertActiveRegisteredHouse(
      this.dataSource.manager,
      workspaceId,
      houseId,
    );
    return this.storePhoto(workspaceId, actorUserId, buildingId, houseId, rawBuffer);
  }

  async uploadForBuilding(
    workspaceId: string,
    actorUserId: string,
    buildingId: string,
    rawBuffer: Buffer,
  ): Promise<HousePhotoDto> {
    await assertActiveRegisteredBuilding(this.dataSource.manager, workspaceId, buildingId);
    const houseRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM houses WHERE workspace_id = $1 AND building_id = $2 AND archived_at IS NULL`,
      [workspaceId, buildingId],
    );
    return this.storePhoto(
      workspaceId,
      actorUserId,
      buildingId,
      houseRows[0]?.id ?? null,
      rawBuffer,
    );
  }

  async listByHouse(
    workspaceId: string,
    houseId: string,
    role?: WorkspaceRole,
  ): Promise<HousePhotoDto[]> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (!accessFilter.unrestricted) {
      const houseGranted = await this.sharingPolicyService.isRecordGranted(
        workspaceId,
        role,
        'HOUSE_DETAILS',
        'HOUSE',
        houseId,
      );
      if (!houseGranted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
          id: 'Rumah tidak ditemukan',
          en: 'House not found',
        });
      }
      if (!accessFilter.allowedCategories.has('PHOTOS')) {
        return [];
      }
    }

    await assertActiveRegisteredHouse(this.dataSource.manager, workspaceId, houseId);
    const grantClause = accessFilter.unrestricted
      ? ''
      : `AND ${grantedRecordExistsSql('$1', 'PHOTOS', 'PHOTO', 'house_photos.id')}`;
    const rows = await this.dataSource.query<Array<Omit<PhotoRow, 'object_key'>>>(
      `
        SELECT id, building_id, house_id, content_type, byte_size, width, height, public_visible, created_at
        FROM house_photos
        WHERE workspace_id = $1 AND house_id = $2
          ${grantClause}
        ORDER BY created_at DESC, id ASC
      `,
      [workspaceId, houseId],
    );
    return rows.map(toPhotoDto);
  }

  async listByBuilding(
    workspaceId: string,
    buildingId: string,
    role?: WorkspaceRole,
  ): Promise<HousePhotoDto[]> {
    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    if (!accessFilter.unrestricted) {
      const buildingGranted = await this.sharingPolicyService.isRecordGranted(
        workspaceId,
        role,
        'BUILDING_GEOMETRY',
        'BUILDING',
        buildingId,
      );
      if (!buildingGranted) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }
      if (!accessFilter.allowedCategories.has('PHOTOS')) {
        return [];
      }
    }

    await assertActiveRegisteredBuilding(this.dataSource.manager, workspaceId, buildingId);
    const grantClause = accessFilter.unrestricted
      ? ''
      : `AND ${grantedRecordExistsSql('$1', 'PHOTOS', 'PHOTO', 'house_photos.id')}`;
    const rows = await this.dataSource.query<Array<Omit<PhotoRow, 'object_key'>>>(
      `
        SELECT id, building_id, house_id, content_type, byte_size, width, height, public_visible, created_at
        FROM house_photos
        WHERE workspace_id = $1 AND building_id = $2
          ${grantClause}
        ORDER BY created_at DESC, id ASC
      `,
      [workspaceId, buildingId],
    );
    return rows.map(toPhotoDto);
  }

  async getContent(
    workspaceId: string,
    photoId: string,
    role?: WorkspaceRole,
  ): Promise<{ buffer: Buffer; contentType: PhotoContentType; filename: string }> {
    const granted = await this.sharingPolicyService.isRecordGranted(
      workspaceId,
      role,
      'PHOTOS',
      'PHOTO',
      photoId,
    );
    if (!granted) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    const rows = await this.dataSource.query<
      Array<{ id: string; object_key: string; content_type: PhotoContentType }>
    >(
      `
        SELECT id, object_key, content_type
        FROM house_photos
        WHERE workspace_id = $1 AND id = $2
      `,
      [workspaceId, photoId],
    );
    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    const buffer = await this.storage.getObject(row.object_key);
    if (!buffer) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    return {
      buffer,
      contentType: row.content_type,
      filename: `${row.id}.${extensionForContentType(row.content_type)}`,
    };
  }

  /**
   * OWNER-only opt-in to display a non-residential building photo on its public share gallery (D42).
   * Strictly rejects residential houses, unknown/candidate buildings, and photos attached to any house.
   */
  async setPublicVisibility(
    workspaceId: string,
    photoId: string,
    publicVisible: boolean,
  ): Promise<HousePhotoDto> {
    const checkRows = await this.dataSource.query<
      Array<{
        id: string;
        house_id: string | null;
        state: string;
        classification: string;
        active_house_id: string | null;
      }>
    >(
      `
        SELECT
          p.id,
          p.house_id,
          b.state,
          b.classification,
          h.id AS active_house_id
        FROM house_photos p
        INNER JOIN buildings b
          ON b.workspace_id = p.workspace_id
         AND b.id = p.building_id
         AND b.archived_at IS NULL
        LEFT JOIN houses h
          ON h.workspace_id = b.workspace_id
         AND h.building_id = b.id
         AND h.archived_at IS NULL
        WHERE p.workspace_id = $1 AND p.id = $2
      `,
      [workspaceId, photoId],
    );
    const row = checkRows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    const isEligible =
      row.house_id === null &&
      row.active_house_id === null &&
      row.state === 'REGISTERED' &&
      (PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS as readonly string[]).includes(row.classification);

    if (publicVisible && !isEligible) {
      throw new ApiHttpException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PW-PHOTO-PUBLIC-INELIGIBLE',
        {
          id: 'Hanya foto bangunan non-hunian terdaftar yang dapat ditampilkan di tautan publik. Foto rumah tinggal selalu privat.',
          en: 'Only photos of registered non-residential buildings can be shown on public share links. Residential house photos always stay private.',
        },
      );
    }

    const rawUpdated = await this.dataSource.query(
      `
        UPDATE house_photos
        SET public_visible = $3
        WHERE workspace_id = $1 AND id = $2
        RETURNING id, building_id, house_id, content_type, byte_size, width, height, public_visible, created_at
      `,
      [workspaceId, photoId, publicVisible],
    );
    const updated = extractReturningRows<Omit<PhotoRow, 'object_key'>>(rawUpdated)[0];
    if (!updated) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }
    return toPhotoDto(updated);
  }

  async deletePhoto(workspaceId: string, photoId: string): Promise<void> {
    const rawDeleted = await this.dataSource.query(
      `
        DELETE FROM house_photos
        WHERE workspace_id = $1 AND id = $2
        RETURNING object_key
      `,
      [workspaceId, photoId],
    );
    const deleted = extractReturningRows<{ object_key: string }>(rawDeleted)[0];
    if (!deleted) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }
    await this.storage.deleteObject(deleted.object_key).catch(() => undefined);
  }
}
