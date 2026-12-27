import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import { WorkspaceRolesGuard } from '../../common/tenant/workspace-roles.guard';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceMemberEntity } from './entities/workspace-member.entity';
import { WorkspaceEntity } from './entities/workspace.entity';
import { InvitationsController } from './invitations.controller';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';

@Module({
  imports: [TypeOrmModule.forFeature([WorkspaceEntity, WorkspaceMemberEntity]), AuthModule],
  controllers: [WorkspaceController, InvitationsController],
  providers: [WorkspaceService, WorkspaceAccessGuard, WorkspaceRolesGuard],
  exports: [WorkspaceService, WorkspaceAccessGuard, WorkspaceRolesGuard],
})
export class WorkspaceModule {}
