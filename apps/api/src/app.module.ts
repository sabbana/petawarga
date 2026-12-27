import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_CONFIG, AppConfigModule } from './common/config/config.module';
import type { AppConfig } from './common/config/env';
import { TraceIdMiddleware } from './common/logging/trace-id.middleware';
import { EnablePostgis1735261200001 } from './db/migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from './db/migrations/0002-auth-workspace';
import { AuthModule } from './modules/auth/auth.module';
import { SessionEntity } from './modules/auth/entities/session.entity';
import { UserEntity } from './modules/auth/entities/user.entity';
import { HealthModule } from './modules/health/health.module';
import { WorkspaceMemberEntity } from './modules/workspace/entities/workspace-member.entity';
import { WorkspaceEntity } from './modules/workspace/entities/workspace.entity';
import { WorkspaceModule } from './modules/workspace/workspace.module';

@Module({
  imports: [
    AppConfigModule,
    TypeOrmModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        type: 'postgres',
        url: config.databaseUrl,
        synchronize: false,
        entities: [UserEntity, SessionEntity, WorkspaceEntity, WorkspaceMemberEntity],
        migrations: [EnablePostgis1735261200001, AuthWorkspace1735261200002],
        migrationsTableName: 'typeorm_migrations',
        connectTimeoutMS: config.dbConnectTimeoutMs,
        extra: {
          statement_timeout: config.dbStatementTimeoutMs,
        },
      }),
    }),
    HealthModule,
    AuthModule,
    WorkspaceModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceIdMiddleware).forRoutes('*');
  }
}
