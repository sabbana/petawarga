import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../../common/auth/decorators';
import { getSessionCookieName } from '../../common/auth/session.helpers';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { ApiHttpException } from '../../common/errors/api-error';
import { AuthService } from './auth.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookieName = getSessionCookieName(this.config);
    const cookies = (req.cookies ?? {}) as Record<string, unknown>;
    const rawToken = typeof cookies[cookieName] === 'string' ? cookies[cookieName] : '';

    const actor = await this.authService.resolveSessionActor(rawToken);
    if (!actor) {
      throw new ApiHttpException(HttpStatus.UNAUTHORIZED, 'PW-UNAUTHORIZED', {
        id: 'Sesi tidak valid atau telah berakhir',
        en: 'Invalid or expired session',
      });
    }

    req.actor = actor;
    return true;
  }
}
