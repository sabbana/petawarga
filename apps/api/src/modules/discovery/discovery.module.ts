import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { DISCOVERY_PROVIDER } from './discovery-provider.port';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { FakeDiscoveryProvider } from './fake-discovery.provider';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [DiscoveryController],
  providers: [
    DiscoveryService,
    FakeDiscoveryProvider,
    {
      provide: DISCOVERY_PROVIDER,
      useExisting: FakeDiscoveryProvider,
    },
  ],
  exports: [DiscoveryService, DISCOVERY_PROVIDER],
})
export class DiscoveryModule {}
