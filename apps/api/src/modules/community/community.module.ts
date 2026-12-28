import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import {
  CommunityDiscoveryController,
  CommunityManagementController,
} from './community.controller';
import { CommunityService } from './community.service';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [CommunityDiscoveryController, CommunityManagementController],
  providers: [CommunityService],
})
export class CommunityModule {}
