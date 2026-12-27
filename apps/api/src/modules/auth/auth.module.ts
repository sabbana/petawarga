import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import { AuthRateLimiter } from '../../common/auth/rate-limiter';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionEntity } from './entities/session.entity';
import { UserEntity } from './entities/user.entity';
import { SessionGuard } from './session.guard';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, SessionEntity])],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, CsrfGuard, AuthRateLimiter],
  exports: [AuthService, SessionGuard, CsrfGuard],
})
export class AuthModule {}
