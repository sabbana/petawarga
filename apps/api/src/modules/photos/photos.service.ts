import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { HousePhotoDto, PhotoContentType } from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import { ImageSanitizationError, sanitizeAndStripImage } from './image-sanitizer';
import { OBJECT_STORAGE_PROVIDER, type ObjectStorageProvider } from './object-storage.port';

interface PhotoRow {
  id: string;
  house_id: string;
  object_key: string;
  content_type: PhotoContentType;
  byte_size: number;
  width: number;
  height: number;
  created_at: Date;
}

function toPhotoDto(row: Omit<PhotoRow, 'object_key'>): HousePhotoDto {
  return {
    id: row.id,
    houseId: row.house_id,
    contentType: row.content_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function extractReturningRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) return [];
  if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0] as T[];
  }
  return result as T[];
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
  ) {}

  private async assertActiveRegisteredHouse(workspaceId: string, houseId: string): Promise<void> {
    const rows = await this.dataSource.query<Array<{ id: string }>>(
      `
        SELECT h.id
        FROM houses h
        INNER JOIN buildings b
          ON b.workspace_id = h.workspace_id
         AND b.id = h.building_id
        WHERE h.workspace_id = $1
          AND h.id = $2
          AND h.archived_at IS NULL
          AND b.archived_at IS NULL
          AND b.state = 'REGISTERED'
      `,
      [workspaceId, houseId],
    );
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
        id: 'Rumah tidak ditemukan',
        en: 'House not found',
      });
    }
  }

  async uploadForHouse(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
    rawBuffer: Buffer,
  ): Promise<HousePhotoDto> {
    await this.assertActiveRegisteredHouse(workspaceId, houseId);

    let sanitized;
    try {
      sanitized = await sanitizeAndStripImage(rawBuffer);
    } catch (err) {
      if (err instanceof ImageSanitizationError) {
        throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, err.code, {
          id: 'File gambar tidak valid atau melebihi batas 5 MB (hanya JPEG/PNG/WebP)',
          en: err.message,
        });
      }
      throw err;
    }

    const photoId = randomUUID();
    const objectKey = `workspaces/${workspaceId}/houses/${houseId}/${photoId}.${sanitized.extension}`;
    await this.storage.putObject(objectKey, sanitized.buffer, sanitized.contentType);

    try {
      const rows = await this.dataSource.query<Array<Omit<PhotoRow, 'object_key'>>>(
        `
          INSERT INTO house_photos (
            id, workspace_id, house_id, uploaded_by_user_id, object_key,
            content_type, byte_size, width, height
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id, house_id, content_type, byte_size, width, height, created_at
        `,
        [
          photoId,
          workspaceId,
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
        throw new Error('House photo insert returned no row');
      }
      return toPhotoDto(created);
    } catch (err) {
      await this.storage.deleteObject(objectKey).catch(() => undefined);
      throw err;
    }
  }

  async listByHouse(workspaceId: string, houseId: string): Promise<HousePhotoDto[]> {
    await this.assertActiveRegisteredHouse(workspaceId, houseId);
    const rows = await this.dataSource.query<Array<Omit<PhotoRow, 'object_key'>>>(
      `
        SELECT id, house_id, content_type, byte_size, width, height, created_at
        FROM house_photos
        WHERE workspace_id = $1 AND house_id = $2
        ORDER BY created_at DESC, id ASC
      `,
      [workspaceId, houseId],
    );
    return rows.map(toPhotoDto);
  }

  async getContent(
    workspaceId: string,
    photoId: string,
  ): Promise<{ buffer: Buffer; contentType: PhotoContentType; filename: string }> {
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
