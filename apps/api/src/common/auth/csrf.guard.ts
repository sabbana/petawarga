import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { CSRF_HEADER_NAME } from '@petawarga/contracts';
import { APP_CONFIG } from '../config/config.module';
import type { AppConfig } from '../config/env';
import { ApiHttpException } from '../errors/api-error';
import { hashOpaqueToken, timingSafeHexEqual } from './crypto';
import type { AuthenticatedRequest } from './decorators';
import { isSameOriginAllowed } from './session.helpers';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!isSameOriginAllowed(req.header('origin'), req.header('sec-fetch-site'), this.config.corsOrigin)) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-CSRF-ORIGIN-INVALID', {
        id: 'Origin permintaan tidak diizinkan',
        en: 'Request origin is not allowed',
      });
    }

    if (!req.actor) {
      throw new ApiHttpException(HttpStatus.UNAUTHORIZED, 'PW-UNAUTHORIZED', {
        id: 'Autentikasi diperlukan',
        en: 'Authentication required',
      });
    }

    const headerToken = req.header(CSRF_HEADER_NAME);
    if (!headerToken) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-CSRF-TOKEN-MISSING', {
        id: 'Token CSRF diperlukan',
        en: 'CSRF token is required',
      });
    }

    const candidateHash = hashOpaqueToken(headerToken);
    if (!timingSafeHexEqual(candidateHash, req.actor.csrfTokenHash)) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-CSRF-TOKEN-INVALID', {
        id: 'Token CSRF tidak valid',
        en: 'Invalid CSRF token',
      });
    }

    return true;
  }
}
