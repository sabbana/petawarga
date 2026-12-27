import 'reflect-metadata';
import { loadWorkspaceEnv } from './common/config/load-env';

loadWorkspaceEnv();

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { API_PREFIX } from '@petawarga/contracts';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { APP_CONFIG } from './common/config/config.module';
import type { AppConfig } from './common/config/env';
import { ApiExceptionFilter } from './common/errors/api-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get<AppConfig>(APP_CONFIG);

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
  app.enableCors({
    origin: config.corsOrigin,
    credentials: true,
  });
  app.enableShutdownHooks();

  await app.listen(config.apiPort, '127.0.0.1');
}

void bootstrap();
