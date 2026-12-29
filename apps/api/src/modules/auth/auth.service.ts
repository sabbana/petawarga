import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { AuthUserDto } from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { extractReturningRows } from '../../common/db/pg-helpers';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  normalizeEmail,
  verifyDummyPassword,
  verifyPassword,
} from '../../common/auth/crypto';
import {
  type AuthActor,
  deriveSessionCsrfToken,
  SESSION_ABSOLUTE_TTL_MS,
  SESSION_SLIDING_TTL_MS,
  SESSION_TOUCH_INTERVAL_MS,
} from '../../common/auth/session.helpers';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import { ApiHttpException } from '../../common/errors/api-error';
import { MailService } from '../mail/mail.service';
import type { LoginDto, RegisterDto } from './auth.dto';
import { SessionEntity } from './entities/session.entity';
import { UserEntity } from './entities/user.entity';

export interface AuthSessionResult {
  user: AuthUserDto;
  rawSessionToken: string;
  csrfToken: string;
  expiresAt: Date;
}

function toUserDto(user: UserEntity): AuthUserDto {
  return {
    id: user.id,
    email: user.emailNormalized,
    displayName: user.displayName,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
  };
}

const PASSWORD_RESET_TTL_MINUTES = 30;
const EMAIL_VERIFY_TTL_HOURS = 24;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
    @InjectRepository(SessionEntity) private readonly sessionsRepo: Repository<SessionEntity>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mailService: MailService,
  ) {}

  private async createActionToken(
    userId: string,
    purpose: 'PASSWORD_RESET' | 'EMAIL_VERIFY',
    ttlIntervalSql: string,
    ttlAmount: number,
  ): Promise<string> {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    await this.usersRepo.manager.transaction(async (manager) => {
      // Invalidate any prior unused token for the same user + purpose.
      await manager.query(
        `
          UPDATE auth_action_tokens
          SET used_at = now()
          WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL
        `,
        [userId, purpose],
      );
      await manager.query(
        `
          INSERT INTO auth_action_tokens (id, user_id, purpose, token_hash, expires_at)
          VALUES ($1, $2, $3, $4, now() + ${ttlIntervalSql})
        `,
        [randomUUID(), userId, purpose, tokenHash, ttlAmount],
      );
    });
    return rawToken;
  }

  getCookieSecure(): boolean {
    return this.config.nodeEnv === 'production';
  }

  private async issueSession(userId: string, nowMs = Date.now()): Promise<{
    rawSessionToken: string;
    csrfToken: string;
    expiresAt: Date;
  }> {
    const rawSessionToken = generateOpaqueToken(32);
    const csrfToken = deriveSessionCsrfToken(rawSessionToken);
    const now = new Date(nowMs);
    const expiresAt = new Date(nowMs + SESSION_SLIDING_TTL_MS);
    const absoluteExpiresAt = new Date(nowMs + SESSION_ABSOLUTE_TTL_MS);

    const session = this.sessionsRepo.create({
      id: randomUUID(),
      userId,
      tokenHash: hashOpaqueToken(rawSessionToken),
      csrfTokenHash: hashOpaqueToken(csrfToken),
      expiresAt,
      absoluteExpiresAt,
      revokedAt: null,
      lastSeenAt: now,
    });
    await this.sessionsRepo.save(session);

    return { rawSessionToken, csrfToken, expiresAt };
  }

  async register(dto: RegisterDto, previousRawToken?: string): Promise<AuthSessionResult> {
    const emailNormalized = normalizeEmail(dto.email);
    const displayName = dto.displayName.trim();
    if (displayName.length === 0) {
      throw new ApiHttpException(HttpStatus.UNPROCESSABLE_ENTITY, 'PW-DISPLAY-NAME-INVALID', {
        id: 'Nama tampilan wajib diisi',
        en: 'Display name is required',
      });
    }

    const existing = await this.usersRepo.findOne({ where: { emailNormalized } });
    if (existing) {
      throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-EMAIL-EXISTS', {
        id: 'Email sudah terdaftar',
        en: 'Email is already registered',
      });
    }

    const passwordHash = await hashPassword(dto.password);
    const user = this.usersRepo.create({
      id: randomUUID(),
      emailNormalized,
      passwordHash,
      displayName,
      status: 'ACTIVE',
    });

    try {
      await this.usersRepo.save(user);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code === '23505') {
        throw new ApiHttpException(HttpStatus.CONFLICT, 'PW-EMAIL-EXISTS', {
          id: 'Email sudah terdaftar',
          en: 'Email is already registered',
        });
      }
      throw error;
    }

    if (previousRawToken) {
      await this.revokeByRawToken(previousRawToken);
    }

    // Best-effort verification email via configured MailProvider (D35).
    const verifyToken = await this.createActionToken(
      user.id,
      'EMAIL_VERIFY',
      'make_interval(hours => $5::int)',
      EMAIL_VERIFY_TTL_HOURS,
    );
    void this.mailService.sendEmailVerification({
      to: user.emailNormalized,
      displayName: user.displayName,
      token: verifyToken,
    });

    const issued = await this.issueSession(user.id);
    return {
      user: toUserDto(user),
      ...issued,
    };
  }

  async login(dto: LoginDto, previousRawToken?: string): Promise<AuthSessionResult> {
    const emailNormalized = normalizeEmail(dto.email);
    const user = await this.usersRepo.findOne({ where: { emailNormalized } });

    if (!user) {
      await verifyDummyPassword(dto.password);
      throw new ApiHttpException(HttpStatus.UNAUTHORIZED, 'PW-AUTH-INVALID-CREDENTIALS', {
        id: 'Email atau kata sandi salah',
        en: 'Invalid email or password',
      });
    }

    const valid = await verifyPassword(user.passwordHash, dto.password);
    if (!valid || user.status !== 'ACTIVE') {
      throw new ApiHttpException(HttpStatus.UNAUTHORIZED, 'PW-AUTH-INVALID-CREDENTIALS', {
        id: 'Email atau kata sandi salah',
        en: 'Invalid email or password',
      });
    }

    if (previousRawToken) {
      await this.revokeByRawToken(previousRawToken);
    }

    // Best-effort verification email via configured MailProvider (D35).
    const verifyToken = await this.createActionToken(
      user.id,
      'EMAIL_VERIFY',
      'make_interval(hours => $5::int)',
      EMAIL_VERIFY_TTL_HOURS,
    );
    void this.mailService.sendEmailVerification({
      to: user.emailNormalized,
      displayName: user.displayName,
      token: verifyToken,
    });

    const issued = await this.issueSession(user.id);
    return {
      user: toUserDto(user),
      ...issued,
    };
  }

  async revokeByRawToken(rawToken: string): Promise<void> {
    const tokenHash = hashOpaqueToken(rawToken);
    await this.sessionsRepo.update({ tokenHash, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async resolveSessionActor(rawToken: string, nowMs = Date.now()): Promise<AuthActor | null> {
    if (!rawToken || rawToken.length < 16) {
      return null;
    }

    const tokenHash = hashOpaqueToken(rawToken);
    // Single-query JOIN cuts per-request auth DB round-trips in half (2 -> 1).
    const rows = await this.sessionsRepo.manager.query<
      Array<{
        session_id: string;
        user_id: string;
        csrf_token_hash: string;
        expires_at: Date;
        absolute_expires_at: Date;
        last_seen_at: Date;
        email_normalized: string;
        display_name: string;
        email_verified_at: Date | null;
      }>
    >(
      `
        SELECT
          s.id AS session_id,
          s.user_id,
          s.csrf_token_hash,
          s.expires_at,
          s.absolute_expires_at,
          s.last_seen_at,
          u.email_normalized,
          u.display_name,
          u.email_verified_at
        FROM sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND u.status = 'ACTIVE'
        LIMIT 1
      `,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) {
      return null;
    }

    const expiresAtMs = new Date(row.expires_at).getTime();
    const absoluteExpiresAtMs = new Date(row.absolute_expires_at).getTime();
    if (expiresAtMs <= nowMs || absoluteExpiresAtMs <= nowMs) {
      return null;
    }

    // Sliding renewal capped at absolute_expires_at, throttled to reduce write churn.
    const lastSeenAtMs = new Date(row.last_seen_at).getTime();
    if (nowMs - lastSeenAtMs >= SESSION_TOUCH_INTERVAL_MS) {
      const nextExpires = new Date(Math.min(nowMs + SESSION_SLIDING_TTL_MS, absoluteExpiresAtMs));
      await this.sessionsRepo.update(
        { id: row.session_id },
        { lastSeenAt: new Date(nowMs), expiresAt: nextExpires },
      );
    }

    return {
      userId: row.user_id,
      email: row.email_normalized,
      displayName: row.display_name,
      emailVerifiedAt: row.email_verified_at
        ? new Date(row.email_verified_at).toISOString()
        : null,
      sessionId: row.session_id,
      csrfTokenHash: row.csrf_token_hash,
      rawSessionToken: rawToken,
    };
  }

  /**
   * Anti-enumeration password reset request (D35): always succeeds identically regardless of email existence.
   */
  async requestPasswordReset(rawEmail: string): Promise<void> {
    const emailNormalized = normalizeEmail(rawEmail);
    const user = await this.usersRepo.findOne({ where: { emailNormalized } });
    if (!user || user.status !== 'ACTIVE') {
      return;
    }
    const token = await this.createActionToken(
      user.id,
      'PASSWORD_RESET',
      'make_interval(mins => $5::int)',
      PASSWORD_RESET_TTL_MINUTES,
    );
    await this.mailService.sendPasswordReset({
      to: user.emailNormalized,
      displayName: user.displayName,
      token,
    });
  }

  /**
   * Consumes single-use PASSWORD_RESET token, updates Argon2id hash, and revokes ALL active sessions.
   */
  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const tokenHash = hashOpaqueToken(rawToken);
    const nextHash = await hashPassword(newPassword);

    await this.usersRepo.manager.transaction(async (manager) => {
      const consumed = await manager.query(
        `
          UPDATE auth_action_tokens
          SET used_at = now()
          WHERE token_hash = $1
            AND purpose = 'PASSWORD_RESET'
            AND used_at IS NULL
            AND expires_at > now()
          RETURNING user_id
        `,
        [tokenHash],
      );
      const row = extractReturningRows<{ user_id: string }>(consumed)[0];
      if (!row) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-RESET-TOKEN-INVALID', {
          id: 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa',
          en: 'Password reset link is invalid or expired',
        });
      }

      await manager.query(
        `UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1`,
        [row.user_id, nextHash],
      );
      // Security: force re-authentication on all devices after password reset.
      await manager.query(
        `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [row.user_id],
      );
    });
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const tokenHash = hashOpaqueToken(rawToken);
    await this.usersRepo.manager.transaction(async (manager) => {
      const consumed = await manager.query(
        `
          UPDATE auth_action_tokens
          SET used_at = now()
          WHERE token_hash = $1
            AND purpose = 'EMAIL_VERIFY'
            AND used_at IS NULL
            AND expires_at > now()
          RETURNING user_id
        `,
        [tokenHash],
      );
      const row = extractReturningRows<{ user_id: string }>(consumed)[0];
      if (!row) {
        throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-VERIFY-TOKEN-INVALID', {
          id: 'Tautan verifikasi email tidak valid atau sudah kedaluwarsa',
          en: 'Email verification link is invalid or expired',
        });
      }
      await manager.query(
        `
          UPDATE users
          SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
          WHERE id = $1
        `,
        [row.user_id],
      );
    });
  }

  async resendEmailVerification(userId: string): Promise<{ sent: boolean }> {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user || user.status !== 'ACTIVE' || user.emailVerifiedAt) {
      return { sent: false };
    }
    const token = await this.createActionToken(
      user.id,
      'EMAIL_VERIFY',
      'make_interval(hours => $5::int)',
      EMAIL_VERIFY_TTL_HOURS,
    );
    const sent = await this.mailService.sendEmailVerification({
      to: user.emailNormalized,
      displayName: user.displayName,
      token,
    });
    return { sent };
  }
}
