import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { AuthUserDto } from '@petawarga/contracts';
import { randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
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
  };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
    @InjectRepository(SessionEntity) private readonly sessionsRepo: Repository<SessionEntity>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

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
    const session = await this.sessionsRepo.findOne({ where: { tokenHash } });
    if (!session || session.revokedAt !== null) {
      return null;
    }

    if (session.expiresAt.getTime() <= nowMs || session.absoluteExpiresAt.getTime() <= nowMs) {
      return null;
    }

    const user = await this.usersRepo.findOne({ where: { id: session.userId } });
    if (!user || user.status !== 'ACTIVE') {
      return null;
    }

    // Sliding renewal capped at absolute_expires_at, throttled to reduce write churn.
    if (nowMs - session.lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
      const nextExpires = new Date(
        Math.min(nowMs + SESSION_SLIDING_TTL_MS, session.absoluteExpiresAt.getTime()),
      );
      await this.sessionsRepo.update(
        { id: session.id },
        { lastSeenAt: new Date(nowMs), expiresAt: nextExpires },
      );
    }

    return {
      userId: user.id,
      email: user.emailNormalized,
      displayName: user.displayName,
      sessionId: session.id,
      csrfTokenHash: session.csrfTokenHash,
      rawSessionToken: rawToken,
    };
  }
}
