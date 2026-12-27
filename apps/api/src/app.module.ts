import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './common/config/env';
import { EnablePostgis1735261200001 } from './db/migrations/0001-enable-postgis';
import { HealthModule } from './modules/health/health.module';

const env = validateEnv(process.env);

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: env.databaseUrl,
      synchronize: false,
      autoLoadEntities: false,
      migrations: [EnablePostgis1735261200001],
      connectTimeoutMS: env.dbConnectTimeoutMs,
      extra: {
        statement_timeout: env.dbStatementTimeoutMs,
      },
    }),
    HealthModule,
  ],
})
export class AppModule {}
