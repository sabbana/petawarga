import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { OBJECT_STORAGE_PROVIDER, type ObjectStorageProvider } from './object-storage.port';
import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';
import {
  readS3ConfigFromEnv,
  S3CompatibleStorageProvider,
} from './s3-storage.provider';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [PhotosController],
  providers: [
    PhotosService,
    LocalDiskStorageProvider,
    {
      provide: OBJECT_STORAGE_PROVIDER,
      inject: [LocalDiskStorageProvider],
      useFactory: (local: LocalDiskStorageProvider): ObjectStorageProvider => {
        const backend = (process.env.PHOTO_STORAGE_BACKEND ?? 'local').trim().toLowerCase();
        if (backend === 's3') {
          return new S3CompatibleStorageProvider(readS3ConfigFromEnv(process.env));
        }
        return local;
      },
    },
  ],
  exports: [PhotosService],
})
export class PhotosModule {}
