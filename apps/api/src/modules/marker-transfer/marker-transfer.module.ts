import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HousesModule } from '../houses/houses.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { MarkerTransferController } from './marker-transfer.controller';
import { MarkerTransferService } from './marker-transfer.service';

@Module({
  imports: [AuthModule, HousesModule, WorkspaceModule],
  controllers: [MarkerTransferController],
  providers: [MarkerTransferService],
})
export class MarkerTransferModule {}
