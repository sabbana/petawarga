import 'dotenv/config';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX } from '@petawarga/contracts';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterEach, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/common/config/env';
import { HealthController } from '../src/modules/health/health.controller';
import { HealthService, READINESS_PROBE } from '../src/modules/health/health.service';

async function createHealthApp(options: {
  probe?: () => Promise<boolean>;
  dataSource?: DataSource;
}): Promise<INestApplication> {
  const providers = [
    HealthService,
    ...(options.probe ? [{ provide: READINESS_PROBE, useValue: options.probe }] : []),
    ...(options.dataSource ? [{ provide: DataSource, useValue: options.dataSource }] : []),
  ];

  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers,
  }).compile();

  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  await app.init();
  return app;
}

describe('Health & readiness endpoints (E2E)', () => {
  let app: INestApplication | undefined;
  let dataSource: DataSource | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
      dataSource = undefined;
    }
  });

  it('health_live_independent_of_db returns 200 even when probe throws', async () => {
    app = await createHealthApp({
      probe: async () => {
        throw new Error('postgresql://secret_user:secret_pass@db:5432/down');
      },
    });

    const res = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('ready_db_down returns sanitized 503 with no raw exception or DB URL', async () => {
    const secretUrl = 'postgresql://secret_user:secret_pass@127.0.0.1:5432/private_db';
    app = await createHealthApp({
      probe: async () => {
        throw new Error(`Connection refused: ${secretUrl}`);
      },
    });

    const res = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(res.body).toEqual({ status: 'unavailable' });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('secret_pass');
    expect(raw).not.toContain('postgresql://');
    expect(raw).not.toContain('Connection refused');
  });

  it('ready_postgis_missing returns sanitized 503 when PostGIS query fails', async () => {
    const fakeDataSource = {
      isInitialized: true,
      query: async () => {
        throw new Error('function postgis_full_version() does not exist');
      },
    } as unknown as DataSource;

    app = await createHealthApp({ dataSource: fakeDataSource });

    const res = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(res.body).toEqual({ status: 'unavailable' });
    expect(JSON.stringify(res.body)).not.toContain('postgis_full_version');
  });

  it('ready_postgis_ok returns 200 against live PostGIS database', async () => {
    const config = validateEnv(process.env);
    dataSource = new DataSource({
      type: 'postgres',
      url: config.databaseUrl,
      synchronize: false,
      connectTimeoutMS: config.dbConnectTimeoutMs,
    });
    await dataSource.initialize();

    app = await createHealthApp({ dataSource });

    const res = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
