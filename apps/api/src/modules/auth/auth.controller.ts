import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  AuthProvidersConfigDto,
  AuthUserDto,
  CsrfTokenDto,
} from '@petawarga/contracts';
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
import { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto, VerifyEmailDto } from './auth.dto';
import { AuthService } from './auth.service';
import {
  generateOAuthState,
  generatePkcePair,
  GOOGLE_OAUTH_CLIENT,
  GOOGLE_OAUTH_COOKIE_NAME,
  GOOGLE_OAUTH_COOKIE_TTL_MS,
  type GoogleOAuthClient,
  matchesOAuthState,
  openOAuthStateCookie,
  sanitizeNextRedirectPath,
  sealOAuthStateCookie,
} from './google-oauth.provider';
import { SessionGuard } from './session.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(GOOGLE_OAUTH_CLIENT) private readonly googleOAuthClient: GoogleOAuthClient,
  ) {}

  private isGoogleOAuthEnabled(): boolean {
    return Boolean(this.config.googleClientId && this.config.googleClientSecret);
  }

  private redirectToLoginError(res: Response, errorCode: string): void {
    const url = new URL('/login', `${this.config.appPublicUrl}/`);
    url.searchParams.set('error', errorCode);
    res.redirect(HttpStatus.FOUND, url.toString());
  }

  private clearGoogleOAuthCookie(res: Response): void {
    res.clearCookie(GOOGLE_OAUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.authService.getCookieSecure(),
      sameSite: 'lax',
      path: '/api/v1/auth/google',
    });
  }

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

  @Get('providers')
  providers(@TraceId() traceId: string): ApiEnvelope<AuthProvidersConfigDto> {
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-PROVIDERS-200',
      { id: 'Berhasil', en: 'Success' },
      { googleEnabled: this.isGoogleOAuthEnabled() },
    );
  }

  @Get('google/start')
  googleStart(
    @Query('next') rawNext: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ): void {
    this.rateLimiter.check(`google-start:${req.ip ?? 'unknown'}`);
    if (!this.isGoogleOAuthEnabled()) {
      this.redirectToLoginError(res, 'google_disabled');
      return;
    }

    const state = generateOAuthState();
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const nextPath = sanitizeNextRedirectPath(rawNext);
    const cookieValue = sealOAuthStateCookie(
      { state, codeVerifier, nextPath, iat: Date.now() },
      this.config.googleClientSecret!,
    );

    res.cookie(GOOGLE_OAUTH_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      secure: this.authService.getCookieSecure(),
      sameSite: 'lax',
      path: '/api/v1/auth/google',
      maxAge: GOOGLE_OAUTH_COOKIE_TTL_MS,
    });

    const authUrl = this.googleOAuthClient.buildAuthorizationUrl({
      clientId: this.config.googleClientId!,
      redirectUri: this.config.googleRedirectUri,
      state,
      codeChallenge,
    });
    res.redirect(HttpStatus.FOUND, authUrl);
  }

  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') providerError: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ): Promise<void> {
    this.rateLimiter.check(`google-callback:${req.ip ?? 'unknown'}`);
    this.clearGoogleOAuthCookie(res);

    if (!this.isGoogleOAuthEnabled()) {
      this.redirectToLoginError(res, 'google_disabled');
      return;
    }

    if (providerError) {
      this.redirectToLoginError(
        res,
        providerError === 'access_denied' ? 'google_cancelled' : 'google_failed',
      );
      return;
    }

    const cookies = (req.cookies ?? {}) as Record<string, unknown>;
    const rawStateCookie =
      typeof cookies[GOOGLE_OAUTH_COOKIE_NAME] === 'string'
        ? cookies[GOOGLE_OAUTH_COOKIE_NAME]
        : undefined;
    const sealed = openOAuthStateCookie(rawStateCookie, this.config.googleClientSecret!);
    if (!sealed || !matchesOAuthState(sealed.state, state) || !code || code.trim().length === 0) {
      this.redirectToLoginError(res, 'google_state_invalid');
      return;
    }

    try {
      const profile = await this.googleOAuthClient.exchangeCodeForProfile({
        code: code.trim(),
        codeVerifier: sealed.codeVerifier,
        clientId: this.config.googleClientId!,
        clientSecret: this.config.googleClientSecret!,
        redirectUri: this.config.googleRedirectUri,
      });

      const previous = this.extractSessionCookie(req);
      const result = await this.authService.loginOrRegisterWithGoogle(profile, previous);
      this.setSessionCookie(res, result.rawSessionToken);
      const targetUrl = new URL(sealed.nextPath, `${this.config.appPublicUrl}/`);
      res.redirect(HttpStatus.FOUND, targetUrl.toString());
    } catch (err) {
      if (err instanceof ApiHttpException) {
        if (err.errorCode === 'PW-GOOGLE-EMAIL-UNVERIFIED') {
          this.redirectToLoginError(res, 'google_email_unverified');
          return;
        }
        if (err.errorCode === 'PW-AUTH-ACCOUNT-DISABLED') {
          this.redirectToLoginError(res, 'google_account_disabled');
          return;
        }
      }
      this.redirectToLoginError(res, 'google_failed');
    }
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
        emailVerifiedAt: actor.emailVerifiedAt ?? null,
      },
    );
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: AuthenticatedRequest,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ accepted: true }>> {
    this.assertOrigin(req);
    this.rateLimiter.check(`forgot:${req.ip ?? 'unknown'}`);
    await this.authService.requestPasswordReset(dto.email);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-RESET-REQUESTED',
      {
        id: 'Jika email terdaftar, tautan reset kata sandi telah dikirim.',
        en: 'If the email is registered, a password reset link has been sent.',
      },
      { accepted: true },
    );
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ reset: true }>> {
    this.assertOrigin(req);
    this.rateLimiter.check(`reset:${req.ip ?? 'unknown'}`);
    await this.authService.resetPassword(dto.token, dto.newPassword);
    this.clearSessionCookie(res);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-RESET-DONE',
      {
        id: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.',
        en: 'Password updated. Please sign in again.',
      },
      { reset: true },
    );
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: AuthenticatedRequest,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ verified: true }>> {
    this.assertOrigin(req);
    this.rateLimiter.check(`verify:${req.ip ?? 'unknown'}`);
    await this.authService.verifyEmail(dto.token);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-EMAIL-VERIFIED',
      {
        id: 'Email berhasil diverifikasi.',
        en: 'Email verified successfully.',
      },
      { verified: true },
    );
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, CsrfGuard)
  async resendVerification(
    @CurrentActor() actor: AuthActor,
    @Req() req: AuthenticatedRequest,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ sent: boolean }>> {
    this.rateLimiter.check(`resend-verify:${req.ip ?? 'unknown'}`);
    const result = await this.authService.resendEmailVerification(actor.userId);
    return buildDetailEnvelope(
      traceId,
      'PW-AUTH-VERIFY-SENT',
      {
        id: 'Permintaan verifikasi email diproses.',
        en: 'Email verification request processed.',
      },
      result,
    );
  }
}
