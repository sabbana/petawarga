import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AcceptInvitationResponseDto, ApiEnvelope } from '@petawarga/contracts';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import { CurrentActor, TraceId } from '../../common/auth/decorators';
import type { AuthActor } from '../../common/auth/session.helpers';
import { buildDetailEnvelope } from '../../common/errors/response-envelope';
import { SessionGuard } from '../auth/session.guard';
import { AcceptInvitationDto } from './workspace.dto';
import { WorkspaceService } from './workspace.service';

@Controller('invitations')
@UseGuards(SessionGuard)
export class InvitationsController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Post('accept')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  async accept(
    @CurrentActor() actor: AuthActor,
    @Body() dto: AcceptInvitationDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<AcceptInvitationResponseDto>> {
    const result = await this.workspaceService.acceptInvitation(
      actor.userId,
      actor.email,
      dto.token,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-INVITE-200',
      { id: 'Undangan diterima', en: 'Invitation accepted' },
      result,
    );
  }
}
