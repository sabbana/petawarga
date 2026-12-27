import { HttpStatus, Injectable } from '@nestjs/common';
import {
  SEARCH_MAX_RESULTS,
  type SearchResponseDto,
  type SearchResultItemDto,
  type SearchResultKind,
  type WorkspaceRole,
} from '@petawarga/contracts';
import { DataSource } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  grantedRecordExistsSql,
  SharingPolicyService,
} from '../sharing-policy/sharing-policy.service';

interface SearchRow {
  kind: SearchResultKind;
  id: string;
  building_id: string;
  house_id: string | null;
  title: string;
  subtitle: string | null;
  lon: number | null;
  lat: number | null;
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

@Injectable()
export class SearchService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly sharingPolicyService: SharingPolicyService,
  ) {}

  async search(
    workspaceId: string,
    actorUserId: string,
    rawQuery: string | undefined,
    areaId?: string,
    role?: WorkspaceRole,
  ): Promise<SearchResponseDto> {
    const query = (rawQuery ?? '').trim();
    if (!query) {
      return { query: '', items: [], truncated: false };
    }
    if (query.length > 100) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-SEARCH-QUERY-TOO-LONG', {
        id: 'Kata kunci pencarian maksimal 100 karakter',
        en: 'Search query must not exceed 100 characters',
      });
    }

    if (areaId) {
      const areaRows = await this.dataSource.query<Array<{ id: string }>>(
        `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
        [workspaceId, areaId],
      );
      if (!areaRows[0]) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
          id: 'Area tidak ditemukan',
          en: 'Area not found',
        });
      }
    }

    const accessFilter = await this.sharingPolicyService.resolveAccessFilter(workspaceId, role);
    const houseBranchFilter = accessFilter.unrestricted
      ? 'true'
      : accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')
        : 'false';
    const buildingBranchFilter = accessFilter.unrestricted
      ? 'true'
      : accessFilter.allowedCategories.has('BUILDING_GEOMETRY')
        ? grantedRecordExistsSql('$1', 'BUILDING_GEOMETRY', 'BUILDING', 'b.id')
        : 'false';
    const buildingHouseJoinFilter = accessFilter.unrestricted
      ? ''
      : accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? `AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}`
        : 'AND false';
    const householdBranchFilter = accessFilter.unrestricted
      ? 'true'
      : accessFilter.allowedCategories.has('HOUSEHOLDS') &&
          accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? `${grantedRecordExistsSql('$1', 'HOUSEHOLDS', 'HOUSEHOLD', 'hh.id')} AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}`
        : 'false';
    const memberBranchFilter = accessFilter.unrestricted
      ? 'true'
      : accessFilter.allowedCategories.has('FAMILY_MEMBERS') &&
          accessFilter.allowedCategories.has('HOUSEHOLDS') &&
          accessFilter.allowedCategories.has('HOUSE_DETAILS')
        ? `${grantedRecordExistsSql('$1', 'FAMILY_MEMBERS', 'FAMILY_MEMBER', 'fm.id')} AND ${grantedRecordExistsSql('$1', 'HOUSEHOLDS', 'HOUSEHOLD', 'hh.id')} AND ${grantedRecordExistsSql('$1', 'HOUSE_DETAILS', 'HOUSE', 'h.id')}`
        : 'false';

    const pattern = `%${escapeLikePattern(query)}%`;
    const params: unknown[] = [workspaceId, actorUserId, pattern];
    let areaClause = '';
    if (areaId) {
      params.push(areaId);
      areaClause = `AND b.area_id = $${params.length}`;
    }
    params.push(SEARCH_MAX_RESULTS + 1);
    const limitParam = `$${params.length}`;

    // BR-02 & BR-11: strictly scoped to workspaceId; house_notes strictly filtered by author_user_id = actorUserId (even for OWNER).
    // PW-13: non-owners only see shared branches allowed by BOTH workspace policy AND active per-record grants.
    const rows = await this.dataSource.query<SearchRow[]>(
      `
        WITH results AS (
          SELECT
            'HOUSE'::text AS kind,
            h.id,
            b.id AS building_id,
            h.id AS house_id,
            COALESCE(NULLIF(h.label, ''), NULLIF(h.house_number, ''), NULLIF(h.address, ''), 'Rumah') AS title,
            NULLIF(CONCAT_WS(' · ', NULLIF(h.house_number, ''), NULLIF(h.address, '')), '') AS subtitle,
            ST_X(ST_Centroid(b.geometry)) AS lon,
            ST_Y(ST_Centroid(b.geometry)) AS lat
          FROM houses h
          INNER JOIN buildings b
            ON b.workspace_id = h.workspace_id
           AND b.id = h.building_id
          WHERE h.workspace_id = $1
            AND h.archived_at IS NULL
            AND b.archived_at IS NULL
            AND ${houseBranchFilter}
            ${areaClause}
            AND (
              COALESCE(h.label, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(h.house_number, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(h.address, '') ILIKE $3 ESCAPE '\\'
            )

          UNION ALL

          SELECT
            'BUILDING'::text AS kind,
            b.id,
            b.id AS building_id,
            h.id AS house_id,
            COALESCE(NULLIF(b.label, ''), NULLIF(bp.category_subtype, ''), 'Bangunan') AS title,
            NULLIF(CONCAT_WS(' · ', b.classification, NULLIF(bp.category_subtype, ''), NULLIF(bp.contact_label, '')), '') AS subtitle,
            ST_X(ST_Centroid(b.geometry)) AS lon,
            ST_Y(ST_Centroid(b.geometry)) AS lat
          FROM buildings b
          LEFT JOIN houses h
            ON h.workspace_id = b.workspace_id
           AND h.building_id = b.id
           AND h.archived_at IS NULL
           ${buildingHouseJoinFilter}
          LEFT JOIN building_profiles bp
            ON bp.workspace_id = b.workspace_id
           AND bp.building_id = b.id
           AND bp.archived_at IS NULL
          WHERE b.workspace_id = $1
            AND b.archived_at IS NULL
            AND ${buildingBranchFilter}
            ${areaClause}
            AND (
              COALESCE(b.label, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(bp.category_subtype, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(bp.contact_label, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(bp.short_description, '') ILIKE $3 ESCAPE '\\'
            )

          UNION ALL

          SELECT
            'HOUSEHOLD'::text AS kind,
            hh.id,
            b.id AS building_id,
            h.id AS house_id,
            COALESCE(NULLIF(hh.label, ''), 'Keluarga') AS title,
            holding.relation AS subtitle,
            ST_X(ST_Centroid(b.geometry)) AS lon,
            ST_Y(ST_Centroid(b.geometry)) AS lat
          FROM households hh
          INNER JOIN house_holdings holding
            ON holding.workspace_id = hh.workspace_id
           AND holding.household_id = hh.id
           AND holding.end_on IS NULL
          INNER JOIN houses h
            ON h.workspace_id = holding.workspace_id
           AND h.id = holding.house_id
           AND h.archived_at IS NULL
          INNER JOIN buildings b
            ON b.workspace_id = h.workspace_id
           AND b.id = h.building_id
           AND b.archived_at IS NULL
          WHERE hh.workspace_id = $1
            AND hh.archived_at IS NULL
            AND ${householdBranchFilter}
            ${areaClause}
            AND COALESCE(hh.label, '') ILIKE $3 ESCAPE '\\'

          UNION ALL

          SELECT
            'MEMBER'::text AS kind,
            fm.id,
            b.id AS building_id,
            h.id AS house_id,
            COALESCE(NULLIF(fm.display_name, ''), NULLIF(fm.nickname, ''), 'Anggota') AS title,
            NULLIF(CONCAT_WS(' · ', NULLIF(fm.nickname, ''), NULLIF(fm.relation, '')), '') AS subtitle,
            ST_X(ST_Centroid(b.geometry)) AS lon,
            ST_Y(ST_Centroid(b.geometry)) AS lat
          FROM family_members fm
          INNER JOIN households hh
            ON hh.workspace_id = fm.workspace_id
           AND hh.id = fm.household_id
           AND hh.archived_at IS NULL
          INNER JOIN house_holdings holding
            ON holding.workspace_id = hh.workspace_id
           AND holding.household_id = hh.id
           AND holding.end_on IS NULL
          INNER JOIN houses h
            ON h.workspace_id = holding.workspace_id
           AND h.id = holding.house_id
           AND h.archived_at IS NULL
          INNER JOIN buildings b
            ON b.workspace_id = h.workspace_id
           AND b.id = h.building_id
           AND b.archived_at IS NULL
          WHERE fm.workspace_id = $1
            AND fm.archived_at IS NULL
            AND ${memberBranchFilter}
            ${areaClause}
            AND (
              COALESCE(fm.display_name, '') ILIKE $3 ESCAPE '\\'
              OR COALESCE(fm.nickname, '') ILIKE $3 ESCAPE '\\'
            )

          UNION ALL

          SELECT
            'NOTE'::text AS kind,
            n.id,
            b.id AS building_id,
            n.house_id AS house_id,
            LEFT(n.body, 80) AS title,
            'Catatan pribadi'::text AS subtitle,
            ST_X(ST_Centroid(b.geometry)) AS lon,
            ST_Y(ST_Centroid(b.geometry)) AS lat
          FROM house_notes n
          INNER JOIN buildings b
            ON b.workspace_id = n.workspace_id
           AND b.id = n.building_id
           AND b.archived_at IS NULL
          LEFT JOIN houses h
            ON h.workspace_id = n.workspace_id
           AND h.id = n.house_id
          WHERE n.workspace_id = $1
            AND n.author_user_id = $2
            AND (n.house_id IS NULL OR h.archived_at IS NULL)
            ${areaClause}
            AND n.body ILIKE $3 ESCAPE '\\'
        )
        SELECT kind, id, building_id, house_id, title, subtitle, lon, lat
        FROM results
        ORDER BY
          CASE kind
            WHEN 'HOUSE' THEN 1
            WHEN 'BUILDING' THEN 2
            WHEN 'HOUSEHOLD' THEN 3
            WHEN 'MEMBER' THEN 4
            ELSE 5
          END,
          title ASC,
          id ASC
        LIMIT ${limitParam}
      `,
      params,
    );

    const truncated = rows.length > SEARCH_MAX_RESULTS;
    const sliced = truncated ? rows.slice(0, SEARCH_MAX_RESULTS) : rows;
    const items: SearchResultItemDto[] = sliced.map((row) => ({
      kind: row.kind,
      id: row.id,
      buildingId: row.building_id,
      houseId: row.house_id,
      title: row.title,
      subtitle: row.subtitle,
      center:
        row.lon !== null && row.lat !== null && Number.isFinite(row.lon) && Number.isFinite(row.lat)
          ? [row.lon, row.lat]
          : null,
    }));

    return { query, items, truncated };
  }
}
