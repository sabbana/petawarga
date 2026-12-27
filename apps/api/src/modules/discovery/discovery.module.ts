import { Module } from '@nestjs/common';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { type BuildingDiscoveryProvider, DISCOVERY_PROVIDER } from './discovery-provider.port';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { FakeDiscoveryProvider } from './fake-discovery.provider';
import { OvertureDiscoveryProvider } from './overture-discovery.provider';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [DiscoveryController],
  providers: [
    DiscoveryService,
    FakeDiscoveryProvider,
    {
      provide: OvertureDiscoveryProvider,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): OvertureDiscoveryProvider =>
        new OvertureDiscoveryProvider(config),
    },
    {
      provide: DISCOVERY_PROVIDER,
      inject: [APP_CONFIG, FakeDiscoveryProvider, OvertureDiscoveryProvider],
      useFactory: (
        config: AppConfig,
        fake: FakeDiscoveryProvider,
        overture: OvertureDiscoveryProvider,
      ): BuildingDiscoveryProvider =>
        config.discoveryProvider === 'overture' ? overture : fake,
    },
  ],
  exports: [DiscoveryService, DISCOVERY_PROVIDER],
})
export class DiscoveryModule {}
