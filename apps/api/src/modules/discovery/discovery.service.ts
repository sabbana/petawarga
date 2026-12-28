import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  type AreaBoundary,
  DISCOVERY_LEASE_MS,
  DISCOVERY_MAX_CANDIDATES,
  DISCOVERY_MAX_PAGES,
  DISCOVERY_MAX_RETRIES,
  DISCOVERY_TIMEOUT_MS,
  type DiscoveryJobDto,
  type DiscoveryJobStatus,
} from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { ApiHttpException } from '../../common/errors/api-error';
import {
  stripAltitudeTo2D,
  validateAreaBoundaryGeoJson,
} from '../../common/validation/geojson';
import {
  type BuildingDiscoveryProvider,
  DISCOVERY_PROVIDER,
  type DiscoveredFootprint,
  type DiscoveryPage,
} from './discovery-provider.port';

interface DiscoveryJobRow {
  id: string;
  workspace_id: string;
  area_id: string;
  provider: string;
  status: DiscoveryJobStatus;
  attempts: number;
  pages_processed: number;
  processed_count: number;
  error_code: string | null;
  created_at: Date;
  updated_at: Date;
}

interface ClaimedJobRow extends DiscoveryJobRow {
  boundary_geojson: string;
  cursor: string | null;
}

function toJobDto(row: DiscoveryJobRow): DiscoveryJobDto {
  return {
    jobId: row.id,
    workspaceId: row.workspace_id,
    areaId: row.area_id,
    provider: row.provider,
    status: row.status,
    attempts: row.attempts,
    pagesProcessed: row.pages_processed,
    processedCount: row.processed_count,
    errorCode: row.error_code,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

class DiscoveryTimeoutError extends Error {
  constructor() {
    super('Discovery provider timed out');
    this.name = 'DiscoveryTimeoutError';
  }
}

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(DISCOVERY_PROVIDER) private readonly provider: BuildingDiscoveryProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private async withTimeout(
    promise: Promise<DiscoveryPage>,
    timeoutMs: number,
  ): Promise<DiscoveryPage> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<DiscoveryPage>((_, reject) => {
          timer = setTimeout(() => reject(new DiscoveryTimeoutError()), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async enqueueJob(
    workspaceId: string,
    areaId: string,
    requestedBy: string,
    idempotencyKey: string,
  ): Promise<DiscoveryJobDto> {
    let job: DiscoveryJobDto;
    try {
      job = await this.dataSource.transaction(async (manager) => {
        // Idempotency check scoped to workspace (BR-05, API_CONTRACT).
        const existingByKey = await manager.query<DiscoveryJobRow[]>(
          `
            SELECT id, workspace_id, area_id, provider, status, attempts, pages_processed,
                   processed_count, error_code, created_at, updated_at
            FROM discovery_jobs
            WHERE workspace_id = $1 AND idempotency_key = $2
          `,
          [workspaceId, idempotencyKey],
        );
        if (existingByKey[0]) {
          return toJobDto(existingByKey[0]);
        }

        const areaRows = await manager.query<
          Array<{ id: string; boundary_geojson: string | null }>
        >(
          `
            SELECT id, CASE WHEN boundary IS NOT NULL THEN ST_AsGeoJSON(boundary) ELSE NULL END AS boundary_geojson
            FROM areas
            WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL
          `,
          [workspaceId, areaId],
        );
        const area = areaRows[0];
        if (!area) {
          throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
            id: 'Area tidak ditemukan',
            en: 'Area not found',
          });
        }
        if (!area.boundary_geojson) {
          throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-AREA-BOUNDARY-REQUIRED', {
            id: 'Area wajib memiliki batas poligon sebelum menjalankan discovery',
            en: 'Area must have a valid boundary polygon before starting discovery',
          });
        }

        const jobId = randomUUID();
        const inserted = await manager.query<DiscoveryJobRow[]>(
          `
            INSERT INTO discovery_jobs (
              id, workspace_id, area_id, requested_by, status, provider,
              boundary_snapshot, idempotency_key
            )
            VALUES (
              $1, $2, $3, $4, 'PENDING', $5,
              ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326)),
              $7
            )
            RETURNING id, workspace_id, area_id, provider, status, attempts, pages_processed,
                      processed_count, error_code, created_at, updated_at
          `,
          [
            jobId,
            workspaceId,
            areaId,
            requestedBy,
            this.provider.providerName,
            area.boundary_geojson,
            idempotencyKey,
          ],
        );
        if (!inserted[0]) {
          throw new Error('Discovery job insert returned no row');
        }
        return toJobDto(inserted[0]);
      });
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code === '23505') {
        // Query AFTER the failed transaction rolls back so Postgres is no longer in 25P02 aborted state.
        const replay = await this.dataSource.query<DiscoveryJobRow[]>(
          `
            SELECT id, workspace_id, area_id, provider, status, attempts, pages_processed,
                   processed_count, error_code, created_at, updated_at
            FROM discovery_jobs
            WHERE workspace_id = $1 AND idempotency_key = $2
          `,
          [workspaceId, idempotencyKey],
        );
        if (replay[0]) {
          return toJobDto(replay[0]);
        }
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DISCOVERY-JOB-ACTIVE', {
          id: 'Job discovery lain masih berjalan untuk area ini',
          en: 'Another discovery job is already active for this area',
        });
      }
      throw error;
    }

    // In non-test runtimes: run inline on Vercel serverless so the runtime doesn't freeze mid-job;
    // otherwise trigger immediate bounded background execution (D09, D35).
    if (this.config.nodeEnv !== 'test' && job.status === 'PENDING') {
      if (process.env.VERCEL === '1') {
        await this.processJob(job.jobId).catch(() => {
          // Errors are persisted with sanitized error_code on the job row.
        });
        const refreshed = await this.getJob(workspaceId, job.jobId).catch(() => job);
        return refreshed;
      }
      setImmediate(() => {
        void this.processJob(job.jobId).catch(() => {
          // Errors are persisted with sanitized error_code on the job row.
        });
      });
    }

    return job;
  }

  async listJobs(workspaceId: string): Promise<DiscoveryJobDto[]> {
    const rows = await this.dataSource.query<DiscoveryJobRow[]>(
      `
        SELECT id, workspace_id, area_id, provider, status, attempts, pages_processed,
               processed_count, error_code, created_at, updated_at
        FROM discovery_jobs
        WHERE workspace_id = $1
        ORDER BY created_at DESC
        LIMIT 100
      `,
      [workspaceId],
    );
    return rows.map(toJobDto);
  }

  async getJob(workspaceId: string, jobId: string): Promise<DiscoveryJobDto> {
    const rows = await this.dataSource.query<DiscoveryJobRow[]>(
      `
        SELECT id, workspace_id, area_id, provider, status, attempts, pages_processed,
               processed_count, error_code, created_at, updated_at
        FROM discovery_jobs
        WHERE workspace_id = $1 AND id = $2
      `,
      [workspaceId, jobId],
    );
    if (!rows[0]) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Job discovery tidak ditemukan',
        en: 'Discovery job not found',
      });
    }
    return toJobDto(rows[0]);
  }

  async retryJob(workspaceId: string, jobId: string): Promise<DiscoveryJobDto> {
    const updated = await this.dataSource.transaction(async (manager) => {
      const currentRows = await manager.query<DiscoveryJobRow[]>(
        `
          SELECT id, workspace_id, area_id, provider, status, attempts, pages_processed,
                 processed_count, error_code, created_at, updated_at
          FROM discovery_jobs
          WHERE workspace_id = $1 AND id = $2
          FOR UPDATE
        `,
        [workspaceId, jobId],
      );
      const current = currentRows[0];
      if (!current) {
        throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
          id: 'Job discovery tidak ditemukan',
          en: 'Discovery job not found',
        });
      }
      if (current.status !== 'FAILED') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DISCOVERY-RETRY-INVALID', {
          id: 'Hanya job berstatus FAILED yang dapat diulang',
          en: 'Only FAILED discovery jobs can be retried',
        });
      }
      if (current.attempts >= DISCOVERY_MAX_RETRIES) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DISCOVERY-RETRY-EXHAUSTED', {
          id: 'Batas maksimum percobaan ulang (3 kali) telah tercapai',
          en: 'Maximum retry attempts (3) exhausted',
        });
      }

      const result = await manager.query<[DiscoveryJobRow[], number]>(
        `
          UPDATE discovery_jobs
          SET status = 'PENDING', error_code = NULL, lease_expires_at = NULL, updated_at = now()
          WHERE workspace_id = $1 AND id = $2 AND status = 'FAILED'
          RETURNING id, workspace_id, area_id, provider, status, attempts, pages_processed,
                    processed_count, error_code, created_at, updated_at
        `,
        [workspaceId, jobId],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as DiscoveryJobRow[]);
      const row = rows[0];
      if (!row) {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-DISCOVERY-RETRY-INVALID', {
          id: 'Job tidak dapat diulang saat ini',
          en: 'Job cannot be retried right now',
        });
      }
      return toJobDto(row);
    });

    if (this.config.nodeEnv !== 'test') {
      setImmediate(() => {
        void this.processJob(updated.jobId).catch(() => {
          // Persisted on job row.
        });
      });
    }

    return updated;
  }

  private async upsertDiscoveredFootprint(
    manager: EntityManager,
    workspaceId: string,
    areaId: string,
    boundarySnapshotGeoJson: string,
    item: DiscoveredFootprint,
  ): Promise<boolean> {
    const precheck = validateAreaBoundaryGeoJson(item.geometry);
    if (!precheck.valid) {
      return false;
    }

    const cleanJson = JSON.stringify(stripAltitudeTo2D(item.geometry));
    const spatialRows = await manager.query<
      Array<{
        is_valid: boolean;
        intersects: boolean;
        covers: boolean;
        multi_json: string;
      }>
    >(
      `
        WITH cand AS (
          SELECT ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($1::text), 4326)) AS geom
        ),
        bnd AS (
          SELECT ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($2::text), 4326)) AS geom
        )
        SELECT
          ST_IsValid(cand.geom) AS is_valid,
          ST_Intersects(cand.geom, bnd.geom) AS intersects,
          ST_Covers(bnd.geom, cand.geom) AS covers,
          ST_AsGeoJSON(cand.geom) AS multi_json
        FROM cand, bnd
      `,
      [cleanJson, boundarySnapshotGeoJson],
    );

    const check = spatialRows[0];
    if (!check || !check.is_valid || !check.intersects) {
      return false;
    }

    // Check existing source record scoped to workspace + provider + externalId (BR-05).
    const existing = await manager.query<Array<{ id: string }>>(
      `
        SELECT id
        FROM building_sources
        WHERE workspace_id = $1 AND provider = $2 AND external_id = $3
        FOR UPDATE
      `,
      [workspaceId, item.provider, item.externalId],
    );

    if (existing[0]) {
      // Update source snapshot ONLY — NEVER overwrite user-edited geometry, class, label, or IGNORED state!
      await manager.query(
        `
          UPDATE building_sources
          SET
            source_geometry = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($1::text), 4326)),
            source_revision = COALESCE($2, source_revision),
            last_seen_at = now()
          WHERE id = $3
        `,
        [check.multi_json, item.sourceRevision ?? null, existing[0].id],
      );
      return true;
    }

    const buildingId = randomUUID();
    const overlapStatus = check.covers ? 'CONTAINED' : 'PARTIAL';

    await manager.query(
      `
        INSERT INTO buildings (
          id, workspace_id, area_id, state, classification, mapping_method,
          geometry, overlap_status, version
        )
        VALUES (
          $1, $2, $3, 'CANDIDATE', 'UNKNOWN', 'PROVIDER',
          ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4::text), 4326)),
          $5, 1
        )
      `,
      [buildingId, workspaceId, areaId, check.multi_json, overlapStatus],
    );

    await manager.query(
      `
        INSERT INTO building_sources (
          id, workspace_id, building_id, provider, external_id, source_geometry, source_revision
        )
        VALUES (
          $1, $2, $3, $4, $5,
          ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($6::text), 4326)),
          $7
        )
      `,
      [
        randomUUID(),
        workspaceId,
        buildingId,
        item.provider,
        item.externalId,
        check.multi_json,
        item.sourceRevision ?? null,
      ],
    );

    return true;
  }

  /**
   * Claims and executes a single PENDING (or expired-lease RUNNING) discovery job.
   * Uses row lock with SKIP LOCKED to avoid duplicate execution (D09).
   */
  async processJob(jobId: string, timeoutMs = DISCOVERY_TIMEOUT_MS): Promise<DiscoveryJobDto | null> {
    const claimed = await this.dataSource.transaction(async (manager) => {
      const claimRows = await manager.query<Array<{ id: string }>>(
        `
          SELECT id
          FROM discovery_jobs
          WHERE id = $1
            AND (status = 'PENDING' OR (status = 'RUNNING' AND lease_expires_at < now()))
            AND attempts < $2
          FOR UPDATE SKIP LOCKED
        `,
        [jobId, DISCOVERY_MAX_RETRIES],
      );
      if (!claimRows[0]) {
        return null;
      }

      const result = await manager.query<[ClaimedJobRow[], number]>(
        `
          UPDATE discovery_jobs
          SET
            status = 'RUNNING',
            attempts = attempts + 1,
            lease_expires_at = $2,
            error_code = NULL,
            updated_at = now()
          WHERE id = $1
          RETURNING
            id, workspace_id, area_id, provider, status, attempts, pages_processed,
            processed_count, error_code, cursor,
            ST_AsGeoJSON(boundary_snapshot) AS boundary_geojson,
            created_at, updated_at
        `,
        [jobId, new Date(Date.now() + DISCOVERY_LEASE_MS)],
      );
      const rows = Array.isArray(result[0]) ? result[0] : (result as unknown as ClaimedJobRow[]);
      return rows[0] ?? null;
    });

    if (!claimed) {
      return null;
    }

    const boundary = JSON.parse(claimed.boundary_geojson) as AreaBoundary;
    let cursor: string | undefined = claimed.cursor ?? undefined;
    let pagesProcessed = claimed.pages_processed;
    let processedCount = claimed.processed_count;

    try {
      while (pagesProcessed < DISCOVERY_MAX_PAGES && processedCount < DISCOVERY_MAX_CANDIDATES) {
        const page = await this.withTimeout(this.provider.discover(boundary, cursor), timeoutMs);
        pagesProcessed += 1;

        await this.dataSource.transaction(async (manager) => {
          for (const item of page.items) {
            if (processedCount >= DISCOVERY_MAX_CANDIDATES) {
              break;
            }
            const handled = await this.upsertDiscoveredFootprint(
              manager,
              claimed.workspace_id,
              claimed.area_id,
              claimed.boundary_geojson,
              item,
            );
            if (handled) {
              processedCount += 1;
            }
          }

          cursor = page.nextCursor;
          await manager.query(
            `
              UPDATE discovery_jobs
              SET cursor = $1, pages_processed = $2, processed_count = $3,
                  lease_expires_at = $4, updated_at = now()
              WHERE id = $5
            `,
            [
              cursor ?? null,
              pagesProcessed,
              processedCount,
              new Date(Date.now() + DISCOVERY_LEASE_MS),
              claimed.id,
            ],
          );
        });

        if (!cursor) {
          break;
        }
      }

      const finalResult = await this.dataSource.query<[DiscoveryJobRow[], number]>(
        `
          UPDATE discovery_jobs
          SET status = 'SUCCEEDED', lease_expires_at = NULL, updated_at = now()
          WHERE id = $1
          RETURNING id, workspace_id, area_id, provider, status, attempts, pages_processed,
                    processed_count, error_code, created_at, updated_at
        `,
        [claimed.id],
      );
      const rows = Array.isArray(finalResult[0])
        ? finalResult[0]
        : (finalResult as unknown as DiscoveryJobRow[]);
      return rows[0] ? toJobDto(rows[0]) : null;
    } catch (error) {
      const errorCode =
        error instanceof DiscoveryTimeoutError ? 'PW-PROVIDER-TIMEOUT' : 'PW-PROVIDER-UNAVAILABLE';
      const failedResult = await this.dataSource.query<[DiscoveryJobRow[], number]>(
        `
          UPDATE discovery_jobs
          SET status = 'FAILED', error_code = $2, lease_expires_at = NULL, updated_at = now()
          WHERE id = $1
          RETURNING id, workspace_id, area_id, provider, status, attempts, pages_processed,
                    processed_count, error_code, created_at, updated_at
        `,
        [claimed.id, errorCode],
      );
      const rows = Array.isArray(failedResult[0])
        ? failedResult[0]
        : (failedResult as unknown as DiscoveryJobRow[]);
      return rows[0] ? toJobDto(rows[0]) : null;
    }
  }
}
