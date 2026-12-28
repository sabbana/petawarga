import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HousesModule } from '../houses/houses.module';
import { SharingPolicyModule } from '../sharing-policy/sharing-policy.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { ContributionsController } from './contributions.controller';
import { ContributionsService } from './contributions.service';

@Module({
  imports: [AuthModule, HousesModule, SharingPolicyModule, WorkspaceModule],
  controllers: [ContributionsController],
  providers: [ContributionsService],
})
export class ContributionsModule {}
