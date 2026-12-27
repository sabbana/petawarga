import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/decorators';
import { ApiHttpException } from '../errors/api-error';
import { isUuid } from '../validation/uuid';
import { WorkspaceService } from '../../modules/workspace/workspace.service';

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(private readonly workspaceService: WorkspaceService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.actor) {
      throw new ApiHttpException(HttpStatus.UNAUTHORIZED, 'PW-UNAUTHORIZED', {
        id: 'Autentikasi diperlukan',
        en: 'Authentication required',
      });
    }

    const rawWorkspaceId = req.params.workspaceId;
    const workspaceId = typeof rawWorkspaceId === 'string' ? rawWorkspaceId : '';
    if (!isUuid(workspaceId)) {
      throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-INVALID-WORKSPACE-ID', {
        id: 'Format workspace ID tidak valid',
        en: 'Invalid workspace ID format',
      });
    }

    const access = await this.workspaceService.resolveAuthorizedAccess(
      workspaceId,
      req.actor.userId,
    );
    if (!access) {
      // Anti-enumeration: identical 404 whether missing, archived, or foreign tenant.
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Ruang kerja tidak ditemukan',
        en: 'Workspace not found',
      });
    }

    req.workspaceAccess = access;
    return true;
  }
}
