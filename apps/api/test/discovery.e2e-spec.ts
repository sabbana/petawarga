import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  API_PREFIX,
  type AreaBoundary,
  CSRF_HEADER_NAME,
  DISCOVERY_MAX_PAGES,
} from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';
import {
  type BuildingDiscoveryProvider,
  DISCOVERY_PROVIDER,
  type DiscoveryPage,
} from '../src/modules/discovery/discovery-provider.port';
import { DiscoveryService } from '../src/modules/discovery/discovery.service';
import { FakeDiscoveryProvider } from '../src/modules/discovery/fake-discovery.provider';

function extractCookieValue(setCookie: string[] | string | undefined, name: string): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const header of list) {
    const first = header.split(';')[0] ?? '';
    const eq = first.indexOf('=');
    if (eq > 0 && first.slice(0, eq).trim() === name) {
      return first.slice(eq + 1);
    }
  }
  return '';
}

const SYNTHETIC_BOUNDARY: AreaBoundary = {
  type: 'Polygon',
  coordinates: [
    [
      [110.0, -7.004],
      [110.004, -7.004],
      [110.004, -7.0],
      [110.0, -7.0],
      [110.0, -7.004],
    ],
  ],
};

class SwitchableDiscoveryProvider implements BuildingDiscoveryProvider {
  readonly providerName = 'fake-synthetic';
  readonly attribution = 'Switchable test provider';
  private delegate: BuildingDiscoveryProvider = new FakeDiscoveryProvider();

  setDelegate(next: BuildingDiscoveryProvider): void {
    this.delegate = next;
  }

  discover(boundary: AreaBoundary, cursor?: string): Promise<DiscoveryPage> {
    return this.delegate.discover(boundary, cursor);
  }
}

describe('Discovery jobs & candidate deduplication (E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let discoveryService: DiscoveryService;
  const switchableProvider = new SwitchableDiscoveryProvider();
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DISCOVERY_PROVIDER)
      .useValue(switchableProvider)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
    app.use(cookieParser());
    app.useGlobalFilters(new ApiExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = app.get(DataSource);
    discoveryService = app.get(DiscoveryService);
    await dataSource.runMigrations();
  });

  beforeEach(() => {
    switchableProvider.setDelegate(new FakeDiscoveryProvider());
  });

  afterAll(async () => {
    if (dataSource?.isInitialized && createdUserIds.length > 0) {
      await dataSource.query('DELETE FROM workspaces WHERE owner_user_id = ANY($1::uuid[])', [
        createdUserIds,
      ]);
      await dataSource.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    if (app) {
      await app.close();
    }
  });

  async function createTenantWithArea(label: string, withBoundary = true) {
    const email = `disc-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label}` })
      .expect(201);

    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);

    const ws = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${sessionCookie}`)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({ name: `Synthetic WS ${label}` })
      .expect(201);
    const workspaceId = ws.body.response_output.detail.id as string;

    const area = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/areas`)
      .set('Cookie', `pw_session=${sessionCookie}`)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        kind: 'RT',
        name: `RT ${label}`,
        ...(withBoundary ? { boundary: SYNTHETIC_BOUNDARY } : {}),
      })
      .expect(201);
    const areaId = area.body.response_output.detail.id as string;

    return { userId, csrfToken, sessionCookie, workspaceId, areaId };
  }

  it('rejects_area_without_boundary_and_missing_idempotency_key', async () => {
    const t = await createTenantWithArea('nobnd', false);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(422);
  });

  it('idempotent_replay_concurrent_409_dedup_partial_overlap_and_preserve_manual_edits', async () => {
    const t = await createTenantWithArea('dedup');
    const idem1 = randomUUID();

    // Start job
    const start1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', idem1)
      .expect(202);
    const jobId1 = start1.body.response_output.detail.jobId as string;

    // Replay same Idempotency-Key returns same jobId
    const replay = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', idem1)
      .expect(202);
    expect(replay.body.response_output.detail.jobId).toBe(jobId1);

    // Different Idempotency-Key while active -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(409);

    // Execute job deterministically
    const done1 = await discoveryService.processJob(jobId1);
    expect(done1?.status).toBe('SUCCEEDED');
    expect(done1?.pagesProcessed).toBe(2);
    expect(done1?.processedCount).toBe(3);

    // Verify PARTIAL and CONTAINED overlap flags
    const overlapRows = await dataSource.query<
      Array<{ external_id: string; overlap_status: string; state: string; building_id: string }>
    >(
      `
        SELECT bs.external_id, b.overlap_status, b.state, b.id AS building_id
        FROM building_sources bs
        INNER JOIN buildings b ON b.id = bs.building_id
        WHERE bs.workspace_id = $1
        ORDER BY bs.external_id ASC
      `,
      [t.workspaceId],
    );
    expect(overlapRows.map((r) => [r.external_id, r.overlap_status, r.state])).toEqual([
      ['fake-bld-001', 'CONTAINED', 'CANDIDATE'],
      ['fake-bld-002', 'PARTIAL', 'CANDIDATE'],
      ['fake-bld-003', 'CONTAINED', 'CANDIDATE'],
    ]);

    // Simulate user editing building 1 (label + classification + REGISTERED) and ignoring building 3
    const b1Id = overlapRows[0]!.building_id;
    const b3Id = overlapRows[2]!.building_id;
    await dataSource.query(
      `UPDATE buildings SET state = 'REGISTERED', classification = 'RESIDENTIAL', label = 'Manual Edit' WHERE id = $1`,
      [b1Id],
    );
    await dataSource.query(`UPDATE buildings SET state = 'IGNORED' WHERE id = $1`, [b3Id]);

    // Rediscover same area with new Idempotency-Key -> zero duplicate rows, manual edits & IGNORED preserved!
    const start2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${t.workspaceId}/areas/${t.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${t.sessionCookie}`)
      .set(CSRF_HEADER_NAME, t.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(202);
    const done2 = await discoveryService.processJob(start2.body.response_output.detail.jobId);
    expect(done2?.status).toBe('SUCCEEDED');

    const countRows = await dataSource.query<Array<{ cnt: string }>>(
      `SELECT COUNT(*)::text AS cnt FROM buildings WHERE workspace_id = $1`,
      [t.workspaceId],
    );
    expect(Number(countRows[0]?.cnt)).toBe(3);

    const preserved = await dataSource.query<
      Array<{ id: string; state: string; classification: string; label: string | null }>
    >(`SELECT id, state, classification, label FROM buildings WHERE id = ANY($1::uuid[]) ORDER BY id`, [
      [b1Id, b3Id],
    ]);
    const b1 = preserved.find((p) => p.id === b1Id);
    const b3 = preserved.find((p) => p.id === b3Id);
    expect(b1?.state).toBe('REGISTERED');
    expect(b1?.classification).toBe('RESIDENTIAL');
    expect(b1?.label).toBe('Manual Edit');
    expect(b3?.state).toBe('IGNORED');
  });

  it('handles_failure_sanitized_timeout_retry_and_exhaustion_plus_caps_and_tenant_isolation', async () => {
    const tA = await createTenantWithArea('fail-a');
    const tB = await createTenantWithArea('fail-b');

    // Transient provider failure leaks NO raw message
    switchableProvider.setDelegate({
      providerName: 'fake-synthetic',
      attribution: 'Failing provider',
      async discover() {
        throw new Error('SECRET_PROVIDER_API_KEY_LEAK');
      },
    });

    const startRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/areas/${tA.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(202);
    const jobId = startRes.body.response_output.detail.jobId as string;

    const fail1 = await discoveryService.processJob(jobId);
    expect(fail1?.status).toBe('FAILED');
    expect(fail1?.errorCode).toBe('PW-PROVIDER-UNAVAILABLE');
    expect(JSON.stringify(fail1)).not.toContain('SECRET_PROVIDER_API_KEY_LEAK');

    // Foreign tenant cannot read or retry job -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${tB.workspaceId}/discovery-jobs/${jobId}`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .expect(404);

    // Timeout error code sanitized
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/discovery-jobs/${jobId}/retry`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .expect(202);

    switchableProvider.setDelegate({
      providerName: 'fake-synthetic',
      attribution: 'Slow provider',
      async discover() {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return { items: [] };
      },
    });
    const fail2 = await discoveryService.processJob(jobId, 20);
    expect(fail2?.status).toBe('FAILED');
    expect(fail2?.errorCode).toBe('PW-PROVIDER-TIMEOUT');

    // 3rd attempt (final retry)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/discovery-jobs/${jobId}/retry`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .expect(202);
    switchableProvider.setDelegate({
      providerName: 'fake-synthetic',
      attribution: 'Still failing',
      async discover() {
        throw new Error('fail-3');
      },
    });
    const fail3 = await discoveryService.processJob(jobId);
    expect(fail3?.status).toBe('FAILED');
    expect(fail3?.attempts).toBe(3);

    // 4th retry exhausted -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tA.workspaceId}/discovery-jobs/${jobId}/retry`)
      .set('Cookie', `pw_session=${tA.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tA.csrfToken)
      .expect(409);

    // Verify DISCOVERY_MAX_PAGES cap on a new infinite-cursor job
    let pageCalls = 0;
    switchableProvider.setDelegate({
      providerName: 'fake-synthetic',
      attribution: 'Infinite pager',
      async discover() {
        pageCalls += 1;
        return { items: [], nextCursor: `page-${pageCalls + 1}` };
      },
    });
    const capJob = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${tB.workspaceId}/areas/${tB.areaId}/discovery-jobs`)
      .set('Cookie', `pw_session=${tB.sessionCookie}`)
      .set(CSRF_HEADER_NAME, tB.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .expect(202);
    const capDone = await discoveryService.processJob(capJob.body.response_output.detail.jobId);
    expect(capDone?.status).toBe('SUCCEEDED');
    expect(capDone?.pagesProcessed).toBe(DISCOVERY_MAX_PAGES);
  });
});
