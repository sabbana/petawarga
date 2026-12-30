import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  API_PREFIX,
  MAX_PHOTOS_PER_BUILDING,
  PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS,
  type BuildingGeometry,
  type CreatePublicShareResponseDto,
  type OperationalStatus,
  type PhotoContentType,
  type PublicShareClassification,
  type PublicShareLinkDto,
  type PublicShareTtlDays,
  type PublicSharedPointDto,
} from '@petawarga/contracts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { extractReturningRows } from '../../common/db/pg-helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  OBJECT_STORAGE_PROVIDER,
  type ObjectStorageProvider,
} from '../photos/object-storage.port';

const DEFAULT_TTL_DAYS: PublicShareTtlDays = 30;
const MAX_ACTIVE_LINKS_PER_BUILDING = 10;
const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

interface BuildingEligibilityRow {
  id: string;
  state: string;
  classification: string;
  active_house_id: string | null;
}

interface ShareLinkRow {
  id: string;
  ttl_days: number;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

interface PublicPointRow {
  workspace_id: string;
  building_id: string;
  classification: PublicShareClassification;
  label: string | null;
  category_subtype: string | null;
  operational_status: OperationalStatus | null;
  operating_hours: string | null;
  short_description: string | null;
  geometry: BuildingGeometry;
  center_lon: number;
  center_lat: number;
  expires_at: Date;
}

export function generatePublicShareToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashPublicShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isEligiblePublicShareClassification(
  classification: string,
): classification is PublicShareClassification {
  return (PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS as readonly string[]).includes(classification);
}

function toShareLinkDto(row: ShareLinkRow): PublicShareLinkDto {
  return {
    id: row.id,
    ttlDays: row.ttl_days,
    expiresAt: new Date(row.expires_at).toISOString(),
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

@Injectable()
export class PublicShareService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(OBJECT_STORAGE_PROVIDER)
    private readonly storage: ObjectStorageProvider,
  ) {}

  private async recordAudit(
    manager: EntityManager,
    input: {
      workspaceId: string;
      actorUserId: string;
      action: string;
      objectId: string | null;
      traceId: string;
    },
  ): Promise<void> {
    await manager.query(
      `
        INSERT INTO audit_events (id, workspace_id, actor_user_id, action, object_id, trace_id, outcome)
        VALUES ($1, $2, $3, $4, $5, $6, 'ok')
      `,
      [
        randomUUID(),
        input.workspaceId,
        input.actorUserId,
        input.action,
        input.objectId,
        input.traceId,
      ],
    );
  }

  async createShare(
    workspaceId: string,
    buildingId: string,
    actorUserId: string,
    ttlDaysInput: PublicShareTtlDays | undefined,
    traceId: string,
  ): Promise<CreatePublicShareResponseDto> {
    const ttlDays: PublicShareTtlDays = ttlDaysInput ?? DEFAULT_TTL_DAYS;
    const shareToken = generatePublicShareToken();
    const tokenHash = hashPublicShareToken(shareToken);
    const shareId = randomUUID();

    const row = await this.dataSource.transaction(async (manager) => {
      const buildingRows = await manager.query<BuildingEligibilityRow[]>(
        `
          SELECT
            b.id,
            b.state,
            b.classification,
            h.id AS active_house_id
          FROM buildings b
          LEFT JOIN houses h
            ON h.workspace_id = b.workspace_id
           AND h.building_id = b.id
           AND h.archived_at IS NULL
          WHERE b.workspace_id = $1
            AND b.id = $2
            AND b.archived_at IS NULL
          FOR UPDATE OF b
        `,
        [workspaceId, buildingId],
      );
      const building = buildingRows[0];
      if (!building) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-BUILDING-NOT-FOUND', {
          id: 'Bangunan tidak ditemukan',
          en: 'Building not found',
        });
      }

      if (
        building.state !== 'REGISTERED' ||
        building.active_house_id !== null ||
        !isEligiblePublicShareClassification(building.classification)
      ) {
        throw new ApiHttpException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'PW-PUBLIC-SHARE-INELIGIBLE',
          {
            id: 'Hanya bangunan non-hunian terdaftar yang dapat dibagikan publik. Rumah tinggal, kandidat, dan catatan pribadi selalu terlindungi.',
            en: 'Only registered non-residential buildings can be shared publicly. Residential homes, candidates, and private notes are always protected.',
          },
        );
      }

      const countRows = await manager.query<Array<{ cnt: string }>>(
        `
          SELECT COUNT(*)::text AS cnt
          FROM public_share_links
          WHERE workspace_id = $1
            AND building_id = $2
            AND revoked_at IS NULL
            AND expires_at > now()
        `,
        [workspaceId, buildingId],
      );
      if (Number(countRows[0]?.cnt ?? '0') >= MAX_ACTIVE_LINKS_PER_BUILDING) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-PUBLIC-SHARE-LIMIT', {
          id: `Maksimal ${MAX_ACTIVE_LINKS_PER_BUILDING} tautan aktif per bangunan. Cabut tautan lama terlebih dahulu.`,
          en: `Maximum ${MAX_ACTIVE_LINKS_PER_BUILDING} active links per building. Revoke an old link first.`,
        });
      }

      const inserted = await manager.query<ShareLinkRow[]>(
        `
          INSERT INTO public_share_links (
            id, workspace_id, building_id, token_hash, ttl_days, expires_at, created_by_user_id
          )
          VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $5::int), $6)
          RETURNING id, ttl_days, expires_at, revoked_at, created_at
        `,
        [shareId, workspaceId, buildingId, tokenHash, ttlDays, actorUserId],
      );
      const createdRow = extractReturningRows<ShareLinkRow>(inserted)[0];
      if (!createdRow) {
        throw new ApiHttpException(HttpStatus.INTERNAL_SERVER_ERROR, 'PW-PUBLIC-SHARE-FAILED', {
          id: 'Gagal membuat tautan berbagi',
          en: 'Failed to create share link',
        });
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'public_share.created',
        objectId: createdRow.id,
        traceId,
      });

      return createdRow;
    });

    return {
      share: toShareLinkDto(row),
      shareToken,
    };
  }

  async listShares(workspaceId: string, buildingId: string): Promise<PublicShareLinkDto[]> {
    const existsRows = await this.dataSource.query<Array<{ id: string }>>(
      `
        SELECT id FROM buildings
        WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
      `,
      [workspaceId, buildingId],
    );
    if (!existsRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-BUILDING-NOT-FOUND', {
        id: 'Bangunan tidak ditemukan',
        en: 'Building not found',
      });
    }

    const rows = await this.dataSource.query<ShareLinkRow[]>(
      `
        SELECT id, ttl_days, expires_at, revoked_at, created_at
        FROM public_share_links
        WHERE workspace_id = $1
          AND building_id = $2
        ORDER BY created_at DESC
        LIMIT 25
      `,
      [workspaceId, buildingId],
    );
    return rows.map(toShareLinkDto);
  }

  async revokeShare(
    workspaceId: string,
    shareId: string,
    actorUserId: string,
    traceId: string,
  ): Promise<PublicShareLinkDto> {
    const row = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.query<ShareLinkRow[]>(
        `
          UPDATE public_share_links
          SET revoked_at = now(), revoked_by_user_id = $3
          WHERE workspace_id = $1
            AND id = $2
            AND revoked_at IS NULL
          RETURNING id, ttl_days, expires_at, revoked_at, created_at
        `,
        [workspaceId, shareId, actorUserId],
      );
      const found = extractReturningRows<ShareLinkRow>(updated)[0];
      if (!found) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PUBLIC-SHARE-NOT-FOUND', {
          id: 'Tautan berbagi tidak ditemukan atau sudah dicabut',
          en: 'Share link not found or already revoked',
        });
      }

      await this.recordAudit(manager, {
        workspaceId,
        actorUserId,
        action: 'public_share.revoked',
        objectId: found.id,
        traceId,
      });

      return found;
    });

    return toShareLinkDto(row);
  }

  /**
   * Anonymous public read (D34, D42). Double-guards active token, expiry, non-archived
   * building, REGISTERED state, non-residential classification, and absence of any
   * active house record. Intentionally omits contactLabel, IDs, notes, private photos,
   * and recognition; only OWNER-opted-in public_visible=true photos are exposed via
   * token-scoped proxy URLs.
   */
  async resolvePublicShare(rawToken: string): Promise<PublicSharedPointDto> {
    if (!OPAQUE_TOKEN_PATTERN.test(rawToken)) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PUBLIC-SHARE-NOT-FOUND', {
        id: 'Tautan berbagi tidak ditemukan atau sudah kedaluwarsa',
        en: 'Share link not found or expired',
      });
    }

    const tokenHash = hashPublicShareToken(rawToken);
    const rows = await this.dataSource.query<PublicPointRow[]>(
      `
        SELECT
          b.workspace_id,
          b.id AS building_id,
          b.classification,
          b.label,
          bp.category_subtype,
          bp.operational_status,
          bp.operating_hours,
          bp.short_description,
          ST_AsGeoJSON(b.geometry)::json AS geometry,
          ST_X(ST_Centroid(b.geometry)) AS center_lon,
          ST_Y(ST_Centroid(b.geometry)) AS center_lat,
          s.expires_at
        FROM public_share_links s
        INNER JOIN buildings b
          ON b.workspace_id = s.workspace_id
         AND b.id = s.building_id
        LEFT JOIN houses h
          ON h.workspace_id = b.workspace_id
         AND h.building_id = b.id
         AND h.archived_at IS NULL
        LEFT JOIN building_profiles bp
          ON bp.workspace_id = b.workspace_id
         AND bp.building_id = b.id
         AND bp.archived_at IS NULL
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
          AND b.archived_at IS NULL
          AND b.state = 'REGISTERED'
          AND b.classification = ANY($2::text[])
          AND h.id IS NULL
      `,
      [tokenHash, [...PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS]],
    );

    const row = rows[0];
    if (!row) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PUBLIC-SHARE-NOT-FOUND', {
        id: 'Tautan berbagi tidak ditemukan atau sudah kedaluwarsa',
        en: 'Share link not found or expired',
      });
    }

    const photoRows = await this.dataSource.query<Array<{ id: string }>>(
      `
        SELECT id
        FROM house_photos
        WHERE workspace_id = $1
          AND building_id = $2
          AND house_id IS NULL
          AND public_visible = true
        ORDER BY created_at ASC, id ASC
        LIMIT $3
      `,
      [row.workspace_id, row.building_id, MAX_PHOTOS_PER_BUILDING],
    );

    const encodedToken = encodeURIComponent(rawToken);
    return {
      classification: row.classification,
      label: row.label,
      categorySubtype: row.category_subtype,
      operationalStatus: row.operational_status,
      operatingHours: row.operating_hours,
      shortDescription: row.short_description,
      geometry: row.geometry,
      center: [Number(row.center_lon), Number(row.center_lat)],
      photoUrls: photoRows.map(
        (photo) => `${API_PREFIX}/public/shares/${encodedToken}/photos/${photo.id}`,
      ),
      expiresAt: new Date(row.expires_at).toISOString(),
    };
  }

  /**
   * Streams an OWNER-opted-in public photo for an active non-residential share link (D42).
   * Re-verifies share token, expiry, revocation, building eligibility, and public_visible=true.
   */
  async getPublicPhotoContent(
    rawToken: string,
    photoId: string,
  ): Promise<{ buffer: Buffer; contentType: PhotoContentType; filename: string }> {
    if (!OPAQUE_TOKEN_PATTERN.test(rawToken)) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-PHOTO-NOT-FOUND', {
        id: 'Foto tidak ditemukan',
        en: 'Photo not found',
      });
    }

    const tokenHash = hashPublicShareToken(rawToken);
    const rows = await this.dataSource.query<
      Array<{ id: string; object_key: string; content_type: PhotoContentType }>
    >(
      `
        SELECT p.id, p.object_key, p.content_type
        FROM public_share_links s
        INNER JOIN buildings b
          ON b.workspace_id = s.workspace_id
         AND b.id = s.building_id
        LEFT JOIN houses h
          ON h.workspace_id = b.workspace_id
         AND h.building_id = b.id
         AND h.archived_at IS NULL
        INNER JOIN house_photos p
          ON p.workspace_id = b.workspace_id
         AND p.building_id = b.id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
          AND b.archived_at IS NULL
          AND b.state = 'REGISTERED'
          AND b.classification = ANY($2::text[])
          AND h.id IS NULL
          AND p.id = $3
          AND p.house_id IS NULL
          AND p.public_visible = true
      `,
      [tokenHash, [...PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS], photoId],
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

    const ext =
      row.content_type === 'image/png'
        ? 'png'
        : row.content_type === 'image/webp'
          ? 'webp'
          : 'jpg';
    return {
      buffer,
      contentType: row.content_type,
      filename: `${row.id}.${ext}`,
    };
  }
}
