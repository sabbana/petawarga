import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { APP_CONFIG } from './common/config/config.module';
import type { AppConfig } from './common/config/env';
import { ApiExceptionFilter } from './common/errors/api-exception.filter';

export type ExpressRequestHandler = (req: unknown, res: unknown) => void;

export async function createConfiguredNestApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<AppConfig>(APP_CONFIG);

  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  app.useBodyParser('json', { limit: '2mb' });
  app.use(cookieParser());
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({
    origin: config.corsOrigin,
    credentials: true,
  });
  app.enableShutdownHooks();

  return { app, config };
}

export async function createServerlessHandler(): Promise<ExpressRequestHandler> {
  const { app } = await createConfiguredNestApp();
  await app.init();
  return app.getHttpAdapter().getInstance() as ExpressRequestHandler;
}
