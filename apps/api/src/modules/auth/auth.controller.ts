import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ApiEnvelope, AuthUserDto, CsrfTokenDto } from '@petawarga/contracts';
import type { Response } from 'express';
import { generateOpaqueToken } from '../../common/auth/crypto';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import { type AuthenticatedRequest, CurrentActor, TraceId } from '../../common/auth/decorators';
import { AuthRateLimiter } from '../../common/auth/rate-limiter';
import {
  type AuthActor,
  deriveSessionCsrfToken,
  getPreAuthCsrfCookieName,
  getSessionCookieName,
  isSameOriginAllowed,
  SESSION_SLIDING_TTL_MS,
} from '../../common/auth/session.helpers';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { ApiHttpException } from '../../common/errors/api-error';
import { buildDetailEnvelope } from '../../common/errors/response-envelope';
import { LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private assertOrigin(req: AuthenticatedRequest): void {
    if (
      !isSameOriginAllowed(
        req.header('origin'),
        req.header('sec-fetch-site'),
        this.config.corsOrigin,
      )
    ) {
      throw new ApiHttpException(HttpStatus.FORBIDDEN, 'PW-CSRF-ORIGIN-INVALID', {
        id: 'Origin permintaan tidak diizinkan',
        en: 'Request origin is not allowed',
      });
    }
  }

  private extractSessionCookie(req: AuthenticatedRequest): string | undefined {
    const cookieName = getSessionCookieName(this.config);
    const cookies = (req.cookies ?? {}) as Record<string, unknown>;
    return typeof cookies[cookieName] === 'string' ? cookies[cookieName] : undefined;
  }

  private setSessionCookie(res: Response, rawSessionToken: string): void {
    res.cookie(getSessionCookieName(this.config), rawSessionToken, {
      httpOnly: true,
      secure: this.authService.getCookieSecure(),
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_SLIDING_TTL_MS,
    });
  }

  private clearSessionCookie(res: Response): void {
    res.clearCookie(getSessionCookieName(this.config), {
      httpOnly: true,
      secure: this.authService.getCookieSecure(),
      sameSite: 'lax',
      path: '/',
    });
  }

  @Get('csrf')
  async csrf(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<CsrfTokenDto>> {
    const rawSessionToken = this.extractSessionCookie(req);
    if (rawSessionToken) {
      const actor = await this.authService.resolveSessionActor(rawSessionToken);
      if (actor) {
        return buildDetailEnvelope(
          traceId,
          'PW-AUTH-CSRF-200',
          { id: 'Berhasil', en: 'Success' },
          { csrfToken: deriveSessionCsrfToken(actor.rawSessionToken) },
        );
      }
    }

    const preAuthToken = generateOpaqueToken(24);
    res.cookie(getPreAuthCsrfCookieName(), preAuthToken, {
      httpOnly: true,
      secure: this.authService.getCookieSecure(),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-CSRF-200',
      { id: 'Berhasil', en: 'Success' },
      { csrfToken: preAuthToken },
    );
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ user: AuthUserDto; csrfToken: string }>> {
    this.assertOrigin(req);
    this.rateLimiter.check(`register:${req.ip ?? 'unknown'}`);
    const previous = this.extractSessionCookie(req);
    const result = await this.authService.register(dto, previous);
    this.setSessionCookie(res, result.rawSessionToken);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-201',
      { id: 'Akun berhasil dibuat', en: 'Account created' },
      { user: result.user, csrfToken: result.csrfToken },
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ user: AuthUserDto; csrfToken: string }>> {
    this.assertOrigin(req);
    this.rateLimiter.check(`login:${req.ip ?? 'unknown'}`);
    const previous = this.extractSessionCookie(req);
    const result = await this.authService.login(dto, previous);
    this.setSessionCookie(res, result.rawSessionToken);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-200',
      { id: 'Berhasil masuk', en: 'Signed in' },
      { user: result.user, csrfToken: result.csrfToken },
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, CsrfGuard)
  async logout(
    @CurrentActor() actor: AuthActor,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ revoked: true }>> {
    await this.authService.revokeByRawToken(actor.rawSessionToken);
    this.clearSessionCookie(res);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-200',
      { id: 'Berhasil keluar', en: 'Signed out' },
      { revoked: true },
    );
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(
    @CurrentActor() actor: AuthActor,
    @TraceId() traceId: string,
  ): ApiEnvelope<AuthUserDto> {
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-200',
      { id: 'Berhasil', en: 'Success' },
      {
        id: actor.userId,
        email: actor.email,
        displayName: actor.displayName,
      },
    );
  }
}
