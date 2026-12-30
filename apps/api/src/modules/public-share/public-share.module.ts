import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PhotosModule } from '../photos/photos.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import {
  PublicShareManagementController,
  PublicShareViewController,
} from './public-share.controller';
import { PublicShareService } from './public-share.service';

@Module({
  imports: [AuthModule, WorkspaceModule, PhotosModule],
  controllers: [PublicShareManagementController, PublicShareViewController],
  providers: [PublicShareService],
  exports: [PublicShareService],
})
export class PublicShareModule {}
