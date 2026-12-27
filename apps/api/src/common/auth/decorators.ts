import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { WorkspaceRole, WorkspaceVisibility } from '@petawarga/contracts';
import type { Request } from 'express';
import type { AuthActor } from './session.helpers';

export interface WorkspaceAccessContext {
  workspaceId: string;
  role: WorkspaceRole;
  visibility: WorkspaceVisibility;
}

export interface AuthenticatedRequest extends Request {
  traceId?: string;
  actor?: AuthActor;
  workspaceAccess?: WorkspaceAccessContext;
}

export const CurrentActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthActor => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.actor) {
      throw new Error('CurrentActor used without SessionGuard');
    }
    return req.actor;
  },
);

export const TraceId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  return req.traceId ?? '00000000-0000-4000-8000-000000000000';
});

export const CurrentWorkspaceAccess = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceAccessContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.workspaceAccess) {
      throw new Error('CurrentWorkspaceAccess used without WorkspaceAccessGuard');
    }
    return req.workspaceAccess;
  },
);
