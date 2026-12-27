import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { RecognitionNotesController } from './recognition-notes.controller';
import { RecognitionNotesService } from './recognition-notes.service';

@Module({
  imports: [AuthModule, WorkspaceModule],
  controllers: [RecognitionNotesController],
  providers: [RecognitionNotesService],
  exports: [RecognitionNotesService],
})
export class RecognitionNotesModule {}
