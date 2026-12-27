import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  HouseNoteDto,
  HouseRecognitionDto,
  InsightsSummaryDto,
  RecognitionInsightsDto,
  RecognitionStatus,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiHttpException } from '../../common/errors/api-error';
import type {
  CreateHouseNoteDto,
  UpdateHouseNoteDto,
  UpsertRecognitionDto,
} from './recognition-notes.dto';

interface NoteRow {
  id: string;
  house_id: string;
  body: string;
  version: number;
  created_at: Date;
  updated_at: Date;
}

interface RecognitionRow {
  house_id: string;
  recognition_status: RecognitionStatus;
  is_home: boolean;
  updated_at: Date;
}

function toNoteDto(row: NoteRow): HouseNoteDto {
  return {
    id: row.id,
    houseId: row.house_id,
    body: row.body,
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toRecognitionDto(row: RecognitionRow): HouseRecognitionDto {
  return {
    houseId: row.house_id,
    status: row.recognition_status,
    isHome: row.is_home,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function extractReturningRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) return [];
  // TypeORM PostgresDriver returns [rows, rowCount] for UPDATE/DELETE ... RETURNING.
  if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0] as T[];
  }
  return result as T[];
}

@Injectable()
export class RecognitionNotesService {
  constructor(private readonly dataSource: DataSource) {}

  private async assertActiveRegisteredHouse(
    manager: EntityManager,
    workspaceId: string,
    houseId: string,
  ): Promise<void> {
    const rows = await manager.query<Array<{ id: string }>>(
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

  private async assertAreaInWorkspace(
    manager: EntityManager,
    workspaceId: string,
    areaId: string,
  ): Promise<void> {
    const rows = await manager.query<Array<{ id: string }>>(
      `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
      [workspaceId, areaId],
    );
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
        id: 'Area tidak ditemukan',
        en: 'Area not found',
      });
    }
  }

  async getMyRecognition(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
  ): Promise<HouseRecognitionDto> {
    await this.assertActiveRegisteredHouse(this.dataSource.manager, workspaceId, houseId);
    const rows = await this.dataSource.query<RecognitionRow[]>(
      `
        SELECT house_id, recognition_status, is_home, updated_at
        FROM house_recognition
        WHERE workspace_id = $1
          AND house_id = $2
          AND user_id = $3
      `,
      [workspaceId, houseId, actorUserId],
    );
    if (!rows[0]) {
      return {
        houseId,
        status: 'UNKNOWN',
        isHome: false,
        updatedAt: null,
      };
    }
    return toRecognitionDto(rows[0]);
  }

  async upsertMyRecognition(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
    dto: UpsertRecognitionDto,
  ): Promise<HouseRecognitionDto> {
    return this.dataSource.transaction(async (manager) => {
      await this.assertActiveRegisteredHouse(manager, workspaceId, houseId);

      // BR-10: at most one own home per user/workspace; setting a new one clears the old one atomically.
      if (dto.isHome === true) {
        await manager.query(
          `
            UPDATE house_recognition
            SET is_home = false, updated_at = now()
            WHERE workspace_id = $1
              AND user_id = $2
              AND is_home = true
              AND house_id <> $3
          `,
          [workspaceId, actorUserId, houseId],
        );
      }

      const id = randomUUID();
      const rows = await manager.query<RecognitionRow[]>(
        `
          INSERT INTO house_recognition (
            id, workspace_id, house_id, user_id, recognition_status, is_home, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, COALESCE($6::boolean, false), now())
          ON CONFLICT (workspace_id, house_id, user_id)
          DO UPDATE SET
            recognition_status = EXCLUDED.recognition_status,
            is_home = COALESCE($6::boolean, house_recognition.is_home),
            updated_at = now()
          RETURNING house_id, recognition_status, is_home, updated_at
        `,
        [id, workspaceId, houseId, actorUserId, dto.status, dto.isHome ?? null],
      );

      const saved = rows[0];
      if (!saved) {
        throw new Error('Recognition upsert returned no row');
      }
      return toRecognitionDto(saved);
    });
  }

  async listMyNotes(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
  ): Promise<HouseNoteDto[]> {
    const houseRows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM houses WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, houseId],
    );
    if (!houseRows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
        id: 'Rumah tidak ditemukan',
        en: 'House not found',
      });
    }

    // BR-11: strictly filtered by author_user_id = actorUserId (even for workspace owners).
    const rows = await this.dataSource.query<NoteRow[]>(
      `
        SELECT id, house_id, body, version, created_at, updated_at
        FROM house_notes
        WHERE workspace_id = $1
          AND house_id = $2
          AND author_user_id = $3
        ORDER BY created_at DESC, id ASC
      `,
      [workspaceId, houseId, actorUserId],
    );
    return rows.map(toNoteDto);
  }

  async createMyNote(
    workspaceId: string,
    actorUserId: string,
    houseId: string,
    dto: CreateHouseNoteDto,
  ): Promise<HouseNoteDto> {
    const body = dto.body.trim();
    if (!body) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-NOTE-BODY-EMPTY', {
        id: 'Isi catatan tidak boleh kosong',
        en: 'Note body cannot be empty',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      await this.assertActiveRegisteredHouse(manager, workspaceId, houseId);
      const id = randomUUID();
      const rows = await manager.query<NoteRow[]>(
        `
          INSERT INTO house_notes (id, workspace_id, house_id, author_user_id, body, version)
          VALUES ($1, $2, $3, $4, $5, 1)
          RETURNING id, house_id, body, version, created_at, updated_at
        `,
        [id, workspaceId, houseId, actorUserId, body],
      );
      const created = rows[0];
      if (!created) {
        throw new Error('House note insert returned no row');
      }
      return toNoteDto(created);
    });
  }

  async updateMyNote(
    workspaceId: string,
    actorUserId: string,
    noteId: string,
    expectedVersion: number,
    dto: UpdateHouseNoteDto,
  ): Promise<HouseNoteDto> {
    const body = dto.body.trim();
    if (!body) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-NOTE-BODY-EMPTY', {
        id: 'Isi catatan tidak boleh kosong',
        en: 'Note body cannot be empty',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      // BR-11: anti-enumeration 404 if note belongs to another author (even if actor is OWNER).
      const existingRows = await manager.query<Array<{ id: string; version: number }>>(
        `
          SELECT id, version
          FROM house_notes
          WHERE workspace_id = $1
            AND id = $2
            AND author_user_id = $3
          FOR UPDATE
        `,
        [workspaceId, noteId, actorUserId],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOTE-NOT-FOUND', {
          id: 'Catatan tidak ditemukan',
          en: 'Note not found',
        });
      }
      if (existing.version !== expectedVersion) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi catatan sudah berubah. Muat ulang lalu coba lagi.',
          en: 'Note version conflict',
        });
      }

      const rawUpdated = await manager.query(
        `
          UPDATE house_notes
          SET body = $4, version = version + 1, updated_at = now()
          WHERE workspace_id = $1
            AND id = $2
            AND author_user_id = $3
            AND version = $5
          RETURNING id, house_id, body, version, created_at, updated_at
        `,
        [workspaceId, noteId, actorUserId, body, expectedVersion],
      );
      const updated = extractReturningRows<NoteRow>(rawUpdated)[0];
      if (!updated) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-VERSION-CONFLICT', {
          id: 'Versi catatan sudah berubah. Muat ulang lalu coba lagi.',
          en: 'Note version conflict',
        });
      }
      return toNoteDto(updated);
    });
  }

  async deleteMyNote(workspaceId: string, actorUserId: string, noteId: string): Promise<void> {
    // BR-11 / D24 C9: hard delete on user request, strictly author-only.
    const rawDeleted = await this.dataSource.query(
      `
        DELETE FROM house_notes
        WHERE workspace_id = $1
          AND id = $2
          AND author_user_id = $3
        RETURNING id
      `,
      [workspaceId, noteId, actorUserId],
    );
    const deleted = extractReturningRows<{ id: string }>(rawDeleted)[0];
    if (!deleted) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOTE-NOT-FOUND', {
        id: 'Catatan tidak ditemukan',
        en: 'Note not found',
      });
    }
  }

  async getRecognitionInsights(
    workspaceId: string,
    actorUserId: string,
    areaId?: string,
  ): Promise<RecognitionInsightsDto> {
    if (areaId) {
      await this.assertAreaInWorkspace(this.dataSource.manager, workspaceId, areaId);
    }

    const params: unknown[] = [workspaceId, actorUserId];
    let areaClause = '';
    if (areaId) {
      params.push(areaId);
      areaClause = `AND b.area_id = $${params.length}`;
    }

    const rows = await this.dataSource.query<
      Array<{
        total_houses: string;
        known_count: string;
        partial_count: string;
        unknown_count: string;
      }>
    >(
      `
        SELECT
          COUNT(*)::text AS total_houses,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'KNOWN')::text AS known_count,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'PARTIAL')::text AS partial_count,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'UNKNOWN')::text AS unknown_count
        FROM houses h
        INNER JOIN buildings b
          ON b.workspace_id = h.workspace_id
         AND b.id = h.building_id
        LEFT JOIN house_recognition r
          ON r.workspace_id = h.workspace_id
         AND r.house_id = h.id
         AND r.user_id = $2
        WHERE h.workspace_id = $1
          AND h.archived_at IS NULL
          AND b.archived_at IS NULL
          AND b.state = 'REGISTERED'
          ${areaClause}
      `,
      params,
    );

    const row = rows[0];
    const totalHouses = Number(row?.total_houses ?? '0');
    const knownCount = Number(row?.known_count ?? '0');
    const partialCount = Number(row?.partial_count ?? '0');
    const unknownCount = Number(row?.unknown_count ?? '0');
    const knownPercent =
      totalHouses === 0 ? 0 : Math.round((knownCount / totalHouses) * 1000) / 10;

    return {
      areaId: areaId ?? null,
      totalHouses,
      knownCount,
      partialCount,
      unknownCount,
      knownPercent,
    };
  }

  async getInsightsSummary(
    workspaceId: string,
    actorUserId: string,
    areaId?: string,
  ): Promise<InsightsSummaryDto> {
    if (areaId) {
      await this.assertAreaInWorkspace(this.dataSource.manager, workspaceId, areaId);
    }

    const params: unknown[] = [workspaceId, actorUserId];
    let areaClause = '';
    if (areaId) {
      params.push(areaId);
      areaClause = `AND b.area_id = $${params.length}`;
    }

    const houseRows = await this.dataSource.query<
      Array<{
        registered_houses: string;
        occupied_houses: string;
        vacant_houses: string;
        unknown_occupancy_houses: string;
        known_count: string;
        partial_count: string;
        unknown_recognition_count: string;
      }>
    >(
      `
        SELECT
          COUNT(*)::text AS registered_houses,
          COUNT(*) FILTER (WHERE h.occupancy_status = 'OCCUPIED')::text AS occupied_houses,
          COUNT(*) FILTER (WHERE h.occupancy_status = 'VACANT')::text AS vacant_houses,
          COUNT(*) FILTER (WHERE h.occupancy_status = 'UNKNOWN')::text AS unknown_occupancy_houses,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'KNOWN')::text AS known_count,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'PARTIAL')::text AS partial_count,
          COUNT(*) FILTER (WHERE COALESCE(r.recognition_status, 'UNKNOWN') = 'UNKNOWN')::text AS unknown_recognition_count
        FROM houses h
        INNER JOIN buildings b
          ON b.workspace_id = h.workspace_id
         AND b.id = h.building_id
        LEFT JOIN house_recognition r
          ON r.workspace_id = h.workspace_id
         AND r.house_id = h.id
         AND r.user_id = $2
        WHERE h.workspace_id = $1
          AND h.archived_at IS NULL
          AND b.archived_at IS NULL
          AND b.state = 'REGISTERED'
          ${areaClause}
      `,
      params,
    );

    const candParams: unknown[] = [workspaceId];
    let candAreaClause = '';
    if (areaId) {
      candParams.push(areaId);
      candAreaClause = `AND b.area_id = $${candParams.length}`;
    }

    const candidateRows = await this.dataSource.query<Array<{ candidate_count: string }>>(
      `
        SELECT COUNT(*)::text AS candidate_count
        FROM buildings b
        WHERE b.workspace_id = $1
          AND b.archived_at IS NULL
          AND b.state = 'CANDIDATE'
          ${candAreaClause}
      `,
      candParams,
    );

    const householdRows = await this.dataSource.query<Array<{ total_active_households: string }>>(
      `
        SELECT COUNT(DISTINCT holding.household_id)::text AS total_active_households
        FROM house_holdings holding
        INNER JOIN households hh
          ON hh.workspace_id = holding.workspace_id
         AND hh.id = holding.household_id
         AND hh.archived_at IS NULL
        INNER JOIN houses h
          ON h.workspace_id = holding.workspace_id
         AND h.id = holding.house_id
         AND h.archived_at IS NULL
        INNER JOIN buildings b
          ON b.workspace_id = h.workspace_id
         AND b.id = h.building_id
         AND b.archived_at IS NULL
         AND b.state = 'REGISTERED'
        WHERE holding.workspace_id = $1
          AND holding.end_on IS NULL
          ${candAreaClause}
      `,
      candParams,
    );

    const hr = houseRows[0];
    const registeredHouses = Number(hr?.registered_houses ?? '0');
    const knownCount = Number(hr?.known_count ?? '0');
    const partialCount = Number(hr?.partial_count ?? '0');
    const unknownRecognitionCount = Number(hr?.unknown_recognition_count ?? '0');
    const knownPercent =
      registeredHouses === 0 ? 0 : Math.round((knownCount / registeredHouses) * 1000) / 10;

    return {
      areaId: areaId ?? null,
      registeredHouses,
      candidateCount: Number(candidateRows[0]?.candidate_count ?? '0'),
      occupiedHouses: Number(hr?.occupied_houses ?? '0'),
      vacantHouses: Number(hr?.vacant_houses ?? '0'),
      unknownOccupancyHouses: Number(hr?.unknown_occupancy_houses ?? '0'),
      totalActiveHouseholds: Number(householdRows[0]?.total_active_households ?? '0'),
      knownCount,
      partialCount,
      unknownRecognitionCount,
      knownPercent,
    };
  }
}
