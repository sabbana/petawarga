import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HousesModule } from '../houses/houses.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { BuildingsController } from './buildings.controller';
import { BuildingsService } from './buildings.service';

@Module({
  imports: [AuthModule, WorkspaceModule, HousesModule],
  controllers: [BuildingsController],
  providers: [BuildingsService],
  exports: [BuildingsService],
})
export class BuildingsModule {}
