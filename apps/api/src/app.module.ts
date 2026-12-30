import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_CONFIG, AppConfigModule } from './common/config/config.module';
import type { AppConfig } from './common/config/env';
import { TraceIdMiddleware } from './common/logging/trace-id.middleware';
import { EnablePostgis1735261200001 } from './db/migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from './db/migrations/0002-auth-workspace';
import { Areas1735261200003 } from './db/migrations/0003-areas';
import { Buildings1735261200004 } from './db/migrations/0004-buildings';
import { Discovery1735261200005 } from './db/migrations/0005-discovery';
import { Houses1735261200006 } from './db/migrations/0006-houses';
import { Households1735261200007 } from './db/migrations/0007-households';
import { RecognitionNotes1735261200008 } from './db/migrations/0008-recognition-notes';
import { PhotosSearch1735261200009 } from './db/migrations/0009-photos-search';
import { BuildingProfiles1735261200010 } from './db/migrations/0010-building-profiles';
import { SharedInvitations1735261200011 } from './db/migrations/0011-shared-invitations';
import { SharingPolicy1735261200012 } from './db/migrations/0012-sharing-policy';
import { PublicShareLinks1735261200013 } from './db/migrations/0013-public-share-links';
import { AuthEmailTokens1735261200014 } from './db/migrations/0014-auth-email-tokens';
import { CommunityDiscovery1735261200015 } from './db/migrations/0015-community-discovery';
import { Contributions1735261200016 } from './db/migrations/0016-contributions';
import { Incidents1735261200017 } from './db/migrations/0017-incidents';
import { GoogleSso1735261200018 } from './db/migrations/0018-google-sso';
import { IncidentPublicSubmissions1735261200019 } from './db/migrations/0019-incident-public-submissions';
import { IncidentNotifications1735261200020 } from './db/migrations/0020-incident-notifications';
import { PublicSharePhotoGallery1735261200021 } from './db/migrations/0021-public-share-photo-gallery';
import { AreasModule } from './modules/areas/areas.module';
import { BuildingsModule } from './modules/buildings/buildings.module';
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { MarkerTransferModule } from './modules/marker-transfer/marker-transfer.module';
import { CommunityModule } from './modules/community/community.module';
import { ContributionsModule } from './modules/contributions/contributions.module';
import { HouseholdsModule } from './modules/households/households.module';
import { HousesModule } from './modules/houses/houses.module';
import { PhotosModule } from './modules/photos/photos.module';
import { RecognitionNotesModule } from './modules/recognition-notes/recognition-notes.module';
import { SearchModule } from './modules/search/search.module';
import { SharingPolicyModule } from './modules/sharing-policy/sharing-policy.module';
import { PublicShareModule } from './modules/public-share/public-share.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { MailModule } from './modules/mail/mail.module';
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
    MailModule,
    TypeOrmModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        type: 'postgres',
        url: config.databaseUrl,
        synchronize: false,
        entities: [UserEntity, SessionEntity, WorkspaceEntity, WorkspaceMemberEntity],
        // Migrations run explicitly in CI/CD via data-source.ts; skip registering them on Vercel runtime cold start.
        migrations:
          process.env.VERCEL === '1'
            ? []
            : [
                EnablePostgis1735261200001,
                AuthWorkspace1735261200002,
                Areas1735261200003,
                Buildings1735261200004,
                Discovery1735261200005,
                Houses1735261200006,
                Households1735261200007,
                RecognitionNotes1735261200008,
                PhotosSearch1735261200009,
                BuildingProfiles1735261200010,
                SharedInvitations1735261200011,
                SharingPolicy1735261200012,
                PublicShareLinks1735261200013,
                AuthEmailTokens1735261200014,
                CommunityDiscovery1735261200015,
                Contributions1735261200016,
                Incidents1735261200017,
                GoogleSso1735261200018,
                IncidentPublicSubmissions1735261200019,
                IncidentNotifications1735261200020,
                PublicSharePhotoGallery1735261200021,
              ],
        migrationsTableName: 'typeorm_migrations',
        connectTimeoutMS: config.dbConnectTimeoutMs,
        extra: {
          statement_timeout: config.dbStatementTimeoutMs,
          ...(process.env.VERCEL === '1' ? { max: 3, idleTimeoutMillis: 10_000 } : {}),
        },
      }),
    }),
    HealthModule,
    AuthModule,
    WorkspaceModule,
    AreasModule,
    BuildingsModule,
    DiscoveryModule,
    HousesModule,
    HouseholdsModule,
    RecognitionNotesModule,
    PhotosModule,
    SearchModule,
    SharingPolicyModule,
    PublicShareModule,
    MarkerTransferModule,
    CommunityModule,
    ContributionsModule,
    IncidentsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceIdMiddleware).forRoutes('{*path}');
  }
}
