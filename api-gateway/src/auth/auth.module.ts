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

@Module({
  imports: [ConfigModule, UtilsModule, RedisModule, PassportModule.register({ defaultStrategy: 'jwt' }), MailerModule, forwardRef(() => UsersModule)],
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
      provide: 'JwtAccessTokenService',
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtService => {
        return new JwtService({
          secret: configService.get<string>('JWT_ACCESSTOKEN_SECRET'),
          signOptions: {
            audience: configService.get<string>('JWT_AUDIENCE'),
            issuer: configService.get<string>('JWT_ISSUER'),
            expiresIn: '30min'
          }
        })
      }
    },
    {
      provide: 'JwtRefreshTokenService',
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtService => {
        return new JwtService({
          secret: configService.get<string>('JWT_REFRESHTOKEN_SECRET'),
          signOptions: {
            audience: configService.get<string>('JWT_AUDIENCE'),
            issuer: configService.get<string>('JWT_ISSUER'),
            expiresIn: '30min'
          }
        })
      }
    }
  ],
  exports: [AuthService, AuthCookies, RateLimiter, PasswordResets]
})
export class AuthModule {}
