import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceMemberEntity } from './entities/workspace-member.entity';
import { WorkspaceEntity } from './entities/workspace.entity';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';

@Module({
  imports: [TypeOrmModule.forFeature([WorkspaceEntity, WorkspaceMemberEntity]), AuthModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService, WorkspaceAccessGuard],
  exports: [WorkspaceService, WorkspaceAccessGuard],
})
export class WorkspaceModule {}
