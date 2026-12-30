import 'dotenv/config';
import 'reflect-metadata';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_PREFIX, CSRF_HEADER_NAME } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG } from '../src/common/config/config.module';
import { validateEnv } from '../src/common/config/env';
import { ApiExceptionFilter } from '../src/common/errors/api-exception.filter';
import {
  TELEGRAM_NOTIFIER,
  type TelegramNotifier,
} from '../src/modules/incidents/incident-notifier.service';
import { MAIL_PROVIDER, type MailProvider, type SendMailInput } from '../src/modules/mail/mail.port';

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

class FakeTelegramNotifier implements TelegramNotifier {
  readonly sent: Array<{ botToken: string; chatId: string; htmlText: string }> = [];

  async sendMessage(input: {
    botToken: string;
    chatId: string;
    htmlText: string;
  }): Promise<boolean> {
    this.sent.push(input);
    return true;
  }
}

class FakeMailProvider implements MailProvider {
  readonly sent: SendMailInput[] = [];

  async send(message: SendMailInput): Promise<{ sent: boolean }> {
    this.sent.push(message);
    return { sent: true };
  }
}

describe('Incident Moderator Notifications (D40 E2E)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const fakeTelegram = new FakeTelegramNotifier();
  const fakeMail = new FakeMailProvider();
  const runTag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const testConfig = validateEnv({
      ...process.env,
      NODE_ENV: 'test',
      APP_PUBLIC_URL: 'http://localhost:4000',
      CORS_ORIGIN: 'http://localhost:4000',
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_synthetic_test_only',
      TELEGRAM_BOT_TOKEN: '123456:synthetic_telegram_token',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(APP_CONFIG)
      .useValue(testConfig)
      .overrideProvider(TELEGRAM_NOTIFIER)
      .useValue(fakeTelegram)
      .overrideProvider(MAIL_PROVIDER)
      .useValue(fakeMail)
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
    await dataSource.runMigrations();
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

  async function register(label: string) {
    const email = `notify-${label}-${runTag}-${randomUUID().slice(0, 6)}@example.test`;
    const password = `SynthPass!${randomUUID().slice(0, 12)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `Synthetic ${label}` })
      .expect(201);

    const userId = reg.body.response_output.detail.user.id as string;
    const csrfToken = reg.body.response_output.detail.csrfToken as string;
    const sessionCookie = extractCookieValue(reg.headers['set-cookie'], 'pw_session');
    createdUserIds.push(userId);
    return { userId, email, csrfToken, sessionCookie };
  }

  it('validates settings, sends test alerts, dispatches Email + Telegram on anonymous citizen report, and updates pendingIncidentCount', async () => {
    const owner = await register('owner');
    const outsider = await register('outsider');

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ name: 'RW Synth Alert' })
      .expect(201);
    const ws = wsRes.body.response_output.detail;

    // 1. Default settings returned cleanly; outsider receives 404.
    const defaultRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/notification-settings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    expect(defaultRes.body.response_output.detail).toEqual({
      emailOnIncidentReport: true,
      telegramEnabled: false,
      telegramChatId: null,
      emailProviderConfigured: true,
      telegramBotConfigured: true,
    });

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/notification-settings`)
      .set('Cookie', `pw_session=${outsider.sessionCookie}`)
      .expect(404);

    // 2. Reject invalid chat ID and enabling Telegram without chat ID.
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/notification-settings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ telegramEnabled: true })
      .expect(422);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/notification-settings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ telegramEnabled: true, telegramChatId: 'not-a-number' })
      .expect(422);

    // 3. Configure valid Telegram group chat ID.
    const updatedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws.id}/notification-settings`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({
        emailOnIncidentReport: true,
        telegramEnabled: true,
        telegramChatId: '-1001234567890',
      })
      .expect(200);
    expect(updatedRes.body.response_output.detail.telegramEnabled).toBe(true);
    expect(updatedRes.body.response_output.detail.telegramChatId).toBe('-1001234567890');

    // 4. Test notification button sends to both Email & Telegram.
    fakeTelegram.sent.length = 0;
    fakeMail.sent.length = 0;
    const testRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/notification-settings/test`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .expect(200);
    expect(testRes.body.response_output.detail).toEqual({
      emailSent: 1,
      telegramSent: true,
    });
    expect(fakeTelegram.sent).toHaveLength(1);
    expect(fakeTelegram.sent[0]!.chatId).toBe('-1001234567890');
    expect(fakeTelegram.sent[0]!.htmlText).toContain('/map?layer=incidents');
    expect(fakeMail.sent.some((m) => m.to === owner.email && m.subject.includes('[TES]'))).toBe(
      true,
    );

    // 5. Anonymous citizen report triggers real Email + Telegram alert & increments pendingIncidentCount!
    const shareRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incident-shares`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .send({ ttlHours: 24, allowPublicSubmissions: true })
      .expect(201);
    const shareToken = shareRes.body.response_output.detail.shareToken as string;

    fakeTelegram.sent.length = 0;
    fakeMail.sent.length = 0;
    await request(app.getHttpServer())
      .post(`/api/v1/public/incidents/${shareToken}/submissions`)
      .field('category', 'FLOOD')
      .field('severity', 'HIGH')
      .field('title', 'Genangan RT Alert Uji')
      .field('waterDepthCm', '50')
      .field('reporterLabel', 'Pak Budi RT')
      .field('lon', '110.004')
      .field('lat', '-7.004')
      .expect(201);

    expect(fakeTelegram.sent).toHaveLength(1);
    expect(fakeTelegram.sent[0]!.htmlText).toContain('Genangan RT Alert Uji');
    expect(fakeTelegram.sent[0]!.htmlText).toContain('±50 cm');
    expect(fakeTelegram.sent[0]!.htmlText).toContain('Pak Budi RT');
    expect(
      fakeMail.sent.some(
        (m) => m.to === owner.email && m.subject.includes('Genangan RT Alert Uji'),
      ),
    ).toBe(true);

    // pendingIncidentCount on GET /workspaces must show 1 for OWNER.
    const wsList1 = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const listed1 = (wsList1.body.response_output.list.content as Array<{ id: string; pendingIncidentCount: number }>).find(
      (item) => item.id === ws.id,
    );
    expect(listed1?.pendingIncidentCount).toBe(1);

    // Verify incident -> pendingIncidentCount returns to 0!
    const incList = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.id}/incidents`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const inc = incList.body.response_output.list.content[0];

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.id}/incidents/${inc.id}/verify`)
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .set('If-Match', `"${inc.version}"`)
      .expect(200);

    const wsList2 = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Cookie', `pw_session=${owner.sessionCookie}`)
      .expect(200);
    const listed2 = (wsList2.body.response_output.list.content as Array<{ id: string; pendingIncidentCount: number }>).find(
      (item) => item.id === ws.id,
    );
    expect(listed2?.pendingIncidentCount).toBe(0);
  });
});
