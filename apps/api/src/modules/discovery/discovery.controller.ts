import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { ApiEnvelope, ApiListEnvelope, DiscoveryJobDto } from '@petawarga/contracts';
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
import { DiscoveryService } from './discovery.service';

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Post('areas/:id/discovery-jobs')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async start(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @CurrentActor() actor: AuthActor,
    @Param('id') areaId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<DiscoveryJobDto>> {
    if (!isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format area ID tidak valid',
        en: 'Invalid area ID format',
      });
    }
    if (!idempotencyKey || !isUuid(idempotencyKey)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IDEMPOTENCY-KEY-REQUIRED', {
        id: 'Header Idempotency-Key berformat UUID wajib dikirim',
        en: 'Idempotency-Key UUID header is required',
      });
    }

    const job = await this.discoveryService.enqueueJob(
      access.workspaceId,
      areaId,
      actor.userId,
      idempotencyKey,
    );

    return buildDetailEnvelope(
      traceId,
      'PW-DISCOVERY-202',
      { id: 'Job discovery diterima', en: 'Discovery job accepted' },
      job,
    );
  }

  @Get('discovery-jobs')
  async list(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<DiscoveryJobDto>> {
    const items = await this.discoveryService.listJobs(access.workspaceId);
    return buildListEnvelope(
      traceId,
      'PW-DISCOVERY-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      {
        page: 1,
        total: items.length,
        size: items.length,
        rows_per_page: 100,
      },
    );
  }

  @Get('discovery-jobs/:id')
  async getOne(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') jobId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<DiscoveryJobDto>> {
    if (!isUuid(jobId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-JOB-ID', {
        id: 'Format job ID tidak valid',
        en: 'Invalid job ID format',
      });
    }
    const job = await this.discoveryService.getJob(access.workspaceId, jobId);
    return buildDetailEnvelope(traceId, 'PW-DISCOVERY-200', { id: 'Berhasil', en: 'Success' }, job);
  }

  @Post('discovery-jobs/:id/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async retry(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') jobId: string,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<DiscoveryJobDto>> {
    if (!isUuid(jobId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-JOB-ID', {
        id: 'Format job ID tidak valid',
        en: 'Invalid job ID format',
      });
    }
    const job = await this.discoveryService.retryJob(access.workspaceId, jobId);
    return buildDetailEnvelope(
      traceId,
      'PW-DISCOVERY-202',
      { id: 'Job discovery diantrekan ulang', en: 'Discovery job queued for retry' },
      job,
    );
  }
}
