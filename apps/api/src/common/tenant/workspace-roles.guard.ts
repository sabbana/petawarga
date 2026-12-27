import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { WorkspaceRole } from '@petawarga/contracts';
import type { AuthenticatedRequest } from '../auth/decorators';
import { ApiHttpException } from '../errors/api-error';

export const WORKSPACE_ROLES_KEY = 'pw_workspace_roles';

/** Restricts a workspace-scoped endpoint to active members matching one of the given roles (BR-14). */
export const RequireWorkspaceRoles = (...roles: WorkspaceRole[]) =>
  SetMetadata(WORKSPACE_ROLES_KEY, roles);

@Injectable()
export class WorkspaceRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowedRoles = this.reflector.getAllAndOverride<WorkspaceRole[] | undefined>(
      WORKSPACE_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const access = req.workspaceAccess;
    if (!access) {
      throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-NOT-FOUND', {
        id: 'Ruang kerja tidak ditemukan',
        en: 'Workspace not found',
      });
    }

    if (!allowedRoles.includes(access.role)) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-ROLE-FORBIDDEN', {
        id: 'Peran Anda tidak memiliki izin untuk tindakan ini',
        en: 'Your role does not have permission for this action',
      });
    }

    return true;
  }
}
