import { Module, forwardRef } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'

import { AuthCookies } from './auth-cookies'
import { AuthService } from './auth.service'
import { AuthResolver } from './auth.resolver'
import { JwtStrategy } from './jwt.strategy'
import { JwtRefreshStrategy } from './jwt-refresh.strategy'
import { PasswordResets } from './password-resets'
import { RateLimiter } from './rate-limiter'
import { RefreshSessions } from './refresh-sessions'
import { TokenVersions } from './token-versions'

import { MailerModule } from '../mailer/mailer.module'
import { UsersModule } from '../users/users.module'
import { UtilsModule } from '../utils/utils.module'
import { RedisModule } from '../redis/redis.module'
import { ENV } from '../commons/env.constants'
import { JWT_ACCESS_TOKEN_SERVICE, JWT_REFRESH_TOKEN_SERVICE, JWT_STRATEGY, ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from './auth.constants'

@Module({
  imports: [ConfigModule, UtilsModule, RedisModule, PassportModule.register({ defaultStrategy: JWT_STRATEGY }), MailerModule, forwardRef(() => UsersModule)],
  providers: [
    AuthService,
    JwtStrategy,
    JwtRefreshStrategy,
    AuthResolver,
    RateLimiter,
    RefreshSessions,
    TokenVersions,
    PasswordResets,
    AuthCookies,
    {
      provide: JWT_ACCESS_TOKEN_SERVICE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtService => {
        return new JwtService({
          secret: configService.get<string>(ENV.JWT_ACCESSTOKEN_SECRET),
          signOptions: {
            audience: configService.get<string>(ENV.JWT_AUDIENCE),
            issuer: configService.get<string>(ENV.JWT_ISSUER),
            expiresIn: ACCESS_TOKEN_TTL_SECONDS
          }
        })
      }
    },
    {
      provide: JWT_REFRESH_TOKEN_SERVICE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtService => {
        return new JwtService({
          secret: configService.get<string>(ENV.JWT_REFRESHTOKEN_SECRET),
          signOptions: {
            audience: configService.get<string>(ENV.JWT_AUDIENCE),
            issuer: configService.get<string>(ENV.JWT_ISSUER),
            expiresIn: REFRESH_TOKEN_TTL_SECONDS
          }
        })
      }
    }
  ],
  exports: [AuthService, AuthCookies, RateLimiter, PasswordResets]
})
export class AuthModule {}
