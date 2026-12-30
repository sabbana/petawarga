import { DataSource } from 'typeorm';
import { validateEnv } from '../common/config/env';
import { loadWorkspaceEnv } from '../common/config/load-env';

loadWorkspaceEnv();
import { EnablePostgis1735261200001 } from './migrations/0001-enable-postgis';
import { AuthWorkspace1735261200002 } from './migrations/0002-auth-workspace';
import { Areas1735261200003 } from './migrations/0003-areas';
import { Buildings1735261200004 } from './migrations/0004-buildings';
import { Discovery1735261200005 } from './migrations/0005-discovery';
import { Houses1735261200006 } from './migrations/0006-houses';
import { Households1735261200007 } from './migrations/0007-households';
import { RecognitionNotes1735261200008 } from './migrations/0008-recognition-notes';
import { PhotosSearch1735261200009 } from './migrations/0009-photos-search';
import { BuildingProfiles1735261200010 } from './migrations/0010-building-profiles';
import { SharedInvitations1735261200011 } from './migrations/0011-shared-invitations';
import { SharingPolicy1735261200012 } from './migrations/0012-sharing-policy';
import { PublicShareLinks1735261200013 } from './migrations/0013-public-share-links';
import { AuthEmailTokens1735261200014 } from './migrations/0014-auth-email-tokens';
import { CommunityDiscovery1735261200015 } from './migrations/0015-community-discovery';
import { Contributions1735261200016 } from './migrations/0016-contributions';
import { Incidents1735261200017 } from './migrations/0017-incidents';
import { GoogleSso1735261200018 } from './migrations/0018-google-sso';
import { IncidentPublicSubmissions1735261200019 } from './migrations/0019-incident-public-submissions';
import { IncidentNotifications1735261200020 } from './migrations/0020-incident-notifications';
import { PublicSharePhotoGallery1735261200021 } from './migrations/0021-public-share-photo-gallery';

const config = validateEnv(process.env);

const AppDataSource = new DataSource({
  type: 'postgres',
  // D35: Use direct (non-pooler) URL for Neon DDL migrations when provided.
  url: config.databaseDirectUrl,
  synchronize: false,
  logging: false,
  migrations: [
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
    // DDL migrations (e.g. cold CREATE EXTENSION postgis) can exceed the API's 5s statement timeout.
    statement_timeout: Math.max(config.dbStatementTimeoutMs, 60000),
  },
});

export default AppDataSource;
