import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { SharingPolicyController } from './sharing-policy.controller';
import { SharingPolicyService } from './sharing-policy.service';

@Global()
@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [SharingPolicyController],
  providers: [SharingPolicyService],
  exports: [SharingPolicyService],
})
export class SharingPolicyModule {}
