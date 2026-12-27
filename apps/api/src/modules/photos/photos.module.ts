import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { OBJECT_STORAGE_PROVIDER } from './object-storage.port';
import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [PhotosController],
  providers: [
    PhotosService,
    LocalDiskStorageProvider,
    {
      provide: OBJECT_STORAGE_PROVIDER,
      useExisting: LocalDiskStorageProvider,
    },
  ],
  exports: [PhotosService],
})
export class PhotosModule {}
