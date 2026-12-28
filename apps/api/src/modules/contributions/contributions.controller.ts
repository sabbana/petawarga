import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  ContributionProposalDto,
  ContributionProposalStatus,
} from '@petawarga/contracts';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import {
  CurrentActor,
  CurrentWorkspaceAccess,
  TraceId,
  type WorkspaceAccessContext,
} from '../../common/auth/decorators';
import type { AuthActor } from '../../common/auth/session.helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import { buildDetailEnvelope, buildListEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import {
  RequireWorkspaceRoles,
  WorkspaceRolesGuard,
} from '../../common/tenant/workspace-roles.guard';
import { isUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { RejectProposalDto, SubmitProposalDto } from './contributions.dto';
import { ContributionsService } from './contributions.service';

const PROPOSAL_STATUSES: readonly ContributionProposalStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'STALE',
];

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class ContributionsController {
  constructor(private readonly contributionsService: ContributionsService) {}

  @Post('buildings/:buildingId/proposals')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  async submitProposal(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('buildingId') buildingId: string,
    @Body() dto: SubmitProposalDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<ContributionProposalDto>> {
    if (!isUuid(buildingId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-BUILDING-ID', {
        id: 'Format buildingId tidak valid',
        en: 'Invalid buildingId format',
      });
    }
    const created = await this.contributionsService.submitProposal(
      access.workspaceId,
      buildingId,
      actor.userId,
      access.role,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PROPOSAL-201',
      { id: 'Usulan perubahan dikirim', en: 'Proposal submitted' },
      created,
    );
  }

  @Get('proposals')
  async listProposals(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('status') status: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<ContributionProposalDto>> {
    let statusFilter: ContributionProposalStatus | undefined;
    if (status !== undefined && status !== '') {
      if (!PROPOSAL_STATUSES.includes(status as ContributionProposalStatus)) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-STATUS', {
          id: 'Filter status usulan tidak valid',
          en: 'Invalid proposal status filter',
        });
      }
      statusFilter = status as ContributionProposalStatus;
    }

    const items = await this.contributionsService.listProposals(
      access.workspaceId,
      actor.userId,
      access.role,
      statusFilter,
    );
    return buildListEnvelope(
      traceId,
      'PW-PROPOSAL-LIST-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('proposals/:proposalId/approve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async approve(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('proposalId') proposalId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<ContributionProposalDto>> {
    if (!isUuid(proposalId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-PROPOSAL-ID', {
        id: 'Format proposalId tidak valid',
        en: 'Invalid proposalId format',
      });
    }
    const updated = await this.contributionsService.approveProposal(
      access.workspaceId,
      proposalId,
      actor.userId,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PROPOSAL-APPROVED-200',
      { id: 'Usulan disetujui & diterapkan', en: 'Proposal approved & applied' },
      updated,
    );
  }

  @Post('proposals/:proposalId/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN')
  async reject(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('proposalId') proposalId: string,
    @Body() dto: RejectProposalDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<ContributionProposalDto>> {
    if (!isUuid(proposalId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-PROPOSAL-ID', {
        id: 'Format proposalId tidak valid',
        en: 'Invalid proposalId format',
      });
    }
    const updated = await this.contributionsService.rejectProposal(
      access.workspaceId,
      proposalId,
      actor.userId,
      dto,
      traceId,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-PROPOSAL-REJECTED-200',
      { id: 'Usulan ditolak', en: 'Proposal rejected' },
      updated,
    );
  }
}
