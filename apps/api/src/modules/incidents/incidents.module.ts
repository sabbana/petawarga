import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PhotosModule } from '../photos/photos.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import {
  HttpTelegramNotifier,
  IncidentNotifierService,
  TELEGRAM_NOTIFIER,
} from './incident-notifier.service';
import { IncidentsController, PublicIncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [AuthModule, WorkspaceModule, PhotosModule],
  controllers: [IncidentsController, PublicIncidentsController],
  providers: [
    IncidentsService,
    IncidentNotifierService,
    { provide: TELEGRAM_NOTIFIER, useClass: HttpTelegramNotifier },
  ],
  exports: [IncidentsService, IncidentNotifierService],
})
export class IncidentsModule {}
