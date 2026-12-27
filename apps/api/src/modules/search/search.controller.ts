import { Controller, Get, HttpStatus, Query, UseGuards } from '@nestjs/common';
import type { ApiEnvelope, SearchResponseDto } from '@petawarga/contracts';
import {
  CurrentActor,
  CurrentWorkspaceAccess,
  TraceId,
  type WorkspaceAccessContext,
} from '../../common/auth/decorators';
import type { AuthActor } from '../../common/auth/session.helpers';
import { ApiHttpException } from '../../common/errors/api-error';
import { buildDetailEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import { isUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import { SearchService } from './search.service';

@Controller('workspaces/:workspaceId/search')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  async search(
    @CurrentActor() actor: AuthActor,
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Query('q') query: string | undefined,
    @Query('areaId') areaId: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<SearchResponseDto>> {
    if (areaId !== undefined && areaId !== '' && !isUuid(areaId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-AREA-ID', {
        id: 'Format areaId tidak valid',
        en: 'Invalid areaId format',
      });
    }
    const result = await this.searchService.search(
      access.workspaceId,
      actor.userId,
      query,
      areaId || undefined,
      access.role,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-SEARCH-200',
      { id: 'Berhasil', en: 'Success' },
      result,
    );
  }
}
