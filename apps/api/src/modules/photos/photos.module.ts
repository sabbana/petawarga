import { Module } from '@nestjs/common';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { OBJECT_STORAGE_PROVIDER, type ObjectStorageProvider } from './object-storage.port';
import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';
import { readS3ConfigFromEnv, S3CompatibleStorageProvider } from './s3-storage.provider';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [PhotosController],
  providers: [
    PhotosService,
    LocalDiskStorageProvider,
    {
      provide: OBJECT_STORAGE_PROVIDER,
      inject: [APP_CONFIG, LocalDiskStorageProvider],
      useFactory: (config: AppConfig, local: LocalDiskStorageProvider): ObjectStorageProvider => {
        if (config.photoStorageBackend === 's3') {
          return new S3CompatibleStorageProvider(readS3ConfigFromEnv(process.env));
        }
        return local;
      },
    },
  ],
  exports: [PhotosService, OBJECT_STORAGE_PROVIDER],
})
export class PhotosModule {}
